// Apply orchestrator — processes approved queue items one at a time
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { ApplyError, cleanupOldScreenshots } from './base.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, '..', 'data');
const QUEUE_PATH = join(DATA_DIR, 'apply-queue.json');
const LOG_PATH = join(DATA_DIR, 'apply-log.json');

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
  writeFileSync(QUEUE_PATH, JSON.stringify(data, null, 2));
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
  writeFileSync(LOG_PATH, JSON.stringify(log, null, 2));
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

// Non-retryable error types — these should never be retried
const NON_RETRYABLE_TYPES = new Set(['captcha', 'auth', 'duplicate', '2fa']);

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
    approvedAt: new Date().toISOString()
  });
}

export function rejectItem(jobId) {
  return removeFromQueue(jobId);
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
  const key = portal;
  if (!portalHourlyCounts[key]) portalHourlyCounts[key] = [];
  // Remove entries older than 1 hour
  portalHourlyCounts[key] = portalHourlyCounts[key].filter(t => now - t < 3600000);
  if (portalHourlyCounts[key].length >= maxPerHour) return false;
  portalHourlyCounts[key].push(now);
  return true;
}

// ── Main processing loop ──────────────────────────────────────

let processing = false;

export async function processApprovedJobs(getCredentials, getBrowser) {
  if (processing) {
    return { status: 'already_processing' };
  }

  processing = true;
  const results = [];

  // Clean up old error screenshots on startup
  cleanupOldScreenshots(join(DATA_DIR, 'errors'));

  try {
    const data = loadQueue();
    const approved = data.queue.filter(item => item.state === 'approved');

    if (!approved.length) {
      return { status: 'empty', message: 'No approved jobs in queue' };
    }

    if (!canApplyToday(data)) {
      emitSSE({ type: 'daily_cap_reached', dailyCount: getDailyCount(data), cap: data.settings.dailyCap });
      return { status: 'daily_cap_reached' };
    }

    const browser = await getBrowser();

    for (const item of approved) {
      // Check daily cap
      const freshData = loadQueue();
      if (!canApplyToday(freshData)) {
        emitSSE({ type: 'daily_cap_reached' });
        break;
      }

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

      // Random delay between applications (30-90 seconds)
      if (results.length > 0) {
        const delay = 30000 + Math.random() * 60000;
        emitSSE({ type: 'waiting', jobId: item.jobId, delayMs: delay });
        await new Promise(r => setTimeout(r, delay));
      }

      // Get credentials for this portal
      const creds = getCredentials(item.portal);
      if (!creds) {
        const errMsg = `No credentials configured for ${item.portal}`;
        updateQueueItem(item.jobId, { state: 'failed', error: errMsg });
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

      // Get applier for this portal
      const applier = getApplier(item.portal, creds, browser);
      if (!applier) {
        const errMsg = `No applier module for portal: ${item.portal}`;
        updateQueueItem(item.jobId, { state: 'failed', error: errMsg });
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

      // Apply!
      emitSSE({ type: 'applying', jobId: item.jobId, portal: item.portal, jobTitle: item.jobTitle });
      updateQueueItem(item.jobId, { state: 'applying' });

      const startTime = Date.now();

      try {
        const result = await applier.apply(item);

        const duration = Math.round((Date.now() - startTime) / 1000);
        updateQueueItem(item.jobId, {
          state: 'success',
          appliedAt: new Date().toISOString(),
          result: result.confirmation || 'submitted'
        });

        // Increment daily count
        const qData = loadQueue();
        incrementDailyCount(qData);
        saveQueue(qData);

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
        const isApplyError = err instanceof ApplyError;
        const retryable = isApplyError ? err.retryable : false;
        const errorType = isApplyError ? err.errorType : 'unknown';
        const screenshot = isApplyError ? err.screenshot : null;
        const requiresHuman = isApplyError ? err.requiresHuman : false;

        const freshItem = loadQueue().queue.find(q => q.jobId === item.jobId);
        const retryCount = (freshItem?.retryCount || 0) + 1;

        // Non-retryable error types should never be retried regardless of the retryable flag
        const shouldRetry = retryable && retryCount < 5 && !NON_RETRYABLE_TYPES.has(errorType);
        const newState = shouldRetry ? 'approved' : 'failed';

        if (shouldRetry) {
          const delay = backoffDelay(retryCount - 1);
          emitSSE({ type: 'retry_backoff', jobId: item.jobId, retryCount, delayMs: delay });
          await new Promise(r => setTimeout(r, delay));
        }

        updateQueueItem(item.jobId, {
          state: newState,
          error: err.message,
          retryCount
        });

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
    processing = false;
    emitSSE({ type: 'processing_complete', results });
  }
}

export function isProcessing() {
  return processing;
}
