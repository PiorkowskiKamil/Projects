// Apply orchestrator — processes approved queue items one at a time
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { ApplyError, cleanupOldScreenshots } from './base.js';
import { atomicWriteJsonSync } from '../lib/atomic-write.js';
import { lockedWriteJson } from '../lib/file-lock.js';
import { runPreflight } from '../cv-template/preflight.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, '..', 'data');
const QUEUE_PATH = join(DATA_DIR, 'apply-queue.json');
const LOG_PATH = join(DATA_DIR, 'apply-log.json');
let _rateLimitsPath = join(DATA_DIR, 'rate-limits.json');
export function setRateLimitsPath(p) { _rateLimitsPath = p; }
function getRateLimitsPath() { return _rateLimitsPath; }

// ── Queue persistence ─────────────────────────────────────────

const DEFAULT_SETTINGS = {
  minScore: 80,
  dailyCap: 10,
  autoQueue: true
};

export function loadQueue() {
  try {
    return JSON.parse(readFileSync(QUEUE_PATH, 'utf-8'));
  } catch {
    return { queue: [], dailyCount: {}, settings: { ...DEFAULT_SETTINGS } };
  }
}

export function saveQueue(data) {
  mkdirSync(DATA_DIR, { recursive: true });
  atomicWriteJsonSync(QUEUE_PATH, data);
}

/**
 * Locked read-modify-write for the queue file.
 * transformFn receives current queue data and must return updated data.
 */
export async function withQueueLock(transformFn) {
  return lockedWriteJson(QUEUE_PATH, (current) => {
    const data = current || { queue: [], dailyCount: {}, settings: { ...DEFAULT_SETTINGS } };
    return transformFn(data);
  });
}

// ── Apply log (append-only history) ───────────────────────────

function loadLog() {
  try { return JSON.parse(readFileSync(LOG_PATH, 'utf-8')); }
  catch { return []; }
}

function appendToLog(entry) {
  const log = loadLog();
  log.unshift(entry);
  // Keep last 500 entries
  if (log.length > 500) log.length = 500;
  atomicWriteJsonSync(LOG_PATH, log);
}

export function getLog(limit = 50) {
  const log = loadLog();
  return log.slice(0, limit);
}

// ── Daily cap management ──────────────────────────────────────

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function getDailyCount(data) {
  return data.dailyCount[todayKey()] || 0;
}

function incrementDailyCount(data) {
  const key = todayKey();
  data.dailyCount[key] = (data.dailyCount[key] || 0) + 1;
  // Clean old dates (keep only last 7 days)
  const keys = Object.keys(data.dailyCount).sort().reverse();
  if (keys.length > 7) {
    for (const k of keys.slice(7)) delete data.dailyCount[k];
  }
}

export function canApplyToday(data) {
  const cap = data.settings?.dailyCap ?? DEFAULT_SETTINGS.dailyCap;
  return getDailyCount(data) < cap;
}

// ── Exponential backoff for retries ──────────────────────────

const backoffDelay = (attempt) => Math.min(2000 * Math.pow(2, attempt), 30000);

// Non-retryable error types — these should never be retried.
// requires_registration parks the job in a "needs manual registration" state
// until the user opens a visible browser, registers, and clicks "Resume" (V1).
// V2 will auto-register via per-ATS credentials + Gmail IMAP for email confirmation.
const NON_RETRYABLE_TYPES = new Set(['captcha', 'auth', 'duplicate', '2fa', 'requires_registration', 'requires_human_review', 'external', 'expired']);

// ── Queue CRUD operations ─────────────────────────────────────

export function addToQueue(jobId, jobData, matchScore) {
  const data = loadQueue();
  // Don't add duplicates — check both jobId and URL
  const jobUrl = jobData.url || '';
  if (data.queue.some(item => item.jobId === jobId || (jobUrl && item.jobUrl === jobUrl))) {
    return { added: false, reason: 'already_queued', message: `Job already in queue (ID: ${jobId})` };
  }

  data.queue.push({
    jobId,
    portal: jobData.source || 'unknown',
    jobUrl: jobData.url || '',
    jobTitle: jobData.title || '',
    jobCompany: jobData.company || '',
    state: 'queued',
    queuedAt: new Date().toISOString(),
    matchScore,
    cvText: null,
    cvPdfPath: null,
    coverLetter: null,
    clPdfPath: null,
    customAnswers: {},
    approvedAt: null,
    appliedAt: null,
    result: null,
    error: null,
    retryCount: 0
  });

  saveQueue(data);
  return { added: true };
}

export function updateQueueItem(jobId, updates) {
  const data = loadQueue();
  const item = data.queue.find(q => q.jobId === jobId);
  if (!item) return null;
  Object.assign(item, updates);
  saveQueue(data);
  return item;
}

export function removeFromQueue(jobId) {
  const data = loadQueue();
  const idx = data.queue.findIndex(q => q.jobId === jobId);
  if (idx === -1) return false;
  data.queue.splice(idx, 1);
  saveQueue(data);
  return true;
}

export function approveItem(jobId) {
  return updateQueueItem(jobId, {
    state: 'approved',
    approvedAt: new Date().toISOString(),
    error: null,
    retryCount: 0
  });
}

export function rejectItem(jobId) {
  return removeFromQueue(jobId);
}

// ── Locked async variants for use in processing loop ─────────

export async function updateQueueItemLocked(jobId, updates) {
  let updated = null;
  await withQueueLock(data => {
    const item = data.queue.find(q => q.jobId === jobId);
    if (item) {
      Object.assign(item, updates);
      updated = { ...item };
    }
    return data;
  });
  return updated;
}

export async function incrementDailyCountLocked() {
  await withQueueLock(data => {
    const key = todayKey();
    data.dailyCount[key] = (data.dailyCount[key] || 0) + 1;
    const keys = Object.keys(data.dailyCount).sort().reverse();
    if (keys.length > 7) {
      for (const k of keys.slice(7)) delete data.dailyCount[k];
    }
    return data;
  });
}

// ── Applier registry ──────────────────────────────────────────

const applierModules = {};

export function registerApplier(portal, ApplierClass) {
  applierModules[portal] = ApplierClass;
}

function getApplier(portal, credentials, browser) {
  const ApplierClass = applierModules[portal];
  if (!ApplierClass) return null;
  return new ApplierClass(portal, credentials, browser);
}

// ── SSE connections ───────────────────────────────────────────

const sseClients = new Set();

export function addSSEClient(res) {
  sseClients.add(res);
  res.on('close', () => sseClients.delete(res));
}

function emitSSE(event) {
  const data = JSON.stringify(event);
  for (const client of sseClients) {
    try { client.write(`data: ${data}\n\n`); }
    catch { sseClients.delete(client); }
  }
}

// ── Per-portal hourly rate limiting ───────────────────────────

const portalHourlyCounts = {};

function checkPortalHourlyLimit(portal, maxPerHour = 3) {
  const now = Date.now();
  if (!portalHourlyCounts[portal]) portalHourlyCounts[portal] = [];
  portalHourlyCounts[portal] = portalHourlyCounts[portal].filter(t => now - t < 3600000);
  if (portalHourlyCounts[portal].length >= maxPerHour) return false;
  portalHourlyCounts[portal].push(now);
  return true;
}

// ── Circuit breaker ───────────────────────────────────────────
// State per portal:
//   consecutiveFailures  — resets to 0 on any success
//   consecutiveTrips     — number of times circuit has tripped; resets on success
//   blockedUntil         — epoch ms; if in the future, skip the portal
//
// Backoff: baseMs * 2^consecutiveTrips, capped at 1 hour
// Circuit trips after 3 consecutive failures

const CIRCUIT_THRESHOLD = 3;
const CIRCUIT_BASE_MS = 5 * 60 * 1000;   // 5 min base
const CIRCUIT_MAX_MS  = 60 * 60 * 1000;  // 1 hour cap

function loadRateLimits() {
  try { return JSON.parse(readFileSync(getRateLimitsPath(), 'utf-8')); }
  catch { return {}; }
}

function saveRateLimits(state) {
  try {
    mkdirSync(dirname(getRateLimitsPath()), { recursive: true });
    atomicWriteJsonSync(getRateLimitsPath(), state);
  } catch { /* non-fatal */ }
}

function getPortalCircuit(state, portal) {
  if (!state[portal]) {
    state[portal] = { consecutiveFailures: 0, consecutiveTrips: 0, blockedUntil: 0 };
  }
  // Migrate old state missing consecutiveTrips
  if (state[portal].consecutiveTrips === undefined) {
    state[portal].consecutiveTrips = 0;
  }
  return state[portal];
}

/**
 * Check whether the circuit is open (portal blocked).
 * Returns { allowed: false, blockedUntilMs } when blocked, or { allowed: true } otherwise.
 */
export function checkCircuitBreaker(portal) {
  const state = loadRateLimits();
  const circuit = getPortalCircuit(state, portal);
  const now = Date.now();
  if (circuit.blockedUntil > now) {
    return { allowed: false, blockedUntilMs: circuit.blockedUntil };
  }
  return { allowed: true };
}

/** Record a successful application — resets failure and trip counters. */
export function recordCircuitSuccess(portal) {
  const state = loadRateLimits();
  const circuit = getPortalCircuit(state, portal);
  circuit.consecutiveFailures = 0;
  circuit.consecutiveTrips = 0;
  circuit.blockedUntil = 0;
  saveRateLimits(state);
}

/**
 * Record a failed application.
 * Returns the updated circuit state (so the caller can emit SSE with blockedUntilMs).
 */
export function recordCircuitFailure(portal) {
  const state = loadRateLimits();
  const circuit = getPortalCircuit(state, portal);
  circuit.consecutiveFailures += 1;
  const now = Date.now();

  if (circuit.consecutiveFailures >= CIRCUIT_THRESHOLD) {
    circuit.consecutiveTrips += 1;
    const backoff = Math.min(CIRCUIT_BASE_MS * Math.pow(2, circuit.consecutiveTrips - 1), CIRCUIT_MAX_MS);
    circuit.blockedUntil = now + backoff;
    console.warn(`[circuit-breaker] ${portal}: ${circuit.consecutiveFailures} failures, trip #${circuit.consecutiveTrips} — blocked for ${Math.ceil(backoff / 60000)} min`);
  }

  saveRateLimits(state);
  return { ...circuit };
}

export function getRateLimitStats() {
  return loadRateLimits();
}

// ── Main processing loop ──────────────────────────────────────

let processingLock = null;
// Guards against stacking multiple pending retry wake-ups (fix #1). At most
// one setTimeout is in flight at any moment, scheduled for the earliest
// future nextRetryAt at the end of a processApprovedJobs cycle.
let pendingRetryWakeup = null;
// Dependency injection holders so the retry wake-up can recall the loop
// with the same args the current cycle used.
let lastGetCredentials = null;
let lastGetBrowser = null;
let lastOptions = null;

export async function processApprovedJobs(getCredentials, getBrowser, options = {}) {
  if (processingLock) {
    return { status: 'already_processing' };
  }
  // Remember args for the retry wake-up (fix #1).
  lastGetCredentials = getCredentials;
  lastGetBrowser = getBrowser;
  lastOptions = options;

  const { dryRun = false, testMode = false } = options;
  let releaseLock;
  processingLock = new Promise(resolve => { releaseLock = resolve; });
  const results = [];

  // Clean up old error screenshots on startup
  cleanupOldScreenshots(join(DATA_DIR, 'errors'));

  try {
    // Pre-flight: require at least one approved item to start at all.
    const initialData = loadQueue();
    if (!initialData.queue.some(q => q.state === 'approved')) {
      return { status: 'empty', message: 'No approved jobs in queue' };
    }
    if (!canApplyToday(initialData)) {
      emitSSE({ type: 'daily_cap_reached', dailyCount: getDailyCount(initialData), cap: initialData.settings.dailyCap });
      return { status: 'daily_cap_reached' };
    }

    // Pull-based main loop: on each iteration, re-read the queue and pick the
    // next approved item that is ready (no nextRetryAt, or nextRetryAt elapsed)
    // and hasn't already been attempted this cycle. This fixes two bugs:
    //   (a) Snapshot-based for-of missed items added mid-cycle by concurrent
    //       /api/apply-one calls (isProcessing returns early so the new trigger
    //       was a no-op, and the snapshot was stale by the time it got picked up).
    //   (b) Inline retry-backoff sleep blocked the queue tail. With nextRetryAt
    //       persisted (see catch block), the queue keeps flowing and retries
    //       are picked up when the scheduled time has elapsed.
    const processedThisCycle = new Set();
    while (true) {
      const freshData = loadQueue();
      if (!canApplyToday(freshData)) {
        emitSSE({ type: 'daily_cap_reached' });
        break;
      }
      const item = freshData.queue.find(q =>
        q.state === 'approved'
        && !processedThisCycle.has(q.jobId)
        && (!q.nextRetryAt || q.nextRetryAt <= Date.now())
      );
      if (!item) break;
      processedThisCycle.add(item.jobId);

      // Check per-portal hourly limit
      if (!checkPortalHourlyLimit(item.portal)) {
        emitSSE({
          type: 'portal_rate_limited',
          portal: item.portal,
          jobId: item.jobId,
          message: `Portal ${item.portal} rate limited (max 3/hour)`
        });
        continue;
      }

      // Circuit breaker — skip portal if too many consecutive failures
      const circuit = checkCircuitBreaker(item.portal);
      if (!circuit.allowed) {
        const blockedForMs = circuit.blockedUntilMs - Date.now();
        emitSSE({
          type: 'circuit_open',
          portal: item.portal,
          jobId: item.jobId,
          blockedUntilMs: circuit.blockedUntilMs,
          blockedForMs,
          message: `Portal ${item.portal} circuit open — blocked for ${Math.ceil(blockedForMs / 60000)} min`
        });
        continue;
      }

      // Random delay between applications (30-90 seconds)
      if (!dryRun && results.length > 0) {
        const delay = 30000 + Math.random() * 60000;
        emitSSE({ type: 'waiting', jobId: item.jobId, delayMs: delay });
        await new Promise(r => setTimeout(r, delay));
      }

      // Get credentials for this portal (empty object OK — browser profile may have session)
      const creds = getCredentials(item.portal) || {};

      // Get per-portal browser (persistent profile) and applier.
      // For portals routed through the session-manager (Section 3, pracuj),
      // getBrowser may throw LoginError (captcha / invalid_credentials / mfa)
      // or auth_rate_limited. Catch here, park the job non-retryable, and
      // continue the cycle — a single auth failure must not crash the queue.
      let browser;
      try {
        browser = dryRun ? null : await getBrowser(item.portal);
      } catch (authErr) {
        const isAuth = authErr?.name === 'LoginError' || authErr?.code === 'auth_rate_limited';
        if (!isAuth) throw authErr;
        const errMsg = `Auth failure (${authErr.code || 'unknown'}): ${authErr.message}`;
        const requiresHuman = !!authErr.requires_human_review || authErr.code === 'captcha' || authErr.code === 'mfa' || authErr.code === 'auth_rate_limited';
        await updateQueueItemLocked(item.jobId, {
          state: requiresHuman ? 'requires_human_review' : 'failed',
          error: errMsg,
          authScreenshot: authErr.screenshot || null,
          authDomDump: authErr.domDump || null
        });
        emitSSE({
          type: 'auth_failed',
          jobId: item.jobId,
          portal: item.portal,
          code: authErr.code || 'unknown',
          requiresHuman,
          error: errMsg,
          screenshot: authErr.screenshot || null
        });
        appendToLog({
          jobId: item.jobId, portal: item.portal,
          jobTitle: item.jobTitle, company: item.jobCompany,
          appliedAt: new Date().toISOString(),
          result: requiresHuman ? 'requires_human_review' : 'failed',
          method: 'auto-apply',
          error: errMsg
        });
        results.push({ jobId: item.jobId, status: requiresHuman ? 'requires_human_review' : 'failed', error: errMsg, errorType: 'auth' });
        continue;
      }
      const applier = getApplier(item.portal, creds, browser);
      if (!applier) {
        const errMsg = `No applier module for portal: ${item.portal}`;
        if (dryRun) {
          emitSSE({ type: 'dry_run_item', jobId: item.jobId, portal: item.portal, jobTitle: item.jobTitle, checks: { credentialsFound: true, applierFound: false, cvPdfExists: false, coverLetterExists: false } });
          results.push({ jobId: item.jobId, status: 'dry_run_fail', error: errMsg, checks: { applierFound: false } });
          continue;
        }
        await updateQueueItemLocked(item.jobId, { state: 'failed', error: errMsg });
        emitSSE({ type: 'failed', jobId: item.jobId, portal: item.portal, error: errMsg });
        results.push({ jobId: item.jobId, status: 'failed', error: errMsg });
        appendToLog({
          jobId: item.jobId, portal: item.portal,
          jobTitle: item.jobTitle, company: item.jobCompany,
          appliedAt: new Date().toISOString(),
          result: 'failed', method: 'auto-apply', error: errMsg
        });
        continue;
      }

      if (dryRun) {
        const checks = {
          credentialsFound: true,
          applierFound: true,
          cvPdfExists: !!item.cvPdfPath,
          coverLetterExists: !!item.coverLetter,
          clPdfExists: !!item.clPdfPath
        };
        emitSSE({ type: 'dry_run_item', jobId: item.jobId, portal: item.portal, jobTitle: item.jobTitle, jobCompany: item.jobCompany, checks });
        results.push({ jobId: item.jobId, portal: item.portal, jobTitle: item.jobTitle, status: 'dry_run_pass', checks });
        continue;
      }

      // Guard: skip items with no URL — nothing to navigate to
      if (!item.jobUrl) {
        const errMsg = `No URL for job ${item.jobId} — cannot apply`;
        await updateQueueItemLocked(item.jobId, { state: 'failed', error: errMsg });
        emitSSE({ type: 'failed', jobId: item.jobId, portal: item.portal, error: errMsg });
        results.push({ jobId: item.jobId, status: 'failed', error: errMsg });
        continue;
      }

      // Preflight gate — run before any submission
      if (item.cvPdfPath) {
        const preflight = await runPreflight({
          configPath: item.cvConfigPath || null,
          pdfPath: item.cvPdfPath,
          jobContext: {
            id: item.jobId,
            title: item.jobTitle,
            company: item.jobCompany,
            description: item.jobDescription || '',
            jdKeywords: item.jdKeywords || []
          }
        });

        if (preflight.status === 'fail') {
          console.error(`[orchestrator] Preflight blocked send for job ${item.jobId}`, { issues: preflight.issues });
          await updateQueueItemLocked(item.jobId, { state: 'preflight_failed', error: 'preflight_failed', preflightIssues: preflight.issues });
          emitSSE({ type: 'preflight_failed', jobId: item.jobId, portal: item.portal, issues: preflight.issues });
          results.push({ jobId: item.jobId, status: 'preflight_failed', issues: preflight.issues });
          appendToLog({
            jobId: item.jobId, portal: item.portal,
            jobTitle: item.jobTitle, company: item.jobCompany,
            appliedAt: new Date().toISOString(),
            result: 'preflight_failed', method: 'auto-apply', error: 'preflight_failed'
          });
          continue;
        }

        if (preflight.status === 'warn') {
          console.warn(`[orchestrator] Preflight warnings for job ${item.jobId} — shipping anyway`, { warnings: preflight.issues });
        }
      }

      // Apply!
      if (testMode) item.testMode = true;
      emitSSE({ type: 'applying', jobId: item.jobId, portal: item.portal, jobTitle: item.jobTitle });
      await updateQueueItemLocked(item.jobId, { state: 'applying' });

      const startTime = Date.now();

      // Pattern E: stuck-detection watchdog. Cap any single apply attempt
      // at 4 minutes. Real successful submits complete in < 60s; slow pracuj
      // retries via Cloudflare rarely exceed 2 minutes. A hang past 4 min is
      // always a bug (orphan browser, infinite retry inside the applier,
      // network stall) and shouldn't be allowed to block the queue tail.
      const APPLY_TIMEOUT_MS = 4 * 60 * 1000;
      const watchdog = new Promise((_, reject) => {
        const t = setTimeout(() => reject(Object.assign(new Error('apply-watchdog timeout'), { isWatchdog: true })), APPLY_TIMEOUT_MS);
        if (t.unref) t.unref();
      });

      try {
        const result = await Promise.race([applier.apply(item), watchdog]);

        const duration = Math.round((Date.now() - startTime) / 1000);
        const successUpdate = {
          state: 'success',
          appliedAt: new Date().toISOString(),
          result: result.confirmation || 'submitted'
        };
        if (result.submitConfirmationScreenshot) {
          successUpdate.submitConfirmationScreenshot = result.submitConfirmationScreenshot;
        }
        await updateQueueItemLocked(item.jobId, successUpdate);

        // Increment daily count
        await incrementDailyCountLocked();

        // Reset circuit breaker consecutive failure count
        recordCircuitSuccess(item.portal);

        emitSSE({
          type: 'success', jobId: item.jobId, portal: item.portal,
          jobTitle: item.jobTitle, duration
        });

        results.push({ jobId: item.jobId, status: 'success', duration });

        appendToLog({
          jobId: item.jobId, portal: item.portal,
          jobTitle: item.jobTitle, company: item.jobCompany,
          appliedAt: new Date().toISOString(),
          result: 'success', method: 'auto-apply',
          duration, error: null
        });

      } catch (err) {
        const duration = Math.round((Date.now() - startTime) / 1000);
        // Pattern E: watchdog timeout → mark the apply as `stuck`, not the
        // usual `failed`. Non-retryable because the cause is almost certainly
        // an infinite loop / orphan browser, and retrying would hang the next
        // cycle too.
        if (err.isWatchdog) {
          console.warn(`[orchestrator] watchdog timed out after ${duration}s on ${item.jobId} — marking stuck`);
          await updateQueueItemLocked(item.jobId, {
            state: 'stuck',
            error: `Apply attempt exceeded ${Math.round(APPLY_TIMEOUT_MS / 1000)}s watchdog`,
            retryCount: (item.retryCount || 0) + 1
          });
          emitSSE({ type: 'stuck', jobId: item.jobId, portal: item.portal, jobTitle: item.jobTitle, duration });
          appendToLog({
            jobId: item.jobId, portal: item.portal,
            jobTitle: item.jobTitle, company: item.jobCompany,
            appliedAt: new Date().toISOString(),
            result: 'stuck', method: 'auto-apply', duration,
            error: 'apply-watchdog timeout'
          });
          // Continue to next item in the pull loop — do not retry.
          continue;
        }
        const isApplyError = err instanceof ApplyError;
        const retryable = isApplyError ? err.retryable : false;
        const errorType = isApplyError ? err.errorType : 'unknown';
        const screenshot = isApplyError ? err.screenshot : null;
        const requiresHuman = isApplyError ? err.requiresHuman : false;
        const externalUrl = isApplyError ? err.externalUrl : null;
        const atsFamily = isApplyError ? err.atsFamily : null;
        const htmlSnapshot = isApplyError ? err.htmlSnapshot : null;

        const freshData = loadQueue();
        const freshItem = freshData.queue.find(q => q.jobId === item.jobId);
        const retryCount = (freshItem?.retryCount || 0) + 1;

        // Non-retryable error types should never be retried regardless of the retryable flag
        const shouldRetry = retryable && retryCount < 5 && !NON_RETRYABLE_TYPES.has(errorType);
        // requires_registration: special terminal-ish state — Kamil must complete manually.
        const newState = errorType === 'requires_registration'
          ? 'requires_registration'
          : (shouldRetry ? 'approved' : 'failed');

        // Schedule the retry via a persisted timestamp rather than an inline
        // sleep. The old behaviour blocked the entire processing cycle for the
        // duration of backoff (2–30s × up to 5 attempts), which starved every
        // other queue item behind it — exactly the mutex-race symptom we saw
        // today (Skanska's retry loop blocked Velmark + Google).
        // Retry is picked up when nextRetryAt has elapsed AND the main loop
        // revisits the item (or a future processApprovedJobs trigger does).
        let nextRetryAt = null;
        if (shouldRetry) {
          const delay = backoffDelay(retryCount - 1);
          nextRetryAt = Date.now() + delay;
          emitSSE({ type: 'retry_backoff', jobId: item.jobId, retryCount, delayMs: delay });
        }

        const updates = { state: newState, error: err.message, retryCount };
        if (nextRetryAt !== null) updates.nextRetryAt = nextRetryAt;
        else updates.nextRetryAt = null; // clear on terminal
        if (errorType === 'requires_registration') {
          // Carry metadata so the UI's "Pending registration" section can show everything
          // and the resume endpoint can reopen the correct external URL.
          Object.assign(updates, {
            externalUrl,
            atsFamily,
            registrationScreenshot: screenshot,
            htmlSnapshot,
            detectedAt: new Date().toISOString()
          });
        }
        await updateQueueItemLocked(item.jobId, updates);

        emitSSE({
          type: 'failed', jobId: item.jobId, portal: item.portal,
          jobTitle: item.jobTitle, error: err.message,
          errorType, retryable, requiresHuman, screenshot, duration
        });

        results.push({ jobId: item.jobId, status: 'failed', error: err.message, retryable, duration });

        appendToLog({
          jobId: item.jobId, portal: item.portal,
          jobTitle: item.jobTitle, company: item.jobCompany,
          appliedAt: new Date().toISOString(),
          result: 'failed', method: 'auto-apply',
          error: err.message, errorType, screenshot, duration
        });

        // Update circuit breaker (skip for config/auth/external issues that aren't portal faults)
        const isPortalFault = !['auth', 'duplicate', 'requires_registration', 'requires_human_review', 'external', 'expired'].includes(errorType);
        if (isPortalFault) {
          const updatedCircuit = recordCircuitFailure(item.portal);
          if (updatedCircuit.blockedUntil > Date.now()) {
            emitSSE({
              type: 'circuit_opened',
              portal: item.portal,
              consecutiveFailures: updatedCircuit.consecutiveFailures,
              blockedUntilMs: updatedCircuit.blockedUntil
            });
          }
        }

        // If it requires human intervention, pause processing
        if (requiresHuman) {
          emitSSE({
            type: 'paused',
            reason: `${item.portal}: ${err.message}`,
            requiresHuman: true
          });
          break;
        }
      }
    }

    return { status: 'completed', results };
  } finally {
    releaseLock();
    processingLock = null;
    emitSSE({ type: dryRun ? 'dry_run_complete' : 'processing_complete', results });

    // Fix #1 — auto-trigger pending retries. If any approved items have a
    // nextRetryAt in the future, schedule a single setTimeout to re-invoke
    // processApprovedJobs when the earliest one becomes ready. Guard against
    // stacking multiple wake-ups (pendingRetryWakeup), and cap the wait so we
    // don't hold a timer forever.
    try {
      const postRun = loadQueue();
      const futureRetries = (postRun.queue || [])
        .filter(q => q.state === 'approved' && typeof q.nextRetryAt === 'number' && q.nextRetryAt > Date.now())
        .map(q => q.nextRetryAt);
      if (futureRetries.length > 0) {
        const earliest = Math.min(...futureRetries);
        const waitMs = Math.max(500, earliest - Date.now() + 200);
        // Cap at 10 minutes — beyond that, defer to the next user-triggered apply cycle.
        const cappedWaitMs = Math.min(waitMs, 10 * 60 * 1000);
        if (pendingRetryWakeup) clearTimeout(pendingRetryWakeup);
        pendingRetryWakeup = setTimeout(() => {
          pendingRetryWakeup = null;
          // Use the most recently captured args so dispatch matches the caller.
          if (lastGetCredentials && lastGetBrowser) {
            processApprovedJobs(lastGetCredentials, lastGetBrowser, lastOptions || {})
              .catch(err => console.error('[orchestrator] retry wake-up failed:', err.message));
          }
        }, cappedWaitMs);
        // Don't keep the Node event loop alive just for a retry wake-up.
        if (pendingRetryWakeup.unref) pendingRetryWakeup.unref();
        emitSSE({ type: 'retry_scheduled', waitMs: cappedWaitMs, pending: futureRetries.length });
      }
    } catch (err) {
      console.error('[orchestrator] retry-scheduler failed:', err.message);
    }
  }
}

export function isProcessing() {
  return !!processingLock;
}
