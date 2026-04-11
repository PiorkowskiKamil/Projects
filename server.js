// AI Job Hunter — Express server with auto-refresh scraping
import 'dotenv/config';
import express from 'express';
import rateLimit from 'express-rate-limit';
import Anthropic from '@anthropic-ai/sdk';
import { readFileSync, writeFileSync, existsSync, mkdirSync, statSync, readdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { execFile } from 'child_process';
import { promisify } from 'util';
import crypto from 'crypto';
import * as cheerio from 'cheerio';
import puppeteerExtra from 'puppeteer-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import './polyfills.js';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { runScrape, addScrapeSSEClient } from './scrape.js';
import { runCVTeam } from './agents/cv-team.js';
import {
  loadQueue, saveQueue, addToQueue, updateQueueItem, removeFromQueue,
  approveItem, rejectItem, canApplyToday, getLog,
  addSSEClient, processApprovedJobs, isProcessing,
  registerApplier
} from './appliers/orchestrator.js';

const execFileAsync = promisify(execFile);

const anthropic = process.env.ANTHROPIC_API_KEY
  ? new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
  : null;

const MODELS = {
  fast: 'claude-haiku-4-5-20251001',
  smart: 'claude-sonnet-4-6'
};

const __dirname = dirname(fileURLToPath(import.meta.url));
const PORT = 3000;
const SCRAPE_INTERVAL_MS = 30 * 60 * 1000; // 30 minutes
const KEYWORDS_PATH = join(__dirname, 'data', 'search-keywords.json');
const WEBHOOK_PATH = join(__dirname, 'data', 'webhook-config.json');
const WEBHOOK_QUEUE_PATH = join(__dirname, 'data', 'webhook-queue.json');
const DESCRIPTION_CACHE_PATH = join(__dirname, 'data', 'description-cache.json');
const ANSWER_CACHE_PATH = join(__dirname, 'data', 'answer-cache.json');
const CV_PROMPT_PATH = join(__dirname, 'CV_Generation.md');
const CL_PROMPT_PATH = join(__dirname, 'CL_Generation.MD');

// Load the CV generation prompt from file on each call (hot-reload on edit)
function loadCVGenerationPrompt() {
  try {
    const raw = readFileSync(CV_PROMPT_PATH, 'utf-8');
    return raw.replace(/^#\s+CLAUDE\.md\s*[—–-].*\n/, '').trim();
  } catch (err) {
    console.warn('[CV] Could not load CV_Generation.md, using inline fallback:', err.message);
    return null;
  }
}

// Load the CL generation prompt from file on each call (hot-reload on edit)
function loadCLGenerationPrompt() {
  try {
    const raw = readFileSync(CL_PROMPT_PATH, 'utf-8');
    return raw.replace(/^#\s+CLAUDE\.md\s*[—–-].*\n/, '').trim();
  } catch (err) {
    console.warn('[CL] Could not load CL_Generation.MD, using inline fallback:', err.message);
    return null;
  }
}

function loadWebhookConfig() {
  try { return JSON.parse(readFileSync(WEBHOOK_PATH, 'utf-8')); }
  catch { return {}; }
}
function saveWebhookConfig(config) {
  try { writeFileSync(WEBHOOK_PATH, JSON.stringify(config, null, 2)); } catch {}
}

// ── Webhook retry queue ───────────────────────────────────────
function loadWebhookQueue() {
  try { return JSON.parse(readFileSync(WEBHOOK_QUEUE_PATH, 'utf-8')); }
  catch { return []; }
}
function saveWebhookQueue(queue) {
  try { writeFileSync(WEBHOOK_QUEUE_PATH, JSON.stringify(queue, null, 2)); } catch {}
}

async function sendDiscordWebhook(webhookUrl, payload) {
  const response = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`Discord returned ${response.status}: ${text.slice(0, 200)}`);
  }
}

async function processWebhookQueue() {
  const queue = loadWebhookQueue();
  if (!queue.length) return;

  const now = Date.now();
  const remaining = [];

  for (const item of queue) {
    if (item.nextAttemptAt && now < item.nextAttemptAt) {
      remaining.push(item);
      continue;
    }

    try {
      await sendDiscordWebhook(item.webhookUrl, item.payload);
      console.log(`[webhook-queue] Delivered queued message (id=${item.id}, attempt=${item.attempts})`);
      // Successfully sent — do not re-add
    } catch (err) {
      item.attempts = (item.attempts || 0) + 1;
      if (item.attempts >= 5) {
        console.error(`[webhook-queue] Dropped message after 5 failed attempts (id=${item.id}): ${err.message}`);
      } else {
        const backoffMs = Math.pow(2, item.attempts) * 1000; // 2s, 4s, 8s, 16s
        item.nextAttemptAt = now + backoffMs;
        item.lastError = err.message;
        console.warn(`[webhook-queue] Retry ${item.attempts}/5 in ${backoffMs / 1000}s (id=${item.id}): ${err.message}`);
        remaining.push(item);
      }
    }
  }

  saveWebhookQueue(remaining);
}

function enqueueWebhook(webhookUrl, payload) {
  const queue = loadWebhookQueue();
  queue.push({
    id: crypto.randomBytes(4).toString('hex'),
    webhookUrl,
    payload,
    attempts: 0,
    nextAttemptAt: 0,
    enqueuedAt: new Date().toISOString()
  });
  saveWebhookQueue(queue);
}

// ── Description cache ─────────────────────────────────────────
const DESCRIPTION_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const DESCRIPTION_CACHE_MAX = 1000;

function loadDescriptionCache() {
  try { return JSON.parse(readFileSync(DESCRIPTION_CACHE_PATH, 'utf-8')); }
  catch { return {}; }
}
function saveDescriptionCache(cache) {
  try { writeFileSync(DESCRIPTION_CACHE_PATH, JSON.stringify(cache, null, 2)); } catch {}
}
function pruneDescriptionCache(cache) {
  const entries = Object.entries(cache);
  if (entries.length <= DESCRIPTION_CACHE_MAX) return cache;
  // Sort by cachedAt ascending, remove oldest to get back to max
  entries.sort((a, b) => (a[1].cachedAt || 0) - (b[1].cachedAt || 0));
  const pruned = {};
  for (const [k, v] of entries.slice(entries.length - DESCRIPTION_CACHE_MAX)) {
    pruned[k] = v;
  }
  return pruned;
}

// ── Answer cache ──────────────────────────────────────────────
const ANSWER_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

let answerCache = null;

function loadAnswerCache() {
  try {
    const parsed = JSON.parse(readFileSync(ANSWER_CACHE_PATH, 'utf-8'));
    return parsed && typeof parsed.entries === 'object' ? parsed : { entries: {} };
  } catch {
    return { entries: {} };
  }
}

function saveAnswerCache(cache) {
  try { writeFileSync(ANSWER_CACHE_PATH, JSON.stringify(cache, null, 2)); } catch {}
}

function hashQuestion(questionText, questionType, options) {
  const raw = JSON.stringify({ q: questionText, t: questionType, o: options || [] });
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function lookupAnswerCache(hash) {
  if (!answerCache) answerCache = loadAnswerCache();
  const entry = answerCache.entries[hash];
  if (!entry) return null;
  if (Date.now() - new Date(entry.createdAt).getTime() > ANSWER_CACHE_TTL_MS) return null;
  return entry;
}

function storeAnswerCache(hash, answer, confidence, questionType) {
  if (!answerCache) answerCache = loadAnswerCache();
  answerCache.entries[hash] = { answer, confidence, questionType, createdAt: new Date().toISOString() };
  saveAnswerCache(answerCache);
}

function loadSearchKeywords() {
  try { return JSON.parse(readFileSync(KEYWORDS_PATH, 'utf-8')); }
  catch { return []; }
}
function saveSearchKeywords(keywords) {
  try { writeFileSync(KEYWORDS_PATH, JSON.stringify(keywords, null, 2)); } catch {}
}

// ── Credential Vault (AES-256-GCM) ───────────────────────────
const CREDENTIALS_PATH = join(__dirname, 'data', 'credentials.enc');
const MASTER_PASSWORD = process.env.MASTER_PASSWORD || null;
let credentialCache = null; // decrypted credentials held in-memory

function deriveKey(password, salt) {
  return crypto.pbkdf2Sync(password, salt, 100000, 32, 'sha256');
}

function encryptCredentials(data, password) {
  const salt = crypto.randomBytes(16);
  const key = deriveKey(password, salt);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = JSON.stringify(data);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    version: 1,
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    ciphertext: encrypted.toString('base64')
  };
}

function decryptCredentials(password) {
  if (!existsSync(CREDENTIALS_PATH)) return {};
  try {
    const stored = JSON.parse(readFileSync(CREDENTIALS_PATH, 'utf-8'));
    const salt = Buffer.from(stored.salt, 'base64');
    const iv = Buffer.from(stored.iv, 'base64');
    const tag = Buffer.from(stored.tag, 'base64');
    const ciphertext = Buffer.from(stored.ciphertext, 'base64');
    const key = deriveKey(password, salt);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return JSON.parse(decrypted.toString('utf8'));
  } catch (err) {
    console.error('[vault] Failed to decrypt credentials:', err.message);
    return null;
  }
}

function saveCredentialsToDisk(data, password) {
  mkdirSync(dirname(CREDENTIALS_PATH), { recursive: true });
  const encrypted = encryptCredentials(data, password);
  writeFileSync(CREDENTIALS_PATH, JSON.stringify(encrypted, null, 2));
}

function initCredentialCache() {
  if (!MASTER_PASSWORD) return;
  credentialCache = decryptCredentials(MASTER_PASSWORD);
  if (credentialCache === null) {
    console.error('[vault] Could not decrypt credentials with MASTER_PASSWORD — auto-apply disabled');
    credentialCache = {};
  } else {
    const portals = Object.keys(credentialCache);
    console.log(`[vault] Credentials loaded for: ${portals.length ? portals.join(', ') : '(none)'}`);
  }
}

function getCredentials(portal) {
  if (!credentialCache) return null;
  return credentialCache[portal] || null;
}

// Initialize credential cache on startup
initCredentialCache();

// ── Apply queue helpers ──────────────────────────────────────
const CVS_DIR = join(__dirname, 'data', 'cvs');
mkdirSync(CVS_DIR, { recursive: true });

const app = express();

app.use(express.json({ limit: '2mb' }));

// ── Rate limiter for AI generation ────────────────────────────
const aiRateLimit = { count: 0, resetAt: 0 };
function checkAIRateLimit() {
  const now = Date.now();
  if (now > aiRateLimit.resetAt) {
    aiRateLimit.count = 0;
    aiRateLimit.resetAt = now + 60000;
  }
  if (aiRateLimit.count >= 10) return false;
  aiRateLimit.count++;
  return true;
}

// ── Express rate limiters ─────────────────────────────────────
// POST /api/scrape — very expensive: 2 requests per 15 minutes per IP
const scrapeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 2,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => res.status(429).json({
    error: 'Too many scrape requests. Maximum 2 per 15 minutes.',
    code: 'RATE_LIMITED'
  })
});

// AI generation endpoints — 10 requests per minute per IP
const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => res.status(429).json({
    error: 'Rate limit exceeded. Maximum 10 AI requests per minute.',
    code: 'RATE_LIMITED'
  })
});

// General state-changing endpoints (PUT, DELETE, misc POST) — 30 per minute per IP
const generalLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => res.status(429).json({
    error: 'Too many requests. Maximum 30 per minute.',
    code: 'RATE_LIMITED'
  })
});

// ── Serve static files (dashboard) ─────────────────────────────
app.use(express.static(__dirname, {
  index: 'index.html',
  extensions: ['html']
}));

// ── API: Health check ─────────────────────────────────────────
app.get('/api/health', (req, res) => {
  let lastScrapeRun = null;
  try {
    const runs = JSON.parse(readFileSync(join(__dirname, 'data', 'runs.json'), 'utf-8'));
    if (Array.isArray(runs) && runs.length > 0) {
      lastScrapeRun = runs[runs.length - 1].timestamp || runs[runs.length - 1].date || null;
    }
  } catch {}

  let jobCount = 0;
  try {
    const jobs = JSON.parse(readFileSync(join(__dirname, 'data', 'jobs.json'), 'utf-8'));
    jobCount = Array.isArray(jobs) ? jobs.length : 0;
  } catch {}

  let dataSize = 0;
  try {
    const dataDir = join(__dirname, 'data');
    if (existsSync(dataDir)) {
      const files = readdirSync(dataDir);
      for (const f of files) {
        try {
          const st = statSync(join(dataDir, f));
          if (st.isFile()) dataSize += st.size;
        } catch {}
      }
    }
    dataSize = +(dataSize / (1024 * 1024)).toFixed(2);
  } catch {}

  res.json({
    status: 'ok',
    uptime: Math.floor(process.uptime()),
    lastScrapeRun,
    jobCount,
    dataSize,
    apiKeyConfigured: !!process.env.ANTHROPIC_API_KEY
  });
});

// ── API: Get all jobs ──────────────────────────────────────────
app.get('/api/jobs', (req, res) => {
  const dataPath = join(__dirname, 'data', 'jobs.json');
  if (!existsSync(dataPath)) {
    return res.json({ jobs: [], runs: [] });
  }
  try {
    const data = JSON.parse(readFileSync(dataPath, 'utf-8'));
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: 'Failed to read job data', code: 'INTERNAL_ERROR' });
  }
});

// ── API: Update a single job field ────────────────────────────
app.patch('/api/jobs/:jobId', generalLimiter, (req, res) => {
  const dataPath = join(__dirname, 'data', 'jobs.json');
  if (!existsSync(dataPath)) return res.status(404).json({ error: 'No job data', code: 'NOT_FOUND' });

  try {
    const data = JSON.parse(readFileSync(dataPath, 'utf-8'));
    const jobs = data.jobs || [];
    const idx = jobs.findIndex(j => j.id === req.params.jobId);
    if (idx === -1) return res.status(404).json({ error: 'Job not found', code: 'NOT_FOUND' });

    const ALLOWED = new Set(['status', 'expireReason', 'notes']);
    const updates = {};
    for (const [k, v] of Object.entries(req.body)) {
      if (ALLOWED.has(k)) updates[k] = v;
    }
    Object.assign(jobs[idx], updates);
    writeFileSync(dataPath, JSON.stringify(data, null, 2));
    res.json({ updated: true, job: jobs[idx] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update job', code: 'INTERNAL_ERROR' });
  }
});

// ── API: Expiry alerts for saved/interested jobs ───────────────
app.get('/api/jobs/expiry-alerts', (req, res) => {
  const dataPath = join(__dirname, 'data', 'jobs.json');
  if (!existsSync(dataPath)) return res.json({ alerts: [] });

  try {
    const data = JSON.parse(readFileSync(dataPath, 'utf-8'));
    const jobs = data.jobs || [];
    const USER_TRACKED = new Set(['interested', 'applied', 'interview']);
    const alerts = jobs
      .filter(j => USER_TRACKED.has(j.status) && j.expireReason)
      .map(j => ({
        id: j.id,
        title: j.title,
        company: j.company,
        status: j.status,
        expireReason: j.expireReason,
        expiredAt: j.expiredAt,
        url: j.url
      }));
    res.json({ alerts });
  } catch (err) {
    res.status(500).json({ error: 'Failed to read job data', code: 'INTERNAL_ERROR' });
  }
});

// ── API: Trigger manual scrape ─────────────────────────────────
let scrapeInProgress = false;

app.post('/api/scrape', scrapeLimiter, async (req, res) => {
  if (scrapeInProgress) {
    return res.status(409).json({ error: 'Scrape already in progress', code: 'SCRAPE_IN_PROGRESS' });
  }

  scrapeInProgress = true;
  const customQuery = req.body?.query?.slice(0, 100)?.trim() || null;
  const searchKeywords = Array.isArray(req.body?.searchKeywords)
    ? req.body.searchKeywords.slice(0, 50).map(k => String(k).slice(0, 100).trim()).filter(Boolean)
    : [];
  // Persist user keywords for auto-scrapes
  if (searchKeywords.length) saveSearchKeywords(searchKeywords);

  console.log(`\n[server] Manual scrape triggered${customQuery ? ` with query: "${customQuery}"` : ''}${searchKeywords.length ? ` with ${searchKeywords.length} user keywords` : ''}`);

  try {
    const result = await runScrape(null, { customQuery, searchKeywords });
    stampExpireReasonsAndDetectReposts();
    res.json({ status: 'completed', ...result });
  } catch (err) {
    res.status(500).json({ status: 'failed', error: err.message, code: 'SCRAPE_ERROR' });
  } finally {
    scrapeInProgress = false;
  }
});

// ── SSE: Live scrape progress ─────────────────────────────────
app.get('/api/scrape-events', (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive'
  });
  res.write('data: {"type":"connected"}\n\n');
  addScrapeSSEClient(res);
});

// ── API: Search keywords ──────────────────────────────────────
app.get('/api/search-keywords', (req, res) => {
  res.json(loadSearchKeywords());
});

app.put('/api/search-keywords', generalLimiter, (req, res) => {
  const keywords = Array.isArray(req.body)
    ? req.body.slice(0, 50).map(k => String(k).slice(0, 100).trim()).filter(Boolean)
    : [];
  saveSearchKeywords(keywords);
  res.json({ saved: keywords.length });
});

// ── API: Webhook config ───────────────────────────────────────
app.get('/api/webhook-config', (req, res) => res.json(loadWebhookConfig()));
app.put('/api/webhook-config', generalLimiter, (req, res) => {
  const config = { discordWebhook: (req.body?.discordWebhook || '').slice(0, 300) };
  saveWebhookConfig(config);
  res.json({ saved: true });
});

// Discord alert proxy — sends job matches to Discord webhook (with retry queue)
app.post('/api/discord-alert', generalLimiter, async (req, res) => {
  const { jobs: alertJobs } = req.body;
  const config = loadWebhookConfig();
  if (!config.discordWebhook) return res.status(400).json({ error: 'No Discord webhook configured', code: 'VALIDATION_ERROR' });
  if (!alertJobs?.length) return res.json({ sent: 0 });

  const embeds = alertJobs.slice(0, 10).map(j => ({
    title: j.title,
    description: `**${j.company}** — ${j.matchScore}% match`,
    url: j.url,
    color: j.matchScore >= 90 ? 0x2ecc71 : j.matchScore >= 80 ? 0x3498db : 0x95a5a6,
    fields: [
      ...(j.salaryMin ? [{ name: 'Salary', value: `${(j.salaryMin/1000).toFixed(0)}k-${(j.salaryMax/1000).toFixed(0)}k PLN`, inline: true }] : []),
      { name: 'Type', value: j.type, inline: true },
      { name: 'Source', value: j.source, inline: true }
    ],
    timestamp: new Date().toISOString()
  }));

  const payload = { username: 'AI Job Hunter', embeds };

  try {
    await sendDiscordWebhook(config.discordWebhook, payload);
    res.json({ sent: embeds.length });
  } catch (err) {
    // Fire-and-forget failed — enqueue for retry
    enqueueWebhook(config.discordWebhook, payload);
    console.warn(`[webhook] Initial send failed, enqueued for retry: ${err.message}`);
    res.json({ sent: 0, queued: true, error: err.message });
  }
});

// ── API: Scrape status ─────────────────────────────────────────
app.get('/api/status', (req, res) => {
  const dataPath = join(__dirname, 'data', 'jobs.json');
  let jobCount = 0;
  let lastRun = null;

  if (existsSync(dataPath)) {
    try {
      const data = JSON.parse(readFileSync(dataPath, 'utf-8'));
      jobCount = (data.jobs || []).length;
    } catch { /* ignore */ }
  }

  let lastRunNewJobs = 0;
  const runsPath = join(__dirname, 'data', 'runs.json');
  if (existsSync(runsPath)) {
    try {
      const runs = JSON.parse(readFileSync(runsPath, 'utf-8'));
      lastRun = runs[0]?.timestamp || null;
      // Sum new jobs from the most recent batch of runs (same timestamp)
      if (runs.length) {
        const batchTime = runs[0]?.timestamp;
        lastRunNewJobs = runs.filter(r => r.timestamp === batchTime).reduce((s, r) => s + (r.new || 0), 0);
      }
    } catch { /* ignore */ }
  }

  res.json({
    scrapeInProgress,
    jobCount,
    lastRun,
    lastRunNewJobs,
    nextRun: lastRun
      ? new Date(new Date(lastRun).getTime() + SCRAPE_INTERVAL_MS).toISOString()
      : 'pending',
    intervalMinutes: SCRAPE_INTERVAL_MS / 60000
  });
});

// ── API: Get company ratings ─────────────────────────────────
app.get('/api/ratings', (req, res) => {
  const ratingsPath = join(__dirname, 'data', 'company-ratings.json');
  if (!existsSync(ratingsPath)) {
    return res.json({});
  }
  try {
    const data = JSON.parse(readFileSync(ratingsPath, 'utf-8'));
    res.json(data);
  } catch {
    res.json({});
  }
});

// ── Salary helpers for /api/job-description ──────────────────
function normalizeBaseSalary(baseSalary) {
  // baseSalary: { "@type": "MonetaryAmount", currency: "PLN", value: { "@type": "QuantitativeValue", minValue, maxValue, unitText } }
  // Also handles flat { value, currency } or { minValue, maxValue } shapes.
  try {
    const val = baseSalary.value || baseSalary;
    let min = val.minValue ?? val.value ?? null;
    let max = val.maxValue ?? val.value ?? null;
    if (min === null && max === null) return null;
    const unit = (val.unitText || '').toUpperCase();
    if (unit === 'YEAR') {
      min = min !== null ? Math.round(min / 12) : null;
      max = max !== null ? Math.round(max / 12) : null;
    } else if (unit === 'HOUR') {
      min = min !== null ? Math.round(min * 168) : null;
      max = max !== null ? Math.round(max * 168) : null;
    }
    // MONTH or no unit — use as-is
    return { min, max };
  } catch {
    return null;
  }
}

function parseSalaryText(salaryText) {
  if (!salaryText) return { min: null, max: null };
  const hasTys = /tys\.?/i.test(salaryText);
  const isAnnual = /\/(yr|year|rok|rocznie|annual)/i.test(salaryText);
  const isHourly = /\/(h|hr|hour|godz)/i.test(salaryText);
  const cleaned = salaryText
    .replace(/\s/g, '')
    .replace(/tys\.?/gi, 'tys')
    .replace(/[a-zA-ZąćęłńóśźżĄĆĘŁŃÓŚŹŻ]+/g, '')
    .replace(/\./g, '');
  function parseNum(str) {
    const parts = str.split(',');
    if (parts.length === 1) return parseFloat(parts[0]);
    if (parts[parts.length - 1].length === 3 && parts.length <= 3) return parseFloat(parts.join(''));
    return parseFloat(parts.join('.'));
  }
  const rangeMatch = cleaned.match(/([\d,]+)[–\-~]([\d,]+)/);
  if (rangeMatch) {
    let min = parseNum(rangeMatch[1]);
    let max = parseNum(rangeMatch[2]);
    if (hasTys) { min = Math.round(min * 1000); max = Math.round(max * 1000); }
    else { min = Math.round(min); max = Math.round(max); }
    if (isHourly || (min < 500 && max < 500)) { min = Math.round(min * 168); max = Math.round(max * 168); }
    if (isAnnual) { min = Math.round(min / 12); max = Math.round(max / 12); }
    return { min, max };
  }
  const singleMatch = cleaned.match(/([\d,]+)/);
  if (singleMatch) {
    let val = parseNum(singleMatch[1]);
    if (hasTys) val *= 1000;
    val = Math.round(val);
    if (isHourly || val < 500) val = Math.round(val * 168);
    if (isAnnual) val = Math.round(val / 12);
    const isDo = /\bdo\b/i.test(salaryText);
    const isOd = /\bod\b/i.test(salaryText);
    if (isDo) return { min: null, max: val };
    if (isOd) return { min: val, max: null };
    return { min: val, max: val };
  }
  return { min: null, max: null };
}

// ── API: Fetch full job description on demand ─────────────────
app.get('/api/job-description', async (req, res) => {
  const { url, fresh } = req.query;
  if (!url) return res.status(400).json({ error: 'Missing url param' });

  // Cache check (skip with ?fresh=true)
  if (fresh !== 'true') {
    const cache = loadDescriptionCache();
    const entry = cache[url];
    if (entry && (Date.now() - entry.cachedAt) < DESCRIPTION_CACHE_TTL_MS) {
      return res.json({ ...entry.data, cached: true });
    }
  }
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36';

  async function fetchDescriptionData() {
    // JustJoin.it: SSR page has rich HTML description
    if (url.includes('justjoin.it/offers/')) {
      const slug = url.split('/offers/')[1];
      // JustJoin redirects /offers/ to /job-offer/
      const pageRes = await fetch(`https://justjoin.it/job-offer/${slug}`, {
        headers: { 'User-Agent': UA },
        redirect: 'follow'
      });
      if (pageRes.ok) {
        const html = await pageRes.text();
        const $ = cheerio.load(html);

        // Try to extract salary from __NEXT_DATA__ (JustJoin embeds offer data server-side)
        let jjSalary = null;
        try {
          const ndEl = $('#__NEXT_DATA__');
          if (ndEl.length) {
            const nd = JSON.parse(ndEl.html());
            const offer = nd.props?.pageProps?.offer || nd.props?.pageProps?.initialData?.offer;
            if (offer?.employmentTypes?.length) {
              const et = offer.employmentTypes[0];
              const min = et.fromPln || et.from || null;
              const max = et.toPln || et.to || null;
              if (min || max) jjSalary = { min, max };
            }
          }
        } catch { /* ignore */ }

        // Find the smallest MuiBox-root div containing rich text (description section)
        const candidates = $('div.MuiBox-root').filter((i, el) => {
          const h = $(el).html() || '';
          return h.includes('<p') && (h.includes('<strong>') || h.includes('<ul>')) && h.length > 200 && h.length < 30000;
        }).toArray().sort((a, b) => ($(a).html() || '').length - ($(b).html() || '').length);
        if (candidates.length) {
          const resp = { description: $(candidates[0]).html(), source: 'ssr' };
          if (jjSalary) resp.salary = jjSalary;
          return resp;
        }
        // Description not found but we may still have salary
        if (jjSalary) {
          return { description: '', source: 'ssr', salary: jjSalary };
        }
      }
    }

    // Pracuj.pl: extract structured sections from __NEXT_DATA__
    // Uses curl because Cloudflare blocks Node.js fetch via TLS fingerprinting
    if (url.includes('pracuj.pl/praca/')) {
      try {
        const { stdout: html } = await execFileAsync('curl', [
          '-s', '-L', '-H', `User-Agent: ${UA}`, url
        ], { timeout: 15000, maxBuffer: 2 * 1024 * 1024 });
        const $ = cheerio.load(html);
        const nextData = $('#__NEXT_DATA__');
        if (nextData.length) {
          try {
            const nd = JSON.parse(nextData.html());
            const offer = nd.props?.pageProps?.dehydratedState?.queries?.[0]?.state?.data;
            if (offer) {
              // Extract salary from Pracuj __NEXT_DATA__
              let pracujSalary = null;
              const salaryText = offer.salaryDisplayText
                || offer.offers?.find(o => o.salaryDisplayText)?.salaryDisplayText
                || offer.offers?.find(o => o.salary)?.salary
                || offer.salary
                || '';
              if (salaryText) {
                const parsed = parseSalaryText(salaryText);
                if (parsed.min || parsed.max) pracujSalary = parsed;
              }

              if (offer.sections) {
                let desc = '';
                for (const section of offer.sections) {
                  if (section.title) desc += `<h3>${section.title}</h3>`;
                  const model = section.model || {};
                  if (model.paragraphs) {
                    desc += model.paragraphs.filter(p => p.trim()).map(p => `<p>${p}</p>`).join('');
                  }
                  if (model.bullets) {
                    desc += '<ul>' + model.bullets.map(b => `<li>${b}</li>`).join('') + '</ul>';
                  }
                  const allItems = [...(model.items || []), ...(model.customItems || [])];
                  if (allItems.length) {
                    desc += '<ul>' + allItems.map(it => `<li>${typeof it === 'string' ? it : it.name || ''}</li>`).join('') + '</ul>';
                  }
                  // subSections (e.g. requirements-expected, requirements-optional)
                  for (const sub of (section.subSections || [])) {
                    if (sub.title) desc += `<h4>${sub.title}</h4>`;
                    const sm = sub.model || {};
                    if (sm.bullets) desc += '<ul>' + sm.bullets.map(b => `<li>${b}</li>`).join('') + '</ul>';
                    const subItems = [...(sm.items || []), ...(sm.customItems || [])];
                    if (subItems.length) desc += '<ul>' + subItems.map(it => `<li>${typeof it === 'string' ? it : it.name || ''}</li>`).join('') + '</ul>';
                  }
                }
                if (desc.length > 100) {
                  const resp = { description: desc, source: 'next-data' };
                  if (pracujSalary) resp.salary = pracujSalary;
                  return resp;
                }
              }
              // No sections but maybe salary
              if (pracujSalary) {
                return { description: '', source: 'next-data', salary: pracujSalary };
              }
            }
          } catch { /* ignore parse errors */ }
        }
      } catch (err) {
        console.error('[api] Pracuj.pl curl fetch failed:', err.message);
      }
    }

    // Generic fallback: fetch the page and try multiple extraction strategies
    const htmlRes = await fetch(url, {
      headers: { 'User-Agent': UA },
      redirect: 'follow'
    });
    if (!htmlRes.ok) {
      return { description: '', source: 'none' };
    }
    const html = await htmlRes.text();
    const $ = cheerio.load(html);

    // Strategy 1: JSON-LD JobPosting schema
    let ldDescription = '';
    let ldSalary = null;
    $('script[type="application/ld+json"]').each((_, el) => {
      try {
        const ld = JSON.parse($(el).html());
        const items = ld['@graph'] || (Array.isArray(ld) ? ld : [ld]);
        for (const item of items) {
          if (item['@type'] === 'JobPosting') {
            if (item.description && !ldDescription) ldDescription = item.description;
            if (item.baseSalary && !ldSalary) ldSalary = normalizeBaseSalary(item.baseSalary);
            if (ldDescription && ldSalary) return false; // break .each()
          }
        }
      } catch { /* ignore */ }
    });
    if (ldDescription) {
      const resp = { description: ldDescription, source: 'ld+json' };
      if (ldSalary) resp.salary = ldSalary;
      return resp;
    }

    // Strategy 2: Common job description selectors
    const selectors = [
      '[data-testid="job-description"]',
      '.job-description', '.offer-description', '.description-content',
      '[class*="description"]', 'article'
    ];
    for (const sel of selectors) {
      const el = $(sel).first();
      if (el.length && el.html().length > 100) {
        return { description: el.html(), source: 'selector' };
      }
    }

    return { description: '', source: 'none' };
  }

  try {
    const data = await fetchDescriptionData();
    // Cache successful fetches (skip empty/none results to avoid caching failures)
    if (data.description || data.salary) {
      let cache = loadDescriptionCache();
      cache[url] = { data, cachedAt: Date.now() };
      cache = pruneDescriptionCache(cache);
      saveDescriptionCache(cache);
    }
    res.json(data);
  } catch (err) {
    console.error('[api] Job description fetch error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ── Shared context builders ──────────────────────────────────
function buildJobContext(job) {
  const jobSkills = Array.isArray(job.skills) ? job.skills : [];
  return [
    `Title: ${job.title}`,
    `Company: ${job.company}`,
    job.location ? `Location: ${job.location}` : '',
    job.type ? `Work type: ${job.type}` : '',
    job.experience ? `Experience level: ${job.experience}` : '',
    jobSkills.length ? `Required skills: ${jobSkills.join(', ')}` : '',
    job.salaryMin && job.salaryMax ? `Salary: ${job.salaryMin}-${job.salaryMax} PLN/month` : '',
    job.description && job.description !== job.title ? `Description: ${job.description}` : ''
  ].filter(Boolean).join('\n');
}

function buildProfileContext(profile) {
  const skills = Array.isArray(profile.skills) ? profile.skills : [];
  const workHistory = Array.isArray(profile.workHistory) ? profile.workHistory : [];
  const education = Array.isArray(profile.education) ? profile.education : [];
  const projects = Array.isArray(profile.projects) ? profile.projects : [];
  const certifications = Array.isArray(profile.certifications) ? profile.certifications : [];
  const languages = Array.isArray(profile.languages) ? profile.languages : [];

  return [
    `Name: ${profile.name}`,
    `Current/target role: ${profile.title}`,
    skills.length ? `Skills: ${skills.map(s => typeof s === 'string' ? s : `${s.name} (${s.level})`).join(', ')}` : '',
    profile.experience ? `Experience level: ${profile.experience}` : '',
    profile.preferredType ? `Preferred work type: ${profile.preferredType}` : '',
    profile.summary ? `Professional summary: ${profile.summary}` : '',
    workHistory.length ? `Work history:\n${workHistory.map(w => `- ${w.title} at ${w.company} (${w.from}–${w.to})\n  ${w.description}`).join('\n')}` : '',
    education.length ? `Education:\n${education.map(e => `- ${e.degree} at ${e.institution} (${e.from}–${e.to})`).join('\n')}` : '',
    projects.length ? `Key projects:\n${projects.map(p => `- ${p.name} [${p.techStack}]: ${p.description}${p.link ? ' (' + p.link + ')' : ''}`).join('\n')}` : '',
    certifications.length ? `Certifications:\n${certifications.map(c => `- ${c.name} — ${c.issuer} (${c.date})`).join('\n')}` : '',
    languages.length ? `Languages: ${languages.map(l => `${l.language} (${l.level})`).join(', ')}` : ''
  ].filter(Boolean).join('\n');
}

// ── CV generation prompt builder ────────────────────────────
function buildCVSystemPrompt(language = 'en') {
  const isPL = language === 'pl';
  const formatOverride = isPL
    ? `\n<format_override>\nWAŻNE — Wymagania formatowania wyjścia:\n- Sekcja A (CV): użyj czystego tekstu, NIE markdown. WIELKIE LITERY dla nagłówków sekcji (np. PODSUMOWANIE ZAWODOWE, DOŚWIADCZENIE). Myślniki (-) dla punktów. Brak pogrubień, kursywy, ani nagłówków markdown.\n- Pisz WYŁĄCZNIE po polsku.\n</format_override>`
    : `\n<format_override>\nIMPORTANT — Output formatting requirements:\n- Section A (CV): use plain text, NOT markdown. Use ALL CAPS for section headers (e.g., PROFESSIONAL SUMMARY, WORK EXPERIENCE). Use dashes (-) for bullet points. No bold, italic, or markdown headers.\n- Keep to 1-2 pages of text.\n</format_override>`;

  const prompt = loadCVGenerationPrompt();
  if (prompt) {
    return prompt + formatOverride;
  }

  // Inline fallback if file not found
  return (isPL
    ? 'Jesteś profesjonalnym autorem CV specjalizującym się w branży IT i AI na warszawskim rynku pracy. Pisz WYŁĄCZNIE po polsku.'
    : 'You are a professional CV writer specialising in tech and AI industry CVs for the Warsaw job market.')
    + '\n\nRules:\n- Plain text only — no markdown\n- CAPS for section headers\n- Dashes for bullet points\n- Max 1-2 pages\n- Emphasize matching skills first\n- Quantify achievements where possible\n- Do not fabricate experience\n\n' + EXPERIENCE_TRANSFORMATION_PROMPT;
}

// ── CV correction system prompt (used for iter 2+ in refine loop) ────
const CV_CORRECTION_PROMPT = `You are a precise CV editor. You will receive a previous CV and a list of specific fixes. Your job is to apply ONLY those fixes and output the corrected CV.

Rules:
- Copy the previous CV exactly, changing ONLY the lines/sections mentioned in the fixes
- Do not rewrite sections that were not flagged
- Do not add new content that was not requested
- Do not remove content that was not flagged for removal
- Preserve the exact structure, ordering, and formatting of the original
- If a fix says to add a keyword, find the most natural place to insert it without rewriting the whole bullet
- If a fix says to rewrite a claim, replace only that specific phrase

Output format: Return the corrected CV in the same format as the original (## A. Role-targeted CV, ## B. Tailoring notes, ## C. Filename suggestion). The tailoring notes should list what was changed.

CRITICAL: Your output must be the previous CV with surgical edits applied. If you regenerate from scratch, you will introduce new errors. Change as little as possible.`;

// Parse structured CV output into sections A (CV text), B (tailoring notes), C (filename)
function parseCVOutput(text) {
  const sectionA = text.match(/##\s*A\.?\s*Role-targeted CV\s*\n([\s\S]*?)(?=##\s*B\.?\s*Tailoring notes|$)/i);
  const sectionB = text.match(/##\s*B\.?\s*Tailoring notes\s*\n([\s\S]*?)(?=##\s*C\.?\s*Filename suggestion|$)/i);
  const sectionC = text.match(/##\s*C\.?\s*Filename suggestion\s*\n([\s\S]*?)$/i);

  const cvText = (sectionA ? sectionA[1] : text).trim();
  const tailoringNotes = sectionB ? sectionB[1].trim() : null;
  const filenameSuggestion = sectionC ? sectionC[1].trim().replace(/[`\n]/g, '') : null;

  return { cvText, tailoringNotes, filenameSuggestion };
}

// ── Experience transformation prompt ─────────────────────────
const EXPERIENCE_TRANSFORMATION_PROMPT = `CRITICAL — Section ordering for career changers:
If the candidate's EMPLOYMENT is IT support/helpdesk/QA but their PROJECTS show software engineering or AI work:
1. Put SELECTED PROJECTS section BEFORE PROFESSIONAL EXPERIENCE — projects are the real evidence
2. Keep employment section SHORT — max 2 bullets per role, focus on transferable outcomes not duties
3. DO NOT let employment bullets sound like the main selling point — they're context, not the pitch

Project emphasis:
- Each project needs a concrete scale indicator: "7 job boards", "46 properties", "1000+ listings"
- Frame projects as SHIPPED products, not homework: "Built and deployed" not "Created a project"
- Show the full stack: "backend API + frontend dashboard + AI pipeline" not just "built an app"

Employment reframing:
- Convert IT support duties into OUTCOMES: "Resolved 200+ tickets/month" not "Managed tickets"
- Connect helpdesk to engineering: debugging → systematic problem decomposition, user communication → requirements gathering
- If no metrics exist, use team-level impact: "Adopted by team", "Reduced repeat incidents"

Bilingual candidates: mention English + Polish prominently — major differentiator in Warsaw market.`;

// ── CV rater prompt ──────────────────────────────────────────
const CV_RATER_PROMPT = `You are a blunt, high-standard CV writing evaluator. You assess how well the CV was CRAFTED from the available candidate materials — NOT whether the candidate is qualified for the role. If the candidate lacks experience in an area, that is NOT a writing failure. Only penalize if the CV failed to optimize what IS available.

You detect: generic wording, inflated claims, weak evidence, poor structure, unclear fit signaling, bad seniority calibration, missed ATS keywords, and rule violations.

Focus on: Did the writer pull the best evidence forward? Is the writing concise and outcome-oriented? Are claims calibrated honestly? Are JD keywords covered? Does the CV follow structural rules?

Category definitions:
- relevanceOptimization: Did the CV pull the most relevant experience forward and position it well? Is the best stuff front and center given available materials?
- contentQuality: Is writing evidence-led, concise, outcome-oriented? No fluff, no duty descriptions, no generic wording? Does Summary Line 1 contain a unique, specific detail?
- calibration: Are claims honest? No inflation, no forbidden inferences? Headline matches actual evidence? Watch for "production-grade", "agentic", "senior" without evidence.
- atsCoverage: Are top JD keywords placed naturally across headline/summary/skills/bullets? Check action-oriented terms like "code review", "design review", "best practices" — not just tech stack.
- ruleCompliance: Max 2 bullets per role (count them), each bullet max 15 words (count them), 2-line summary, projects before experience for career changers, 1 page.

Scoring guide:
- 1-2: Fundamentally broken — missing sections, fabricated content, or completely wrong positioning
- 3-4: Major issues — multiple inflations, critical ATS misses, or duty-description bullets throughout
- 5-6: Functional but weak — some good elements mixed with generic wording or calibration issues
- 7: Good — well-targeted, mostly clean, minor issues only
- 8: Excellent — tight, evidence-led, strong ATS coverage, honest calibration
- 9-10: Near-perfect — every word earns its place, recruiter would immediately shortlist
A CV that follows structural rules, has honest calibration, and reasonably targets the role should score at least 6. Do not score below 3 unless the CV is fundamentally broken.

Output ONLY valid JSON — no prose, no markdown wrapper, no explanation. Use this exact schema:
{
  "overall": <number 0-10>,
  "scores": {
    "relevanceOptimization": <number 0-10>,
    "contentQuality": <number 0-10>,
    "calibration": <number 0-10>,
    "atsCoverage": <number 0-10>,
    "ruleCompliance": <number 0-10>
  },
  "rule_violations": [
    {"rule": "<rule_name>", "location": "<section > bullet>", "current": "<what it says now>", "fix": "<exact fix instruction>"}
  ],
  "inflation_flags": [
    {"location": "<section>", "claim": "<inflated claim>", "evidence": "<what evidence actually shows>", "rewrite": "<calibrated rewrite>"}
  ],
  "missed_keywords": [
    {"keyword": "<keyword>", "in_body": false, "suggestion": "<where and how to add it>"}
  ],
  "verdict": "<one sentence recruiter reaction>"
}`;

// ── CV rating helpers ─────────────────────────────────────────
function parseRating(text) {
  // Try JSON parsing first (new structured format)
  try {
    // Robust JSON extraction: find first { and last } to handle prose wrappers and code fences
    const firstBrace = text.indexOf('{');
    const lastBrace = text.lastIndexOf('}');
    if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) throw new Error('No JSON object found');
    const jsonText = text.substring(firstBrace, lastBrace + 1);
    const parsed = JSON.parse(jsonText);

    if (parsed && typeof parsed.overall === 'number') {
      const structuredFixes = {
        rule_violations: parsed.rule_violations || [],
        inflation_flags: parsed.inflation_flags || [],
        missed_keywords: parsed.missed_keywords || []
      };

      // Stringify structured fixes for backwards-compat improvements field
      const improvementLines = [
        ...structuredFixes.rule_violations.map(v => `[RULE] ${v.location}: ${v.fix}`),
        ...structuredFixes.inflation_flags.map(f => `[INFLATION] ${f.location} — "${f.claim}" → "${f.rewrite}"`),
        ...structuredFixes.missed_keywords.map(k => `[KEYWORD] Add "${k.keyword}": ${k.suggestion}`)
      ];

      return {
        overall: parsed.overall,
        scores: {
          relevanceOptimization: parsed.scores?.relevanceOptimization ?? 5,
          contentQuality: parsed.scores?.contentQuality ?? 5,
          calibration: parsed.scores?.calibration ?? 5,
          atsCoverage: parsed.scores?.atsCoverage ?? 5,
          ruleCompliance: parsed.scores?.ruleCompliance ?? 5
        },
        improvements: improvementLines.join('\n'),
        verdict: parsed.verdict || '',
        structuredFixes,
        raw: text
      };
    }
  } catch (_) {
    // Fall through to legacy regex parsing
  }

  // Legacy regex fallback for old prose format
  const extractScore = (label) => {
    const m = text.match(new RegExp(`${label}:\\s*(\\d+(?:\\.\\d+)?)\\s*/\\s*10`, 'i'));
    return m ? parseFloat(m[1]) : 5;
  };

  const improvementsMatch = text.match(/IMPROVEMENTS:\s*([\s\S]*?)(?=VERDICT:|$)/i);
  const verdictMatch = text.match(/VERDICT:\s*(.+)/i);

  return {
    overall: extractScore('OVERALL'),
    scores: {
      relevanceOptimization: extractScore('RELEVANCE_OPTIMIZATION'),
      contentQuality: extractScore('CONTENT_QUALITY'),
      calibration: extractScore('CALIBRATION'),
      atsCoverage: extractScore('ATS_COVERAGE'),
      ruleCompliance: extractScore('RULE_COMPLIANCE')
    },
    improvements: improvementsMatch ? improvementsMatch[1].trim() : '',
    verdict: verdictMatch ? verdictMatch[1].trim() : '',
    structuredFixes: { rule_violations: [], inflation_flags: [], missed_keywords: [] },
    raw: text
  };
}

async function rateCVText(cvText, jobContext, profileContext) {
  const message = await anthropic.messages.create({
    model: MODELS.smart,
    max_tokens: 1500,
    system: CV_RATER_PROMPT,
    messages: [{
      role: 'user',
      content: `<cv>\n${cvText}\n</cv>\n\n<job>\n${jobContext}\n</job>\n\n<candidate>\n${profileContext}\n</candidate>`
    }]
  });
  return parseRating(message.content[0].text);
}

// ── CV PDF generator helper ───────────────────────────────────
async function generatePDF(cvText, profile, template, jobId) {
  const pup = getPuppeteer();
  let browser;
  try {
    browser = await pup.launch({
      headless: 'new',
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu', '--disable-dev-shm-usage']
    });
    const page = await browser.newPage();
    const htmlContent = cvTextToHtml(cvText, profile, template);
    await page.setContent(htmlContent, { waitUntil: 'networkidle0' });
    const pdfBuffer = await page.pdf({
      format: 'A4',
      margin: { top: '1.2cm', bottom: '1.2cm', left: '0cm', right: '0cm' },
      printBackground: true
    });

    const filename = `${(jobId || 'cv-' + Date.now())}.pdf`;
    const pdfPath = join(CVS_DIR, filename);
    writeFileSync(pdfPath, pdfBuffer);

    console.log(`[AI] CV PDF generated: ${filename}`);
    return { pdfPath: `data/cvs/${filename}`, pdfBase64: pdfBuffer.toString('base64') };
  } finally {
    if (browser) try { await browser.close(); } catch {}
  }
}

// ── CL generation prompt builder ────────────────────────────
function buildCLSystemPrompt(language = 'en') {
  const isPL = language === 'pl';
  const formatOverride = isPL
    ? `\n<format_override>\nWAŻNE — Wymagania formatowania wyjścia:\n- Użyj nagłówków markdown ## A., ## B., ## C. do rozdzielenia sekcji.\n- Treść listu motywacyjnego: czysty tekst, bez markdown.\n- Pisz WYŁĄCZNIE po polsku.\n</format_override>`
    : `\n<format_override>\nIMPORTANT — Output formatting requirements:\n- Use markdown headers ## A., ## B., ## C. to separate sections.\n- Cover letter body: plain text only, no markdown.\n</format_override>`;

  const prompt = loadCLGenerationPrompt();
  if (prompt) {
    return prompt + formatOverride + '\n\n' + EXPERIENCE_TRANSFORMATION_PROMPT;
  }

  // Inline fallback if file not found
  return (isPL
    ? 'Jesteś doradcą kariery piszącym listy motywacyjne dla specjalistów IT na warszawskim rynku pracy.\nPisz WYŁĄCZNIE po polsku.\n\nZasady:\n- 3-4 akapity maksymalnie\n- Zacznij od "Szanowni Państwo z [Firma]"\n- NIE używaj ogólnikowych fraz typu "Zwracam się z uprzejmą prośbą"\n- Odwołuj się do konkretnych umiejętności z oferty\n- Tylko czysty tekst, bez formatowania markdown'
    : 'You are a career advisor writing cover letters for tech professionals in the Warsaw job market.\n\nRules:\n- Write 3-4 paragraphs maximum\n- Address "Dear Hiring Team at [Company]"\n- Do NOT use generic filler phrases like "I am writing to express my interest"\n- Reference specific skills from the job listing that match the candidate\n- Output plain text only, no markdown formatting')
    + '\n\n' + EXPERIENCE_TRANSFORMATION_PROMPT;
}

// Parse structured CL output into sections A (cover letter), B (tailoring notes), C (filename)
function parseCLOutput(text) {
  const sectionA = text.match(/##\s*A\.?\s*Tailored Cover Letter\s*\n([\s\S]*?)(?=##\s*B\.?\s*Tailoring Notes|$)/i);
  const sectionB = text.match(/##\s*B\.?\s*Tailoring Notes\s*\n([\s\S]*?)(?=##\s*C\.?\s*Filename Suggestion|$)/i);
  const sectionC = text.match(/##\s*C\.?\s*Filename Suggestion\s*\n([\s\S]*?)$/i);

  const coverLetter = (sectionA ? sectionA[1] : text).trim();
  const tailoringNotes = sectionB ? sectionB[1].trim() : null;
  const filenameSuggestion = sectionC ? sectionC[1].trim().replace(/[`\n]/g, '') : null;

  return { coverLetter, tailoringNotes, filenameSuggestion };
}

// ── AI: Generate Cover Letter ─────────────────────────────────
app.post('/api/generate-cover-letter', aiLimiter, async (req, res) => {
  if (!anthropic) {
    return res.status(503).json({ error: 'AI features require an API key. Set ANTHROPIC_API_KEY in .env', code: 'AI_UNAVAILABLE' });
  }

  const { profile, job, language = 'en' } = req.body;
  if (!profile || !job) {
    return res.status(400).json({ error: 'Missing profile or job data', code: 'VALIDATION_ERROR' });
  }

  const jobContext = buildJobContext(job);
  const profileContext = buildProfileContext(profile);
  const isPL = language === 'pl';

  try {
    const message = await anthropic.messages.create({
      model: MODELS.fast,
      max_tokens: 2000,
      system: buildCLSystemPrompt(language),
      messages: [{
        role: 'user',
        content: `${isPL ? 'Napisz list motywacyjny dla tego kandydata aplikującego na to stanowisko.' : 'Write a cover letter for this candidate applying to this job.'}

<candidate>
${profileContext}
</candidate>

<job>
${jobContext}
</job>`
      }]
    });

    const { coverLetter, tailoringNotes, filenameSuggestion } = parseCLOutput(message.content[0].text);
    res.json({ coverLetter, tailoringNotes, filenameSuggestion });
  } catch (err) {
    console.error('[AI] Cover letter generation failed:', err.message);
    res.status(500).json({ error: 'AI generation failed: ' + err.message, code: 'AI_ERROR' });
  }
});

// ── AI: Generate CV ───────────────────────────────────────────
app.post('/api/generate-cv', aiLimiter, async (req, res) => {
  if (!anthropic) {
    return res.status(503).json({ error: 'AI features require an API key. Set ANTHROPIC_API_KEY in .env', code: 'AI_UNAVAILABLE' });
  }

  const { profile, job, format = 'chronological', language = 'en' } = req.body;
  if (!profile || !job) {
    return res.status(400).json({ error: 'Missing profile or job data', code: 'VALIDATION_ERROR' });
  }

  const jobContext = buildJobContext(job);
  const profileContext = buildProfileContext(profile);

  try {
    const message = await anthropic.messages.create({
      model: MODELS.smart,
      max_tokens: 4000,
      system: buildCVSystemPrompt(language),
      messages: [{
        role: 'user',
        content: `<candidate>\n${profileContext}\n</candidate>\n\n<job>\n${jobContext}\n</job>`
      }]
    });

    const raw = message.content[0].text;
    const { cvText, tailoringNotes, filenameSuggestion } = parseCVOutput(raw);
    res.json({ cv: cvText, tailoringNotes, filenameSuggestion, format });
  } catch (err) {
    console.error('[AI] CV generation failed:', err.message);
    res.status(500).json({ error: 'AI generation failed: ' + err.message, code: 'AI_ERROR' });
  }
});

// ── AI: Interview Prep Sheet ──────────────────────────────────
app.post('/api/generate-interview-prep', aiLimiter, async (req, res) => {
  if (!anthropic) return res.status(503).json({ error: 'AI features require an API key. Set ANTHROPIC_API_KEY in .env', code: 'AI_UNAVAILABLE' });

  const { profile: prof, job } = req.body;
  if (!prof || !job) return res.status(400).json({ error: 'Missing profile or job data', code: 'VALIDATION_ERROR' });

  try {
    const jobContext = buildJobContext(job);
    const profileContext = buildProfileContext(prof);

    const message = await anthropic.messages.create({
      model: MODELS.fast,
      max_tokens: 2000,
      system: `You are a career coach preparing a candidate for a job interview. Generate a practical interview prep sheet.

Include these sections:
1. COMPANY SNAPSHOT — What to know about the company (2-3 bullet points based on available info)
2. TECHNICAL QUESTIONS — 5-7 likely technical questions based on the required skills
3. BEHAVIORAL QUESTIONS — 3-4 questions common for this role level
4. YOUR TALKING POINTS — 3-4 ways to connect the candidate's experience to this role's requirements
5. QUESTIONS TO ASK THEM — 3-4 thoughtful questions the candidate should ask the interviewer

Rules:
- Be specific to this exact role and company, not generic
- Reference the candidate's actual projects and skills from their profile
- Keep each bullet concise (1-2 sentences)
- Output plain text with section headers, no markdown formatting`,
      messages: [{
        role: 'user',
        content: `Prepare me for an interview:\n\n<my_profile>\n${profileContext}\n</my_profile>\n\n<target_job>\n${jobContext}\n</target_job>`
      }]
    });

    res.json({ prep: message.content[0].text });
  } catch (err) {
    console.error('[AI] Interview prep failed:', err.message);
    res.status(500).json({ error: 'AI generation failed: ' + err.message, code: 'AI_ERROR' });
  }
});

// ── AI: Extract Profile from LinkedIn / CV ───────────────────

let stealthRegistered = false;
function getPuppeteer() {
  if (!stealthRegistered) {
    puppeteerExtra.use(StealthPlugin());
    stealthRegistered = true;
  }
  return puppeteerExtra;
}

const PROFILE_EXTRACTION_PROMPT = `You are a profile data extractor. Given raw text from a LinkedIn profile or CV/resume, extract structured profile information.

Return a JSON object with these fields (include only fields you can find evidence for):

{
  "name": "Full name",
  "title": "Current or most recent job title / target role",
  "skills": [
    { "name": "Skill Name", "level": "expert | proficient | familiar | learning" }
  ],
  "experience": "intern | junior | mid | senior",
  "summary": "2-3 sentence professional summary based on the profile content",
  "workHistory": [
    { "title": "Job Title", "company": "Company Name", "from": "Start year", "to": "End year or Present", "description": "Brief role description" }
  ],
  "education": [
    { "institution": "University/School", "degree": "Degree and field", "from": "Start year", "to": "End year" }
  ],
  "projects": [
    { "name": "Project Name", "techStack": "Technologies used", "description": "What it does", "link": "" }
  ],
  "certifications": [
    { "name": "Certification Name", "issuer": "Issuing Organization", "date": "Year or date" }
  ],
  "languages": [
    { "language": "Language Name", "level": "native | fluent | intermediate | basic" }
  ]
}

Rules:
- Return ONLY valid JSON, no markdown, no explanation
- Output high-priority fields first: name, title, skills, experience, summary, workHistory — then education, projects, certifications, languages
- For skills, extract ALL individual technology/tool names mentioned anywhere in the profile (job descriptions, endorsements, skills section, project details). Aim for 10-30 skills. Return each as {"name": "SkillName", "level": "expert|proficient|familiar|learning"}. Infer level from context: 5+ years or lead/architect role = expert, 2-5 years or solid project usage = proficient, mentioned but limited context = familiar, listed as "learning" or "basic" = learning. Default to "proficient" if unsure. Use specific names (e.g. "Python", "React", "Docker", not "programming languages")
- For workHistory, include ALL positions listed on the profile, up to 10. Each must have title, company, from, to, and a 1-2 sentence description
- For experience level, infer from total years of professional experience: 0-1=intern, 1-2=junior, 2-5=mid, 5+=senior
- For language levels, map CEFR levels: C2/C1=fluent, B2/B1=intermediate, A2/A1=basic, native=native
- Omit empty arrays (don't include "projects": [] if no projects found)
- Dates should be simple years or "Present" where applicable
- Keep descriptions concise (1-2 sentences max)`;

async function scrapeLinkedInProfile(url) {
  const pup = getPuppeteer();
  let browser;
  try {
    browser = await pup.launch({
      headless: 'new',
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu', '--disable-dev-shm-usage']
    });
    const page = await browser.newPage();
    await page.setViewport({ width: 1024, height: 768 });
    await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36');

    // Load stored LinkedIn session cookies if available
    const linkedinCreds = getCredentials('linkedin');
    if (linkedinCreds?.cookies?.length) {
      console.log(`[AI] Using stored LinkedIn session (${linkedinCreds.cookies.length} cookies)`);
      await page.setCookie(...linkedinCreds.cookies);
    }

    await page.setRequestInterception(true);
    page.on('request', req => {
      const type = req.resourceType();
      if (['image', 'font', 'media', 'stylesheet'].includes(type)) req.abort();
      else req.continue();
    });

    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    // Wait a bit for dynamic content to load after DOM is ready
    await new Promise(r => setTimeout(r, 3000));

    // Check for auth wall
    const currentUrl = page.url();
    if (currentUrl.includes('/authwall') || currentUrl.includes('/login')) {
      throw new Error('LinkedIn profile requires sign-in. Go to Auto-Apply → Login to LinkedIn first, then retry the import.');
    }

    // Dismiss cookie consent
    await page.evaluate(() => {
      for (const btn of document.querySelectorAll('button')) {
        const text = btn.textContent?.trim().toLowerCase();
        if (text.includes('reject') || text.includes('decline') || text === 'accept') {
          btn.click(); return;
        }
      }
    });
    await new Promise(r => setTimeout(r, 1000));

    // Scroll the full page to trigger lazy-loaded sections
    await page.evaluate(async () => {
      const delay = ms => new Promise(r => setTimeout(r, ms));
      const scrollHeight = () => document.body.scrollHeight;
      let prev = 0;
      for (let i = 0; i < 20; i++) {
        window.scrollBy(0, 600);
        await delay(400);
        if (scrollHeight() === prev && i > 5) break;
        prev = scrollHeight();
      }
      window.scrollTo(0, 0);
    });
    await new Promise(r => setTimeout(r, 1000));

    // Expand "Show all X experiences/education/skills/etc." buttons
    await page.evaluate(async () => {
      const delay = ms => new Promise(r => setTimeout(r, ms));
      // Click all "Show all" / "See more" / "+N skills" links
      const expandButtons = Array.from(document.querySelectorAll('a, button, span')).filter(el => {
        const text = (el.textContent || '').trim().toLowerCase();
        return text.match(/^show all \d+/) ||
               text.match(/^\+\d+ skill/) ||
               text === 'see more' ||
               text.match(/^show \d+ more/);
      });
      for (const btn of expandButtons) {
        try { btn.click(); await delay(500); } catch {}
      }
    });
    await new Promise(r => setTimeout(r, 2000));

    // Scroll again after expansions to capture newly loaded content
    await page.evaluate(async () => {
      const delay = ms => new Promise(r => setTimeout(r, ms));
      for (let i = 0; i < 15; i++) {
        window.scrollBy(0, 600);
        await delay(300);
      }
    });
    await new Promise(r => setTimeout(r, 1000));

    // Click any remaining "see more" buttons within sections (description expansions)
    await page.evaluate(async () => {
      const delay = ms => new Promise(r => setTimeout(r, ms));
      const seeMoreBtns = Array.from(document.querySelectorAll('button, a')).filter(el => {
        const text = (el.textContent || '').trim().toLowerCase();
        return text === 'see more' || text === '…see more' || text === '...see more';
      });
      for (const btn of seeMoreBtns) {
        try { btn.click(); await delay(300); } catch {}
      }
    });
    await new Promise(r => setTimeout(r, 1000));

    const text = await page.evaluate(() => document.body.innerText);
    if (!text || text.length < 100) {
      throw new Error('Could not extract profile content. The profile may be private or LinkedIn is blocking access.');
    }
    console.log(`[AI] LinkedIn profile text length: ${text.length} chars`);
    return text.slice(0, 30000);
  } finally {
    if (browser) try { await browser.close(); } catch {}
  }
}

function repairTruncatedJSON(text) {
  let json = text.replace(/^```(?:json)?\s*/m, '').replace(/```\s*$/, '').trim();
  try { return JSON.parse(json); } catch {}

  // Remove trailing comma or partial key-value pairs
  json = json.replace(/,\s*$/, '');
  json = json.replace(/,?\s*"[^"]*$/, '');
  json = json.replace(/,?\s*"[^"]*":\s*("[^"]*)?$/, '');
  json = json.replace(/,?\s*"[^"]*":\s*\[?\s*$/, '');

  // Count open brackets/braces and close them
  let inString = false;
  const opens = { '{': 0, '[': 0 };
  const closes = { '}': '{', ']': '[' };
  for (let i = 0; i < json.length; i++) {
    const c = json[i];
    if (c === '"' && (i === 0 || json[i - 1] !== '\\')) { inString = !inString; continue; }
    if (inString) continue;
    if (c in opens) opens[c]++;
    if (c in closes) opens[closes[c]]--;
  }
  json += ']'.repeat(Math.max(0, opens['[']));
  json += '}'.repeat(Math.max(0, opens['{']));

  try { return JSON.parse(json); } catch { return null; }
}

app.post('/api/extract-profile', aiLimiter, async (req, res) => {
  if (!anthropic) {
    return res.status(503).json({ error: 'AI features require an API key. Set ANTHROPIC_API_KEY in .env', code: 'AI_UNAVAILABLE' });
  }

  const { source, text, url, pdfBase64 } = req.body;
  if (!source || !['linkedin', 'cv', 'cv-pdf'].includes(source)) {
    return res.status(400).json({ error: 'Invalid source. Use "linkedin", "cv", or "cv-pdf".', code: 'VALIDATION_ERROR' });
  }

  let rawText = '';

  try {
    if (source === 'linkedin') {
      if (!url || !/^https:\/\/(www\.)?linkedin\.com\/in\/.+/.test(url)) {
        return res.status(400).json({ error: 'Invalid LinkedIn profile URL (expected https://www.linkedin.com/in/...)' });
      }
      console.log(`[AI] Scraping LinkedIn profile: ${url}`);
      rawText = await scrapeLinkedInProfile(url);
    } else if (source === 'cv') {
      if (!text || text.length < 50) {
        return res.status(400).json({ error: 'CV text too short (min 50 characters)' });
      }
      rawText = text.slice(0, 20000);
    } else if (source === 'cv-pdf') {
      if (!pdfBase64) {
        return res.status(400).json({ error: 'Missing PDF data', code: 'VALIDATION_ERROR' });
      }
      let pdfBuffer;
      try {
        pdfBuffer = Buffer.from(pdfBase64, 'base64');
        if (pdfBuffer.length < 5 || pdfBuffer.slice(0, 5).toString('ascii') !== '%PDF-') {
          return res.status(400).json({ error: 'Invalid PDF: file does not start with a PDF header.', code: 'INVALID_PDF' });
        }
      } catch {
        return res.status(400).json({ error: 'Invalid PDF: could not decode base64 data.', code: 'INVALID_PDF' });
      }
      let pdfDoc;
      try {
        pdfDoc = await getDocument({ data: new Uint8Array(pdfBuffer) }).promise;
      } catch (pdfErr) {
        const msg = pdfErr?.message || '';
        if (msg.includes('password') || msg.includes('encrypted')) {
          return res.status(422).json({ error: 'PDF is password-protected or encrypted. Please remove the password and retry.', code: 'ENCRYPTED_PDF' });
        }
        return res.status(422).json({ error: 'Could not parse the PDF. The file may be malformed or corrupted.', code: 'INVALID_PDF' });
      }
      const pages = [];
      for (let i = 1; i <= pdfDoc.numPages; i++) {
        const page = await pdfDoc.getPage(i);
        const content = await page.getTextContent();
        pages.push(content.items.map(item => item.str).join(' '));
      }
      rawText = pages.join('\n');
      if (!rawText || rawText.length < 50) {
        return res.status(422).json({ error: 'Could not extract enough text from the PDF. It may be a scanned image.', code: 'PDF_NO_TEXT' });
      }
      rawText = rawText.slice(0, 20000);
    }

    console.log(`[AI] Extracting profile from ${source} (${rawText.length} chars)...`);
    const message = await anthropic.messages.create({
      model: MODELS.fast,
      max_tokens: 4096,
      system: PROFILE_EXTRACTION_PROMPT,
      messages: [{ role: 'user', content: `Extract profile data from this text:\n\n<text>\n${rawText}\n</text>` }]
    });

    let profile = null;
    const responseText = message.content[0].text;
    const wasTruncated = message.stop_reason === 'max_tokens';

    if (wasTruncated) {
      console.warn(`[AI] Profile extraction truncated (stop_reason: max_tokens). Attempting JSON repair...`);
      profile = repairTruncatedJSON(responseText);

      if (!profile) {
        console.warn(`[AI] JSON repair failed. Retrying with higher limit and tighter prompt...`);
        const retryMessage = await anthropic.messages.create({
          model: MODELS.fast,
          max_tokens: 6000,
          system: PROFILE_EXTRACTION_PROMPT,
          messages: [{ role: 'user', content: `Extract profile data from this text. Limit workHistory to the 5 most recent positions. Omit projects and certifications to save space.\n\n<text>\n${rawText}\n</text>` }]
        });
        profile = repairTruncatedJSON(retryMessage.content[0].text);
      }
    } else {
      profile = repairTruncatedJSON(responseText);
    }

    if (!profile) {
      return res.status(500).json({ error: 'Failed to parse AI response as JSON', code: 'AI_ERROR' });
    }

    if (!profile.name && !profile.title && !profile.skills?.length) {
      return res.status(422).json({ error: 'Could not extract meaningful profile data from the provided content', code: 'EXTRACTION_FAILED' });
    }

    const warnings = [];
    if (!profile.workHistory?.length) warnings.push('No work history extracted');
    if (!profile.skills?.length) warnings.push('No skills extracted');
    else if (profile.skills.length < 5) warnings.push(`Only ${profile.skills.length} skills extracted (expected 5+)`);
    if (!profile.education?.length) warnings.push('No education extracted');
    if (wasTruncated) warnings.push('Response was truncated — some data may be missing');

    if (warnings.length) console.warn(`[AI] Extraction warnings: ${warnings.join(', ')}`);
    console.log(`[AI] Profile extracted: ${profile.name || 'unnamed'}, ${(profile.skills || []).length} skills, ${(profile.workHistory || []).length} positions`);
    res.json({ profile, warnings: warnings.length ? warnings : undefined });
  } catch (err) {
    console.error(`[AI] Profile extraction failed (${source}):`, err.message);
    res.status(500).json({ error: err.message, code: 'AI_ERROR' });
  }
});

// ── Credential API ───────────────────────────────────────────

app.get('/api/credentials/status', (req, res) => {
  if (!MASTER_PASSWORD) {
    return res.json({ enabled: false, portals: [], verified: {} });
  }
  const portals = credentialCache ? Object.keys(credentialCache) : [];
  res.json({ enabled: true, portals, verified: verifyResults });
});

app.put('/api/credentials', generalLimiter, (req, res) => {
  if (!MASTER_PASSWORD) {
    return res.status(503).json({ error: 'Auto-apply requires MASTER_PASSWORD in .env', code: 'UNAVAILABLE' });
  }
  const { portal, email, password } = req.body;
  if (!portal || !email || !password) {
    return res.status(400).json({ error: 'Missing portal, email, or password', code: 'VALIDATION_ERROR' });
  }
  const validPortals = ['linkedin', 'pracuj.pl', 'justjoin.it', 'rocketjobs', 'nofluffjobs', 'bulldogjob', 'indeed'];
  if (!validPortals.includes(portal)) {
    return res.status(400).json({ error: `Invalid portal. Use: ${validPortals.join(', ')}`, code: 'VALIDATION_ERROR' });
  }
  if (!credentialCache) credentialCache = {};
  credentialCache[portal] = { email, password };
  saveCredentialsToDisk(credentialCache, MASTER_PASSWORD);
  console.log(`[vault] Credentials saved for ${portal}`);
  res.json({ saved: true, portal });
});

app.delete('/api/credentials/:portal', generalLimiter, (req, res) => {
  if (!MASTER_PASSWORD) {
    return res.status(503).json({ error: 'Auto-apply requires MASTER_PASSWORD in .env', code: 'UNAVAILABLE' });
  }
  const { portal } = req.params;
  if (!credentialCache || !credentialCache[portal]) {
    return res.status(404).json({ error: `No credentials found for ${portal}`, code: 'NOT_FOUND' });
  }
  delete credentialCache[portal];
  saveCredentialsToDisk(credentialCache, MASTER_PASSWORD);
  console.log(`[vault] Credentials removed for ${portal}`);
  res.json({ deleted: true, portal });
});

// ── Session Management (Cookie-Based Login) ─────────────────

const LOGIN_URLS = {
  linkedin: 'https://www.linkedin.com/login',
  'pracuj.pl': 'https://login.pracuj.pl/',
  'justjoin.it': 'https://justjoin.it/login',
  rocketjobs: 'https://rocketjobs.pl/login',
  nofluffjobs: 'https://nofluffjobs.com/login',
  indeed: 'https://secure.indeed.com/account/login',
  bulldogjob: null // no login needed
};

const SESSION_EXPIRY_MS = 72 * 60 * 60 * 1000; // 72 hours
const activeSessions = {}; // { portal: { browser, page, sessionId } }

app.post('/api/session/start', generalLimiter, async (req, res) => {
  if (!MASTER_PASSWORD) return res.status(503).json({ error: 'Requires MASTER_PASSWORD', code: 'UNAVAILABLE' });
  const { portal } = req.body;
  if (!portal || !LOGIN_URLS[portal]) {
    return res.status(400).json({ error: `Invalid portal. Use: ${Object.keys(LOGIN_URLS).filter(k => LOGIN_URLS[k]).join(', ')}`, code: 'VALIDATION_ERROR' });
  }

  // Close any existing session for this portal
  if (activeSessions[portal]) {
    try { await activeSessions[portal].browser.close(); } catch {}
    delete activeSessions[portal];
  }

  try {
    // Close any existing headless browser for this portal so the profile isn't locked
    if (portalBrowsers[portal]) {
      try { await portalBrowsers[portal].close(); } catch {}
      delete portalBrowsers[portal];
    }
    const profileDir = join(BROWSER_PROFILES_DIR, portal.replace(/[^a-z0-9.-]/gi, '_'));
    mkdirSync(profileDir, { recursive: true });
    const pup = getPuppeteer();
    const browser = await pup.launch({
      headless: false, // VISIBLE browser for manual login
      userDataDir: profileDir,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu',
             '--window-size=1280,900', '--window-position=100,100']
    });
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 900 });
    await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36');
    await page.goto(LOGIN_URLS[portal], { waitUntil: 'networkidle2', timeout: 20000 });

    const sessionId = crypto.randomBytes(8).toString('hex');
    activeSessions[portal] = { browser, page, sessionId };

    // Auto-close after 5 minutes if not captured
    setTimeout(async () => {
      if (activeSessions[portal]?.sessionId === sessionId) {
        try { await activeSessions[portal].browser.close(); } catch {}
        delete activeSessions[portal];
        console.log(`[session] ${portal} login window auto-closed (timeout)`);
      }
    }, 5 * 60 * 1000);

    console.log(`[session] Opened visible browser for ${portal} login`);
    res.json({ sessionId, portal, loginUrl: LOGIN_URLS[portal] });
  } catch (err) {
    res.status(500).json({ error: `Failed to open browser: ${err.message}` });
  }
});

app.post('/api/session/capture', generalLimiter, async (req, res) => {
  if (!MASTER_PASSWORD) return res.status(503).json({ error: 'Requires MASTER_PASSWORD', code: 'UNAVAILABLE' });
  const { portal } = req.body;
  const session = activeSessions[portal];
  if (!session) {
    return res.status(400).json({ error: `No active login session for ${portal}. Click "Login" first.`, code: 'VALIDATION_ERROR' });
  }

  try {
    const cookies = await session.page.cookies();
    if (!cookies.length) {
      return res.status(400).json({ error: 'No cookies found. Make sure you completed the login.', code: 'VALIDATION_ERROR' });
    }

    // Store cookies in credential vault
    if (!credentialCache) credentialCache = {};
    if (!credentialCache[portal]) credentialCache[portal] = {};
    credentialCache[portal].cookies = cookies;
    credentialCache[portal].cookiesCapturedAt = new Date().toISOString();
    credentialCache[portal].cookiesExpiry = new Date(Date.now() + SESSION_EXPIRY_MS).toISOString();
    saveCredentialsToDisk(credentialCache, MASTER_PASSWORD);

    // Close the browser
    try { await session.browser.close(); } catch {}
    delete activeSessions[portal];

    console.log(`[session] Captured ${cookies.length} cookies for ${portal} (expires ${credentialCache[portal].cookiesExpiry})`);
    res.json({
      success: true,
      portal,
      cookieCount: cookies.length,
      capturedAt: credentialCache[portal].cookiesCapturedAt,
      expiresAt: credentialCache[portal].cookiesExpiry
    });
  } catch (err) {
    res.status(500).json({ error: `Cookie capture failed: ${err.message}` });
  }
});

// ── Verify portal session (headless check) ───────────────────
const PORTAL_HOME_URLS = {
  linkedin: 'https://www.linkedin.com/feed/',
  'pracuj.pl': 'https://www.pracuj.pl/',
  'justjoin.it': 'https://justjoin.it/',
  rocketjobs: 'https://rocketjobs.pl/',
  nofluffjobs: 'https://nofluffjobs.com/',
  indeed: 'https://www.indeed.com/',
  bulldogjob: 'https://bulldogjob.pl/'
};

const verifyResults = {}; // { portal: { ok, checkedAt, error } }

app.post('/api/credentials/:portal/verify', generalLimiter, async (req, res) => {
  const { portal } = req.params;
  if (!PORTAL_HOME_URLS[portal]) {
    return res.status(400).json({ error: 'Unknown portal', code: 'BAD_REQUEST' });
  }
  const homeUrl = PORTAL_HOME_URLS[portal];
  let browser, page;
  try {
    browser = await getBrowserForPortal(portal);
    page = await browser.newPage();
    await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36');

    // Inject stored cookies if available
    const creds = credentialCache?.[portal];
    if (creds?.cookies?.length) {
      const expiry = new Date(creds.cookiesExpiry || 0);
      if (expiry > new Date()) {
        try { await page.setCookie(...creds.cookies); } catch {}
      }
    }

    await page.goto(homeUrl, { waitUntil: 'networkidle2', timeout: 15000 });
    await new Promise(r => setTimeout(r, 1500));

    const url = page.url().toLowerCase();
    const loggedIn = !url.includes('login') && !url.includes('signin') &&
                     !url.includes('authwall') && !url.includes('checkpoint') &&
                     !url.includes('account/login') && url !== homeUrl.toLowerCase().replace(/\/$/, '') + '/';

    // Fallback: check for user-nav elements
    const hasUserElement = await page.evaluate(() => {
      return !!(
        document.querySelector('[data-test="user-avatar"], .user-avatar, .nav-user, .user-menu, ' +
          '.profile-picture, [aria-label="profile"], .account-link, .logged-in, ' +
          '.user-dropdown, [class*="userAvatar"], [class*="user-name"]')
      );
    }).catch(() => false);

    const ok = loggedIn || hasUserElement;
    verifyResults[portal] = { ok, checkedAt: new Date().toISOString(), error: ok ? null : 'Not logged in' };
    console.log(`[verify] ${portal}: ${ok ? 'OK' : 'NOT LOGGED IN'}`);
    res.json({ portal, ok, checkedAt: verifyResults[portal].checkedAt });
  } catch (err) {
    verifyResults[portal] = { ok: false, checkedAt: new Date().toISOString(), error: err.message };
    console.error(`[verify] ${portal} error:`, err.message);
    res.json({ portal, ok: false, error: err.message, checkedAt: verifyResults[portal].checkedAt });
  } finally {
    if (page) try { await page.close(); } catch {}
  }
});

app.get('/api/credentials/verify-status', (req, res) => {
  res.json(verifyResults);
});

app.get('/api/session/status', (req, res) => {
  const status = {};
  const portals = Object.keys(LOGIN_URLS).filter(k => LOGIN_URLS[k]);

  for (const portal of portals) {
    const creds = credentialCache?.[portal];
    if (creds?.cookies?.length && creds.cookiesExpiry) {
      const expiry = new Date(creds.cookiesExpiry);
      const now = new Date();
      status[portal] = {
        hasCookies: true,
        capturedAt: creds.cookiesCapturedAt,
        expiresAt: creds.cookiesExpiry,
        isExpired: expiry <= now,
        expiresIn: Math.max(0, Math.round((expiry - now) / 3600000)) + 'h',
        hasActiveLogin: !!activeSessions[portal]
      };
    } else {
      status[portal] = { hasCookies: false, hasActiveLogin: !!activeSessions[portal] };
    }
  }

  res.json(status);
});

// ── Apply Queue API ─────────────────────────────────────────

app.get('/api/apply-queue', (req, res) => {
  const data = loadQueue();
  const log = getLog(20);
  res.json({ ...data, recentLog: log });
});

app.post('/api/apply-queue', generalLimiter, async (req, res) => {
  if (!MASTER_PASSWORD) {
    return res.status(503).json({ error: 'Auto-apply requires MASTER_PASSWORD in .env', code: 'UNAVAILABLE' });
  }
  const { jobs } = req.body;
  if (!Array.isArray(jobs) || !jobs.length) {
    return res.status(400).json({ error: 'Missing jobs array', code: 'VALIDATION_ERROR' });
  }
  const results = [];
  for (const { jobId, jobData, matchScore } of jobs) {
    if (!jobId || !jobData) continue;
    const result = addToQueue(jobId, jobData, matchScore || 0);
    results.push({ jobId, ...result });
  }
  // Trigger background CV+CL generation for newly queued items
  generateForQueuedItems().catch(err =>
    console.error('[auto-apply] Background generation failed:', err.message)
  );
  res.json({ queued: results.filter(r => r.added).length, results });
});

app.put('/api/apply-queue/:jobId/approve', generalLimiter, (req, res) => {
  const item = approveItem(req.params.jobId);
  if (!item) return res.status(404).json({ error: 'Job not found in queue', code: 'NOT_FOUND' });
  res.json({ approved: true, item });
});

app.put('/api/apply-queue/:jobId/reject', generalLimiter, (req, res) => {
  const removed = rejectItem(req.params.jobId);
  if (!removed) return res.status(404).json({ error: 'Job not found in queue', code: 'NOT_FOUND' });
  res.json({ rejected: true });
});

app.delete('/api/apply-queue/:jobId', generalLimiter, (req, res) => {
  const removed = removeFromQueue(req.params.jobId);
  if (!removed) return res.status(404).json({ error: 'Job not found in queue', code: 'NOT_FOUND' });
  res.json({ removed: true });
});

// ── One-click: generate tailored CV+CL then queue+apply ──────
app.post('/api/apply-one', aiLimiter, async (req, res) => {
  if (!anthropic) {
    return res.status(503).json({ error: 'AI features require ANTHROPIC_API_KEY', code: 'AI_UNAVAILABLE' });
  }
  const { jobId, profile, language = 'en' } = req.body;
  if (!jobId || !profile) {
    return res.status(400).json({ error: 'jobId and profile are required', code: 'BAD_REQUEST' });
  }

  const jobsPath = join(__dirname, 'data', 'jobs.json');
  let jobData = null;
  if (existsSync(jobsPath)) {
    const allJobs = JSON.parse(readFileSync(jobsPath, 'utf-8'));
    jobData = (allJobs.jobs || []).find(j => j.id === jobId);
  }
  if (!jobData) {
    return res.status(404).json({ error: 'Job not found', code: 'NOT_FOUND' });
  }

  addToQueue(jobId, {
    jobTitle: jobData.title,
    jobCompany: jobData.company,
    jobUrl: jobData.url,
    source: jobData.source,
    profile,
  }, jobData.matchScore || 0);
  updateQueueItem(jobId, { state: 'generating' });

  // Fire-and-forget: generate CV+CL, auto-approve, then apply
  (async () => {
    try {
      // 1. Tailored CV via runCVTeam
      const cvResult = await runCVTeam({
        anthropic, profile, job: jobData, language,
        maxIterations: 1, model: MODELS.fast, onProgress: () => {}
      });
      const cvText = cvResult.cvText || '';

      // 2. PDF
      let cvPdfPath = null;
      const pup = getPuppeteer();
      let browser;
      try {
        browser = await pup.launch({
          headless: 'new',
          args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu', '--disable-dev-shm-usage']
        });
        const pdfPage = await browser.newPage();
        await pdfPage.setContent(cvTextToHtml(cvText, profile), { waitUntil: 'networkidle0' });
        const pdfBuffer = await pdfPage.pdf({
          format: 'A4',
          margin: { top: '1.2cm', bottom: '1.2cm', left: '0cm', right: '0cm' },
          printBackground: true
        });
        const filename = `${jobId}.pdf`;
        writeFileSync(join(CVS_DIR, filename), pdfBuffer);
        cvPdfPath = `data/cvs/${filename}`;
      } finally {
        if (browser) try { await browser.close(); } catch {}
      }

      // 3. Cover letter
      let coverLetter = null;
      try {
        const clMsg = await anthropic.messages.create({
          model: MODELS.fast,
          max_tokens: 1500,
          system: `You are a career advisor writing cover letters for the Warsaw tech market. Write a compelling 3-4 paragraph cover letter.\n\n${EXPERIENCE_TRANSFORMATION_PROMPT}`,
          messages: [{ role: 'user', content: `Write a cover letter:\n\n<candidate>\n${buildProfileContext(profile)}\n</candidate>\n\n<job>\n${buildJobContext(jobData)}\n</job>` }]
        });
        coverLetter = clMsg.content[0].text;
      } catch (err) {
        console.error(`[apply-one] CL generation failed for ${jobId}:`, err.message);
      }

      // 4. Mark ready, auto-approve, trigger processing
      updateQueueItem(jobId, { state: 'ready', cvText, cvPdfPath, coverLetter });
      approveItem(jobId);
      processApprovedJobs(getCredentials, getBrowserForPortal, { dryRun: false })
        .catch(err => console.error('[apply-one] Process failed:', err.message));

    } catch (err) {
      console.error(`[apply-one] Failed for ${jobId}:`, err.message);
      updateQueueItem(jobId, { state: 'failed', error: err.message });
    }
  })();

  res.json({ status: 'generating', jobId });
});

app.get('/api/apply-queue/settings', (req, res) => {
  const data = loadQueue();
  res.json(data.settings || { minScore: 80, dailyCap: 10, autoQueue: true });
});

app.put('/api/apply-queue/settings', generalLimiter, (req, res) => {
  const data = loadQueue();
  const { minScore, dailyCap, autoQueue } = req.body;
  if (minScore !== undefined) data.settings.minScore = Math.max(0, Math.min(100, Number(minScore)));
  if (dailyCap !== undefined) data.settings.dailyCap = Math.max(1, Math.min(100, Number(dailyCap)));
  if (autoQueue !== undefined) data.settings.autoQueue = Boolean(autoQueue);
  saveQueue(data);
  res.json(data.settings);
});

app.post('/api/apply-queue/link-cvs', generalLimiter, (req, res) => {
  const data = loadQueue();
  const cvsDir = join(__dirname, 'data', 'cvs');
  let linked = 0;
  const items = [];
  for (const item of data.queue) {
    const pdfPath = join(cvsDir, `${item.jobId}.pdf`);
    if (existsSync(pdfPath)) {
      updateQueueItem(item.jobId, { cvPdfPath: `data/cvs/${item.jobId}.pdf` });
      linked++;
      items.push(item.jobId);
    }
  }
  res.json({ linked, items });
});

app.post('/api/apply-queue/process', generalLimiter, async (req, res) => {
  if (!MASTER_PASSWORD) {
    return res.status(503).json({ error: 'Auto-apply requires MASTER_PASSWORD in .env', code: 'UNAVAILABLE' });
  }
  if (isProcessing()) {
    return res.status(409).json({ error: 'Apply queue is already being processed', code: 'PROCESSING_IN_PROGRESS' });
  }
  const dryRun = req.body?.dryRun === true;
  const testMode = req.body?.testMode === true;
  // Don't await — let it run in background
  processApprovedJobs(getCredentials, getBrowserForPortal, { dryRun, testMode }).catch(err =>
    console.error('[auto-apply] Process failed:', err.message)
  );
  res.json({ status: 'started', dryRun, testMode });
});

app.get('/api/apply-log', (req, res) => {
  const limit = Math.min(100, Number(req.query.limit) || 50);
  res.json(getLog(limit));
});

// ── SSE: Real-time apply events ─────────────────────────────

app.get('/api/apply-events', (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive'
  });
  res.write('data: {"type":"connected"}\n\n');
  addSSEClient(res);
});

// ── PDF CV Generation ───────────────────────────────────────

// ── CV Template System ───────────────────────────────────────

function parseCVText(cvText, profileName) {
  const lines = cvText.split('\n');
  const sections = [];
  let current = { title: '', items: [] };
  const nameNorm = (profileName || '').toLowerCase().trim();

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    // Skip separator lines (----, ====, ____)
    if (/^[-=_·.]{4,}$/.test(trimmed)) continue;
    // Skip lines that are just the candidate's name (template already renders it)
    if (nameNorm && trimmed.toLowerCase() === nameNorm) continue;
    // Skip bracket-only placeholder lines like [Formal education details if applicable]
    if (/^\[.*\]$/.test(trimmed)) continue;
    // Skip contact-like lines that repeat profile info (email, phone patterns)
    if (/^\[?(email|phone|linkedin|github)/i.test(trimmed)) continue;
    // ALL CAPS = section header
    if (trimmed === trimmed.toUpperCase() && trimmed.length > 2 && /^[A-ZŻŹĆĄŚĘŁÓŃ\s&/]+$/.test(trimmed)) {
      if (current.title || current.items.length) sections.push(current);
      current = { title: trimmed, items: [] };
    }
    // Bullet point
    else if (/^[-–•]\s/.test(trimmed)) {
      current.items.push({ type: 'bullet', text: trimmed.replace(/^[-–•]\s*/, '') });
    }
    // Regular text
    else {
      current.items.push({ type: 'text', text: trimmed });
    }
  }
  if (current.title || current.items.length) sections.push(current);
  return sections;
}

function esc_html(s) { return (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

function renderSectionItems(items) {
  let html = '';
  let inList = false;
  for (const item of items) {
    if (item.type === 'bullet') {
      if (!inList) { html += '<ul>'; inList = true; }
      html += `<li>${esc_html(item.text)}</li>`;
    } else {
      if (inList) { html += '</ul>'; inList = false; }
      html += `<p>${esc_html(item.text)}</p>`;
    }
  }
  if (inList) html += '</ul>';
  return html;
}

function parseExperienceEntries(items) {
  const entries = [];
  let current = null;
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item.type === 'text') {
      const isDate = /\d{4}/.test(item.text) && item.text.length < 40;
      if (current && isDate && !current.dates) {
        current.dates = item.text;
      } else if (!isDate) {
        if (current) entries.push(current);
        const dashIdx = item.text.indexOf(' — ');
        const emIdx = item.text.indexOf(' – ');
        const sepIdx = dashIdx !== -1 ? dashIdx : emIdx;
        if (sepIdx !== -1) {
          const parts = item.text.split(item.text[sepIdx + 1] === '—' || item.text[sepIdx + 1] === '\u2014' ? ' — ' : ' \u2013 ');
          const role = parts[0].trim();
          const companyPart = parts.slice(1).join(' — ').trim();
          const commaIdx = companyPart.lastIndexOf(', ');
          const company = commaIdx !== -1 && companyPart.split(', ').length > 1 ? companyPart.substring(0, commaIdx) : companyPart;
          current = { title: role, company, dates: '', bullets: [] };
        } else {
          current = { title: item.text, company: '', dates: '', bullets: [] };
        }
      }
    } else if (item.type === 'bullet' && current) {
      current.bullets.push(item.text);
    }
  }
  if (current) entries.push(current);
  return entries;
}

function parseProjectEntries(items) {
  const entries = [];
  let current = null;
  for (const item of items) {
    if (item.type === 'text') {
      if (current) entries.push(current);
      const bracketMatch = item.text.match(/^(.+?)\s*\[(.+?)\]\s*$/);
      if (bracketMatch) {
        current = { name: bracketMatch[1].trim(), techStack: bracketMatch[2].trim(), bullets: [] };
      } else {
        current = { name: item.text, techStack: '', bullets: [] };
      }
    } else if (item.type === 'bullet' && current) {
      current.bullets.push(item.text);
    }
  }
  if (current) entries.push(current);
  return entries;
}

function categorizeSkills(skills) {
  if (!skills || !skills.length) return [];
  const aiKeywords = ['claude', 'gpt', 'openai', 'anthropic', 'langchain', 'autogpt', 'n8n', 'make', 'huggingface', 'llm', 'rag', 'prompt', 'ai', 'ml', 'tensorflow', 'pytorch', 'crewai', 'copilot'];
  const webKeywords = ['react', 'vue', 'angular', 'html', 'css', 'javascript', 'typescript', 'node', 'express', 'next', 'svelte', 'tailwind', 'bootstrap'];
  const dataKeywords = ['python', 'sql', 'pandas', 'numpy', 'excel', 'tableau', 'power bi', 'r ', 'spark', 'kafka', 'dbt', 'airflow'];
  const devopsKeywords = ['docker', 'kubernetes', 'aws', 'azure', 'gcp', 'ci/cd', 'git', 'linux', 'nginx', 'terraform', 'ansible'];
  const aiGroup = [], webGroup = [], dataGroup = [], devopsGroup = [], otherGroup = [];
  for (const sk of skills) {
    const name = (typeof sk === 'string' ? sk : sk.name).toLowerCase();
    if (aiKeywords.some(k => name.includes(k))) aiGroup.push(sk);
    else if (dataKeywords.some(k => name.includes(k))) dataGroup.push(sk);
    else if (webKeywords.some(k => name.includes(k))) webGroup.push(sk);
    else if (devopsKeywords.some(k => name.includes(k))) devopsGroup.push(sk);
    else otherGroup.push(sk);
  }
  const result = [];
  if (aiGroup.length) result.push({ category: 'AI & Automation', skills: aiGroup });
  if (webGroup.length) result.push({ category: 'Web & Frontend', skills: webGroup });
  if (dataGroup.length) result.push({ category: 'Data & Programming', skills: dataGroup });
  if (devopsGroup.length) result.push({ category: 'DevOps & Cloud', skills: devopsGroup });
  if (otherGroup.length) result.push({ category: 'Other', skills: otherGroup });
  return result;
}

function renderLangDots(level) {
  const lvlMap = { native: 5, fluent: 5, intermediate: 3, conversational: 3, basic: 2, elementary: 1 };
  const filled = lvlMap[(level || '').toLowerCase()] || 2;
  return Array.from({ length: 5 }, (_, i) =>
    `<span style="display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:2px;background:${i < filled ? '#8B7355' : '#d1d5db'};"></span>`
  ).join('');
}

function cvTextToHtml(cvText, profile, _template) {
  const sections = parseCVText(cvText, profile?.name);
  return renderCV(sections, profile);
}

// ── CV Template (single, warm brown / Polish style) ────────────

function renderCV(sections, profile) {
  const BROWN = '#8B7355';
  const SIDEBAR_BG = '#f5ede0';

  const name = esc_html(profile?.name || 'Candidate');
  const titleText = esc_html(profile?.title || '');
  const photo = profile?.photo || null;
  const initials = (profile?.name || 'CV').split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase();
  const languages = profile?.languages || [];

  const sidebarKeywords = ['about', 'o mnie', 'podsumow', 'summary', 'profile',
    'education', 'wykształcen', 'language', 'język', 'additional skill', 'dodatkow', 'umiej'];
  const certKeywords = ['certif', 'certyfikat', 'course', 'kurs', 'szkoleni'];
  const expKeywords = ['experience', 'doświadcz'];
  const projKeywords = ['project', 'projekt'];

  const sidebarSections = [];
  const certSections = [];
  const expSections = [];
  const projSections = [];
  const mainOtherSections = [];

  for (const s of sections) {
    const tl = (s.title || '').toLowerCase();
    if (s.title && sidebarKeywords.some(k => tl.includes(k))) {
      sidebarSections.push(s);
    } else if (s.title && certKeywords.some(k => tl.includes(k))) {
      certSections.push(s);
    } else if (s.title && expKeywords.some(k => tl.includes(k))) {
      expSections.push(s);
    } else if (s.title && projKeywords.some(k => tl.includes(k))) {
      projSections.push(s);
    } else {
      mainOtherSections.push(s);
    }
  }

  const expSection = expSections[0] || null;
  const projSection = projSections[0] || null;
  const summarySection = sidebarSections.find(s => /about|o mnie|podsumow|summary|profile/i.test(s.title || ''));
  const eduSections = sidebarSections.filter(s => /education|wykształcen/i.test(s.title || ''));
  const langSections = sidebarSections.filter(s => /language|język/i.test(s.title || ''));
  const addSkillSections = sidebarSections.filter(s => /additional|dodatkow|umiej/i.test(s.title || ''));

  const expEntries = expSection ? parseExperienceEntries(expSection.items) : [];
  const projEntries = projSection ? parseProjectEntries(projSection.items) : (profile?.projects || []).map(p => ({
    name: typeof p === 'string' ? p : (p.name || p.title || ''),
    techStack: typeof p === 'object' ? (p.tech || p.stack || '') : '',
    bullets: typeof p === 'object' && p.description ? [p.description] : [],
  }));

  const pill = (text) => '<div class="sec-pill">' + esc_html(text) + '</div>';

  const expHtml = expEntries.map(e =>
    '<div class="exp-entry">' +
    '<div class="exp-company">' + esc_html(e.company) + '</div>' +
    '<div class="exp-role">' + esc_html(e.title) + '</div>' +
    '<div class="exp-dates">' + esc_html(e.dates) + '</div>' +
    (e.bullets.length ? '<ul>' + e.bullets.map(b => '<li>' + esc_html(b) + '</li>').join('') + '</ul>' : '') +
    '</div>'
  ).join('');

  // Prominent project cards — up to 6 in a 3-column grid
  const projHtml = projEntries.length
    ? pill(projSection ? projSection.title : 'Selected Projects') +
      '<div class="proj-grid">' +
      projEntries.slice(0, 6).map(p =>
        '<div class="proj-card">' +
        '<div class="proj-name">' + esc_html(p.name) + '</div>' +
        (p.techStack ? '<div class="proj-tech">' + esc_html(p.techStack) + '</div>' : '') +
        (p.bullets.length ? '<div class="proj-desc">' + esc_html(p.bullets[0]) + '</div>' : '') +
        '</div>'
      ).join('') +
      '</div>'
    : '';

  const certHtml = certSections.map(s => {
    const items = s.items.map(i => '<div class="cert-item">' + esc_html(i.text) + '</div>').join('');
    return pill(s.title) + '<div class="cert-grid">' + items + '</div>';
  }).join('');

  const mainOtherHtml = mainOtherSections.map(s => {
    if (!s.title) return renderSectionItems(s.items);
    return pill(s.title) + renderSectionItems(s.items);
  }).join('');

  const summaryHtml = summarySection
    ? pill(summarySection.title) + '<p class="sb-summary">' +
      summarySection.items.filter(i => i.type === 'text').map(i => esc_html(i.text)).join(' ') + '</p>'
    : '';

  const contactHtml = pill('Kontakt') +
    '<div class="sb-contact">' +
    (profile && profile.phone ? '<div>&#9742; ' + esc_html(profile.phone) + '</div>' : '') +
    (profile && profile.email ? '<div>&#9993; ' + esc_html(profile.email) + '</div>' : '') +
    '<div>&#128205; ' + esc_html((profile && profile.location) || 'Warsaw, Poland') + '</div>' +
    '</div>';

  const eduHtml = eduSections.map(s =>
    pill(s.title) + s.items.map(i =>
      i.type === 'bullet'
        ? '<p class="sb-bullet">&#8226; ' + esc_html(i.text) + '</p>'
        : '<p class="sb-text">' + esc_html(i.text) + '</p>'
    ).join('')
  ).join('');

  const langHtml = languages.length
    ? pill('Języki') + '<ul class="sb-list">' + languages.map(l =>
        '<li>' + esc_html(l.language) + (l.level ? ' – ' + esc_html(l.level) : '') + '</li>'
      ).join('') + '</ul>'
    : langSections.map(s =>
        pill(s.title) + s.items.map(i => '<p class="sb-text">' + esc_html(i.text) + '</p>').join('')
      ).join('');

  const addSkillHtml = addSkillSections.map(s =>
    pill(s.title) + s.items.map(i =>
      i.type === 'bullet'
        ? '<p class="sb-bullet">&#8226; ' + esc_html(i.text) + '</p>'
        : '<p class="sb-text">' + esc_html(i.text) + '</p>'
    ).join('')
  ).join('');

  const photoEl = photo
    ? '<img class="sb-photo" src="' + photo + '" alt="">'
    : '<div class="sb-photo-ph"><span class="sb-initials">' + esc_html(initials) + '</span></div>';

  return `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { height: 100%; }
  body { font-family: 'Segoe UI', 'Helvetica Neue', Arial, sans-serif; font-size: 9.5pt;
         line-height: 1.45; color: #2a1f0e; display: flex; flex-direction: column; height: 100%; }
  .layout { display: flex; flex: 1; }
  .sidebar { width: 35%; background: ${SIDEBAR_BG}; padding: 18px 14px 14px; display: flex; flex-direction: column; }
  .sb-photo-wrap { display: flex; justify-content: center; margin-bottom: 14px; }
  .sb-photo { width: 120px; height: 120px; border-radius: 50%; object-fit: cover; border: 3px solid ${BROWN}; }
  .sb-photo-ph { width: 120px; height: 120px; border-radius: 50%; background: ${BROWN};
                 display: flex; align-items: center; justify-content: center; }
  .sb-initials { color: #fff; font-size: 28pt; font-weight: 700; letter-spacing: 1px; }
  .sb-summary { font-size: 8.5pt; color: #3a2a10; line-height: 1.55; margin: 4px 0 8px; }
  .sb-contact { font-size: 8pt; color: #3a2a10; line-height: 2; margin: 4px 0 8px; }
  .sb-text { font-size: 8pt; color: #3a2a10; margin: 1px 0; }
  .sb-bullet { font-size: 8pt; color: #3a2a10; margin: 1px 0; }
  .sb-list { list-style: none; padding: 0; margin: 4px 0 8px; }
  .sb-list li { font-size: 8pt; color: #3a2a10; padding: 1px 0; }
  .sb-list li::before { content: '\u2022 '; color: ${BROWN}; }
  .main { flex: 1; background: #fff; padding: 18px 18px 14px; min-width: 0; }
  .main-name { font-size: 22pt; font-weight: 900; color: ${BROWN}; text-transform: uppercase;
               letter-spacing: 1px; line-height: 1.05; margin-bottom: 2px; }
  .main-title { font-size: 9.5pt; color: #6b5030; letter-spacing: 0.8px; margin-bottom: 12px; }
  .exp-entry { margin-bottom: 8px; padding-bottom: 8px; border-bottom: 1px solid #e8ddd0; page-break-inside: avoid; }
  .exp-entry:last-child { border-bottom: none; }
  .exp-company { font-size: 9.5pt; font-weight: 700; color: #2a1f0e; }
  .exp-role { font-size: 9pt; color: #6b5030; font-style: italic; margin-top: 1px; }
  .exp-dates { font-size: 8pt; color: #999; margin-top: 1px; margin-bottom: 3px; }
  ul { margin: 2px 0; padding-left: 14px; }
  li { margin: 1px 0; font-size: 8.5pt; }
  li::marker { color: ${BROWN}; }
  p { margin: 1px 0; font-size: 9pt; }
  .proj-grid { display: flex; flex-wrap: wrap; gap: 6px; margin: 5px 0 10px; }
  .proj-card { flex: 1 1 calc(33.3% - 4px); min-width: 110px; background: ${SIDEBAR_BG};
               border: 1px solid #d4c0a0; border-left: 3px solid ${BROWN};
               border-radius: 3px; padding: 7px 9px; }
  .proj-name { font-size: 8.5pt; font-weight: 700; color: #2a1f0e; margin-bottom: 2px; }
  .proj-tech { font-size: 7pt; color: ${BROWN}; font-style: italic; margin-bottom: 2px; }
  .proj-desc { font-size: 7.5pt; color: #555; line-height: 1.4; }
  .cert-grid { display: flex; flex-wrap: wrap; gap: 3px 10px; margin: 4px 0 8px; }
  .cert-item { font-size: 8pt; color: #3a2a10; flex: 1 1 calc(50% - 5px); min-width: 120px; }
  .cert-item::before { content: '\u2022 '; color: ${BROWN}; }
  .sec-pill { display: inline-block; background: ${BROWN}; color: #fff; font-size: 7.5pt;
              font-weight: 700; letter-spacing: 0.8px; text-transform: uppercase;
              padding: 3px 14px; border-radius: 20px; margin: 8px 0 5px; }
</style></head><body>
  <div class="layout">
    <div class="sidebar">
      <div class="sb-photo-wrap">${photoEl}</div>
      ${summaryHtml}
      ${contactHtml}
      ${eduHtml}
      ${langHtml}
      ${addSkillHtml}
    </div>
    <div class="main">
      <div class="main-name">${name}</div>
      ${titleText ? '<div class="main-title">' + titleText + '</div>' : ''}
      ${expEntries.length ? pill(expSection.title || 'Experience') + expHtml : ''}
      ${projHtml}
      ${certHtml}
      ${mainOtherHtml}
    </div>
  </div>
</body></html>`;
}


app.post('/api/generate-cv-pdf', aiLimiter, async (req, res) => {
  if (!anthropic) {
    return res.status(503).json({ error: 'AI features require ANTHROPIC_API_KEY', code: 'AI_UNAVAILABLE' });
  }
  const { profile, job, format, language, jobId, template } = req.body;
  if (!profile || !job) {
    return res.status(400).json({ error: 'Missing profile or job', code: 'VALIDATION_ERROR' });
  }

  try {
    const profileContext = buildProfileContext(profile);
    const jobContext = buildJobContext(job);

    console.log(`[AI] Generating CV (${language === 'pl' ? 'PL' : 'EN'}) for ${job.title} at ${job.company}...`);

    const message = await anthropic.messages.create({
      model: MODELS.smart,
      max_tokens: 4000,
      system: buildCVSystemPrompt(language),
      messages: [{
        role: 'user',
        content: `<candidate>\n${profileContext}\n</candidate>\n\n<job>\n${jobContext}\n</job>`
      }]
    });

    const raw = message.content[0].text;
    const { cvText, tailoringNotes, filenameSuggestion } = parseCVOutput(raw);

    const pdf = await generatePDF(cvText, profile, template, jobId);
    res.json({ cvText, tailoringNotes, filenameSuggestion, pdfPath: pdf.pdfPath, pdfBase64: pdf.pdfBase64 });
  } catch (err) {
    console.error('[AI] CV PDF generation failed:', err.message);
    res.status(500).json({ error: 'CV generation failed: ' + err.message });
  }
});

// ── AI: CV auto-refine pipeline ──────────────────────────────
app.post('/api/generate-cv-refined', aiLimiter, async (req, res) => {
  if (!anthropic) {
    return res.status(503).json({ error: 'AI features require ANTHROPIC_API_KEY', code: 'AI_UNAVAILABLE' });
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  const send = (data) => res.write(`data: ${JSON.stringify(data)}\n\n`);

  const { profile, job, format, language, jobId, template, iterations = 2 } = req.body;

  if (!profile || !job) {
    send({ type: 'error', error: 'Missing profile or job data', code: 'VALIDATION_ERROR' });
    return res.end();
  }

  const maxIter = Math.min(Math.max(1, iterations), 5);
  const jobContext = buildJobContext(job);
  const profileContext = buildProfileContext(profile);

  let cvText, tailoringNotes, filenameSuggestion;
  const ratings = [];

  try {
    const result = await runCVTeam({
      anthropic,
      profile,
      job,
      language,
      maxIterations: maxIter,
      model: MODELS.smart,
      onProgress: send
    });

    cvText = result.cvText;
    tailoringNotes = result.tailoringNotes;
    filenameSuggestion = result.filenameSuggestion;
    ratings.push(...result.ratings);

    send({ type: 'progress', phase: 'pdf' });
    const pdf = await generatePDF(cvText, profile, template, jobId);

    send({
      type: 'complete',
      cvText,
      tailoringNotes,
      filenameSuggestion,
      pdfPath: pdf.pdfPath,
      pdfBase64: pdf.pdfBase64,
      ratings,
      finalScore: ratings[ratings.length - 1].overall
    });
  } catch (err) {
    console.error('[AI] CV refine failed:', err.message);
    send({ type: 'error', error: err.message });
  }
  res.end();
});

// ── AI: Answer custom application question ──────────────────

const questionAnswerCache = {};

app.post('/api/answer-question', aiLimiter, async (req, res) => {
  if (!anthropic) {
    return res.status(503).json({ error: 'AI features require ANTHROPIC_API_KEY', code: 'AI_UNAVAILABLE' });
  }
  const { question, questionType, profile, job, options } = req.body;
  if (!question || !profile) {
    return res.status(400).json({ error: 'Missing question or profile', code: 'VALIDATION_ERROR' });
  }

  // Check cache
  const cacheKey = crypto.createHash('md5').update(question + JSON.stringify(profile.skills || [])).digest('hex');
  if (questionAnswerCache[cacheKey]) {
    return res.json({ answer: questionAnswerCache[cacheKey], cached: true });
  }

  try {
    const profileContext = buildProfileContext(profile);
    const jobContext = job ? buildJobContext(job) : '';

    const message = await anthropic.messages.create({
      model: MODELS.fast,
      max_tokens: 500,
      system: `You are answering a job application form question. Based on the candidate's profile and the job description, provide the best honest answer.

Rules:
- Be truthful — never fabricate experience
- For years of experience questions, calculate from work history dates
- For salary questions, use reasonable market rates for the role level
- For work authorization, answer based on known information
- For select/radio questions, return EXACTLY one of the provided options
- For number inputs, return just the number
- Keep text answers concise (1-2 sentences for short fields)
- If you genuinely cannot answer, return exactly "SKIP"`,
      messages: [{
        role: 'user',
        content: `Profile:\n${profileContext}\n\n${jobContext ? `Job:\n${jobContext}\n\n` : ''}Question: "${question}"\nAnswer type: ${questionType || 'text'}${options?.length ? `\nOptions: ${JSON.stringify(options)}` : ''}\n\nProvide only the answer, no explanation.`
      }]
    });

    const answer = message.content[0].text.trim();
    questionAnswerCache[cacheKey] = answer;
    res.json({ answer, cached: false });
  } catch (err) {
    console.error('[AI] Question answering failed:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ── AI: Cluster skills semantically ─────────────────────────

const CLUSTER_CACHE_PATH = join(__dirname, 'data', 'skill-clusters.json');

function loadClusterCache() {
  try { return JSON.parse(readFileSync(CLUSTER_CACHE_PATH, 'utf-8')); }
  catch { return { clusters: {}, generatedAt: null, skillHash: null }; }
}

function saveClusterCache(data) {
  writeFileSync(CLUSTER_CACHE_PATH, JSON.stringify(data, null, 2));
}

app.post('/api/cluster-skills', aiLimiter, async (req, res) => {
  const { skills } = req.body;
  if (!skills?.length) return res.status(400).json({ error: 'Missing skills array', code: 'VALIDATION_ERROR' });

  // Check cache — reuse if the skill list hasn't changed much
  const skillHash = crypto.createHash('md5').update(skills.sort().join('|')).digest('hex');
  const cached = loadClusterCache();
  if (cached.skillHash === skillHash && cached.clusters) {
    return res.json({ clusters: cached.clusters, cached: true });
  }

  // Without API key, return empty (frontend will use hardcoded fallback)
  if (!anthropic) {
    return res.json({ clusters: {}, cached: false, noApi: true });
  }

  try {
    const message = await anthropic.messages.create({
      model: MODELS.fast,
      max_tokens: 4000,
      system: `You are a tech skills taxonomy expert. Given a list of skills from job postings, group them into semantic clusters where each cluster represents the SAME concept or tightly related variants.

Rules:
- Group exact synonyms, abbreviations, and minor spelling variations (e.g., "JavaScript" and "JS" and "ECMAScript")
- Group a technology and its very close variants (e.g., "React", "React.js", "ReactJS")
- Group concepts that are essentially the same domain when used in job postings (e.g., "AI", "Artificial Intelligence", "Machine Learning", "ML" — these all signal the same core competency from a job-seeker perspective)
- Do NOT group distinct technologies that merely relate (e.g., "Python" and "Django" are different skills even though Django uses Python)
- Do NOT group broad categories with specific tools (e.g., "Cloud" and "AWS" are different)
- Each skill should appear in at most ONE cluster
- Skills that have no synonyms or close variants should be omitted from the output (they are their own cluster)
- Use the most commonly recognized name as the cluster key

Return ONLY valid JSON: an object where each key is the canonical skill name and each value is an array of all variants (including the canonical name itself).

Example:
{"JavaScript": ["javascript", "js", "ecmascript"], "Machine Learning": ["machine learning", "ml", "ai", "artificial intelligence", "deep learning", "dl"]}`,
      messages: [{
        role: 'user',
        content: `Cluster these ${skills.length} skills:\n\n${skills.map(s => typeof s === 'string' ? s : s.name).join(', ')}`
      }]
    });

    const responseText = message.content[0].text;
    let clusters;
    try {
      const jsonMatch = responseText.match(/```(?:json)?\s*([\s\S]*?)```/) || [null, responseText];
      clusters = JSON.parse(jsonMatch[1].trim());
    } catch {
      console.error('[AI] Failed to parse skill clusters JSON');
      return res.json({ clusters: {}, cached: false, parseError: true });
    }

    // Normalize: all values lowercase
    const normalized = {};
    for (const [canonical, variants] of Object.entries(clusters)) {
      normalized[canonical.toLowerCase()] = variants.map(v => v.toLowerCase());
    }

    // Cache
    saveClusterCache({ clusters: normalized, generatedAt: new Date().toISOString(), skillHash });
    console.log(`[AI] Clustered ${skills.length} skills into ${Object.keys(normalized).length} groups`);
    res.json({ clusters: normalized, cached: false });
  } catch (err) {
    console.error('[AI] Skill clustering failed:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ── AI: Analyze external form and map profile to fields ─────

app.post('/api/analyze-form', aiLimiter, async (req, res) => {
  if (!anthropic) return res.status(503).json({ error: 'Requires ANTHROPIC_API_KEY', code: 'AI_UNAVAILABLE' });

  const { fields, profile, job } = req.body;
  if (!fields?.length || !profile) return res.status(400).json({ error: 'Missing fields or profile' });

  try {
    const formSkills = Array.isArray(profile.skills) ? profile.skills : [];
    const formLanguages = Array.isArray(profile.languages) ? profile.languages : [];

    const profileSummary = [
      profile.name ? `Name: ${profile.name}` : '',
      profile.email ? `Email: ${profile.email}` : '',
      profile.phone ? `Phone: ${profile.phone}` : '',
      profile.location ? `Location: ${profile.location}` : 'Location: Warsaw, Poland',
      profile.title ? `Title: ${profile.title}` : '',
      formSkills.length ? `Skills: ${formSkills.map(s => typeof s === 'string' ? s : `${s.name} (${s.level})`).join(', ')}` : '',
      profile.experience ? `Experience level: ${profile.experience}` : '',
      profile.minSalary ? `Minimum salary: ${profile.minSalary} PLN` : '',
      formLanguages.length ? `Languages: ${formLanguages.map(l => `${l.language} (${l.level})`).join(', ')}` : ''
    ].filter(Boolean).join('\n');

    const jobSummary = job ? `Job: ${job.title || ''} at ${job.company || ''}` : '';

    const fieldList = fields.map(f =>
      `[${f.index}] selector="${f.selector}" label="${f.label}" type=${f.type}${f.required ? ' REQUIRED' : ''}${f.options ? ` options=[${f.options.join(', ')}]` : ''}${f.value ? ` current="${f.value}"` : ''}`
    ).join('\n');

    const message = await anthropic.messages.create({
      model: MODELS.fast,
      max_tokens: 1500,
      system: `You are filling a job application form for a candidate. Given their profile and the form fields, return a JSON array mapping each field to the correct value.

Rules:
- Map name fields to the candidate's name (split first/last if needed)
- Map email to the candidate's email
- Map phone to the candidate's phone
- Map location/city fields to the candidate's location
- For "How did you hear about us?" type questions, use "Job board"
- For salary fields, use the candidate's minimum salary
- For select/dropdown fields, pick the EXACT text of the best matching option
- For yes/no questions about work authorization in Poland, answer "Yes"
- Skip fields that already have values (current != empty)
- Skip file upload fields
- If a field cannot be determined, omit it
- Return ONLY valid JSON array: [{"selector": "...", "value": "..."}, ...]`,
      messages: [{
        role: 'user',
        content: `Candidate profile:\n${profileSummary}\n\n${jobSummary}\n\nForm fields:\n${fieldList}\n\nReturn the mappings as JSON array.`
      }]
    });

    const responseText = message.content[0].text;
    let mappings;
    try {
      const jsonMatch = responseText.match(/```(?:json)?\s*([\s\S]*?)```/) || [null, responseText];
      mappings = JSON.parse(jsonMatch[1].trim());
    } catch {
      console.error('[AI] Failed to parse form analysis JSON');
      return res.json({ mappings: [], parseError: true });
    }

    console.log(`[AI] Analyzed form: ${fields.length} fields → ${mappings.length} mappings`);
    res.json({ mappings });
  } catch (err) {
    console.error('[AI] Form analysis failed:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ── Levenshtein distance (for option matching) ───────────────
function levenshtein(a, b) {
  const m = a.length, n = b.length;
  const dp = Array.from({ length: m + 1 }, (_, i) => Array.from({ length: n + 1 }, (_, j) => i === 0 ? j : j === 0 ? i : 0));
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] = a[i - 1] === b[j - 1]
        ? dp[i - 1][j - 1]
        : 1 + Math.min(dp[i - 1][j - 1], dp[i - 1][j], dp[i][j - 1]);
    }
  }
  return dp[m][n];
}

function bestOptionMatch(llmAnswer, options) {
  const normalized = llmAnswer.toLowerCase().trim();
  let best = options[0];
  let bestDist = Infinity;
  for (const opt of options) {
    const dist = levenshtein(normalized, opt.toLowerCase().trim());
    if (dist < bestDist) { bestDist = dist; best = opt; }
  }
  return best;
}

function buildSectionContext(profile, profileSection) {
  const skills = Array.isArray(profile.skills) ? profile.skills : [];
  const workHistory = Array.isArray(profile.workHistory) ? profile.workHistory : [];
  const education = Array.isArray(profile.education) ? profile.education : [];
  const projects = Array.isArray(profile.projects) ? profile.projects : [];
  const certifications = Array.isArray(profile.certifications) ? profile.certifications : [];
  const languages = Array.isArray(profile.languages) ? profile.languages : [];

  switch (profileSection) {
    case 'personal_info':
      return [
        profile.name ? `Name: ${profile.name}` : '',
        profile.email ? `Email: ${profile.email}` : '',
        profile.phone ? `Phone: ${profile.phone}` : '',
        profile.location ? `Location: ${profile.location}` : ''
      ].filter(Boolean).join('\n');
    case 'experience':
      return [
        profile.title ? `Current/target role: ${profile.title}` : '',
        profile.experience ? `Experience level: ${profile.experience}` : '',
        workHistory.length ? `Work history:\n${workHistory.map(w => `- ${w.title} at ${w.company} (${w.from}–${w.to})\n  ${w.description}`).join('\n')}` : ''
      ].filter(Boolean).join('\n');
    case 'skills':
      return skills.length ? `Skills: ${skills.map(s => typeof s === 'string' ? s : `${s.name} (${s.level})`).join(', ')}` : '';
    case 'education':
      return education.length ? `Education:\n${education.map(e => `- ${e.degree} at ${e.institution} (${e.from}–${e.to})`).join('\n')}` : '';
    case 'salary':
      return profile.minSalary ? `Minimum salary expectation: ${profile.minSalary} PLN/month` : '';
    case 'legal':
      return [
        profile.location ? `Location: ${profile.location}` : '',
        'Work authorization: authorized to work in Poland'
      ].filter(Boolean).join('\n');
    case 'availability':
      return profile.availability ? `Availability: ${profile.availability}` : 'Availability: immediate';
    case 'languages':
      return languages.length ? `Languages: ${languages.map(l => `${l.language} (${l.level})`).join(', ')}` : '';
    case 'projects':
      return projects.length ? `Projects:\n${projects.map(p => `- ${p.name} [${p.techStack}]: ${p.description}`).join('\n')}` : '';
    case 'certifications':
      return certifications.length ? `Certifications:\n${certifications.map(c => `- ${c.name} — ${c.issuer} (${c.date})`).join('\n')}` : '';
    default:
      return buildProfileContext(profile);
  }
}

app.post('/api/answer-form-question', aiLimiter, async (req, res) => {
  if (!anthropic) return res.status(503).json({ error: 'Requires ANTHROPIC_API_KEY', code: 'AI_UNAVAILABLE' });

  const {
    question, questionType = 'text', options, profileSection,
    profile, jobDescription, error: fieldError, previousAnswer
  } = req.body;

  if (!question || typeof question !== 'string') {
    return res.status(400).json({ error: 'Missing question', code: 'MISSING_QUESTION' });
  }
  if (!profile || typeof profile !== 'object') {
    return res.status(400).json({ error: 'Missing profile', code: 'MISSING_PROFILE' });
  }

  // Check cache (only for non-fix requests)
  if (!fieldError) {
    const hash = hashQuestion(question, questionType, options);
    const cached = lookupAnswerCache(hash);
    if (cached) {
      return res.json({ answer: cached.answer, confidence: cached.confidence, cached: true });
    }
  }

  const profileContext = buildSectionContext(profile, profileSection);

  let typeInstruction = '';
  if (questionType === 'numeric') {
    typeInstruction = 'Return ONLY a number (no units, no text).';
  } else if (questionType === 'select' || questionType === 'radio') {
    const optList = Array.isArray(options) && options.length ? options.join(' | ') : '';
    typeInstruction = `Pick the single best option from: ${optList}. Return ONLY the exact option text.`;
  } else if (questionType === 'checkbox') {
    typeInstruction = 'Return ONLY true or false.';
  } else if (questionType === 'date') {
    typeInstruction = 'Return ONLY an ISO date string (YYYY-MM-DD).';
  } else {
    typeInstruction = 'Return a plain text answer. Maximum 140 characters.';
  }

  let userContent = `Candidate profile:\n${profileContext}`;
  if (jobDescription) userContent += `\n\nJob description:\n${jobDescription.slice(0, 800)}`;
  userContent += `\n\nQuestion: ${question}\n\n${typeInstruction}`;

  if (fieldError && previousAnswer) {
    userContent += `\n\nPrevious answer "${previousAnswer}" was rejected with error: "${fieldError}". Provide a corrected answer.`;
  }

  try {
    const message = await anthropic.messages.create({
      model: MODELS.fast,
      max_tokens: 200,
      temperature: 0.3,
      system: 'You are filling a job application form on behalf of a candidate. Answer each question based strictly on the candidate\'s profile. Be concise and accurate.',
      messages: [{ role: 'user', content: userContent }]
    });

    let answer = message.content[0].text.trim();

    // For select/radio: snap to best option
    if ((questionType === 'select' || questionType === 'radio') && Array.isArray(options) && options.length) {
      answer = bestOptionMatch(answer, options);
    }

    // Confidence: high if answer is short/specific, lower for free text
    const confidence = (questionType === 'numeric' || questionType === 'checkbox' || questionType === 'date')
      ? 'high'
      : answer.length < 50 ? 'high' : answer.length < 120 ? 'medium' : 'low';

    // Cache result (only for non-fix requests)
    if (!fieldError) {
      const hash = hashQuestion(question, questionType, options);
      storeAnswerCache(hash, answer, confidence, questionType);
    }

    res.json({ answer, confidence });
  } catch (err) {
    console.error('[AI] answer-form-question failed:', err.message);
    res.status(500).json({ error: err.message, code: 'AI_ERROR' });
  }
});

// ── Background CV+CL generation for queued items ────────────

async function generateForQueuedItems() {
  const data = loadQueue();
  const queued = data.queue.filter(q => q.state === 'queued');

  for (const item of queued) {
    updateQueueItem(item.jobId, { state: 'generating' });

    try {
      // Load the actual job data to generate against
      const jobsPath = join(__dirname, 'data', 'jobs.json');
      let jobData = null;
      if (existsSync(jobsPath)) {
        const allJobs = JSON.parse(readFileSync(jobsPath, 'utf-8'));
        jobData = (allJobs.jobs || []).find(j => j.id === item.jobId);
      }
      if (!jobData) {
        jobData = { title: item.jobTitle, company: item.jobCompany, url: item.jobUrl };
      }

      // Read profile from the request or from a saved profile
      // For now, we generate with a minimal profile — the frontend will send full profile on queue
      let profile = item.profile || null;
      if (!profile) {
        // Try to load from localStorage via a saved file (if ever synced)
        // For now, skip generation — mark as ready without CV/CL
        updateQueueItem(item.jobId, { state: 'ready' });
        continue;
      }

      // Generate cover letter
      if (anthropic && !item.coverLetter) {
        try {
          const profileContext = buildProfileContext(profile);
          const jobContext = buildJobContext(jobData);
          const clMsg = await anthropic.messages.create({
            model: MODELS.fast,
            max_tokens: 1500,
            system: `You are a career advisor writing cover letters for the Warsaw tech market. Write a compelling 3-4 paragraph cover letter.\n\n${EXPERIENCE_TRANSFORMATION_PROMPT}`,
            messages: [{
              role: 'user',
              content: `Write a cover letter:\n\n<candidate>\n${profileContext}\n</candidate>\n\n<job>\n${jobContext}\n</job>`
            }]
          });
          item.coverLetter = clMsg.content[0].text;
        } catch (err) {
          console.error(`[auto-apply] CL generation failed for ${item.jobId}:`, err.message);
        }
      }

      // Generate CV + PDF
      if (anthropic && !item.cvPdfPath) {
        try {
          const profileContext = buildProfileContext(profile);
          const jobContext = buildJobContext(jobData);
          const cvMsg = await anthropic.messages.create({
            model: MODELS.smart,
            max_tokens: 3000,
            system: `You are a professional CV writer for the Warsaw tech/AI market.\n\nRules:\n- Plain text only\n- CAPS for section headers\n- Dashes for bullet points\n- Max 1-2 pages\n\n${EXPERIENCE_TRANSFORMATION_PROMPT}`,
            messages: [{
              role: 'user',
              content: `Create a tailored CV:\n\n<candidate>\n${profileContext}\n</candidate>\n\n<target_job>\n${jobContext}\n</target_job>`
            }]
          });

          const cvText = cvMsg.content[0].text;
          item.cvText = cvText;

          // Generate PDF
          const pup = getPuppeteer();
          let browser;
          try {
            browser = await pup.launch({
              headless: 'new',
              args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu', '--disable-dev-shm-usage']
            });
            const page = await browser.newPage();
            await page.setContent(cvTextToHtml(cvText, profile), { waitUntil: 'networkidle0' });
            const pdfBuffer = await page.pdf({
              format: 'A4',
              margin: { top: '1.2cm', bottom: '1.2cm', left: '0cm', right: '0cm' },
              printBackground: true
            });
            const filename = `${item.jobId}.pdf`;
            writeFileSync(join(CVS_DIR, filename), pdfBuffer);
            item.cvPdfPath = `data/cvs/${filename}`;
          } finally {
            if (browser) try { await browser.close(); } catch {}
          }
        } catch (err) {
          console.error(`[auto-apply] CV generation failed for ${item.jobId}:`, err.message);
        }
      }

      updateQueueItem(item.jobId, {
        state: 'ready',
        coverLetter: item.coverLetter,
        cvText: item.cvText,
        cvPdfPath: item.cvPdfPath
      });

      console.log(`[auto-apply] Generated CV+CL for ${item.jobTitle} at ${item.jobCompany}`);

      // Small delay between generations to respect rate limits
      await new Promise(r => setTimeout(r, 3000));
    } catch (err) {
      console.error(`[auto-apply] Generation failed for ${item.jobId}:`, err.message);
      updateQueueItem(item.jobId, { state: 'gen_failed', error: err.message });
    }
  }
}

// ── Browser for auto-apply (persistent profile per portal) ──

const BROWSER_PROFILES_DIR = join(__dirname, 'data', 'browser-profiles');
mkdirSync(BROWSER_PROFILES_DIR, { recursive: true });

const portalBrowsers = {}; // { portal: browser }

async function getBrowserForPortal(portal) {
  if (portalBrowsers[portal] && portalBrowsers[portal].isConnected()) {
    return portalBrowsers[portal];
  }
  const profileDir = join(BROWSER_PROFILES_DIR, portal.replace(/[^a-z0-9.-]/gi, '_'));
  mkdirSync(profileDir, { recursive: true });
  const pup = getPuppeteer();
  // Use visible browser — headless gets blocked by LinkedIn/Indeed authwalls
  const browser = await pup.launch({
    headless: false,
    userDataDir: profileDir,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu',
           '--window-size=1280,900', '--window-position=100,100']
  });
  browser.on('disconnected', () => { delete portalBrowsers[portal]; });
  portalBrowsers[portal] = browser;
  return browser;
}

// ── Register portal appliers ────────────────────────────────
import { LinkedInApplier } from './appliers/linkedin.js';
import { PracujApplier } from './appliers/pracuj.js';
import { JustJoinApplier } from './appliers/justjoin.js';
import { RocketJobsApplier } from './appliers/rocketjobs.js';
import { NoFluffJobsApplier } from './appliers/nofluffjobs.js';
import { BulldogJobApplier } from './appliers/bulldogjob.js';
import { IndeedApplier } from './appliers/indeed.js';

registerApplier('linkedin', LinkedInApplier);
registerApplier('pracuj.pl', PracujApplier);
registerApplier('justjoin.it', JustJoinApplier);
registerApplier('rocketjobs', RocketJobsApplier);
registerApplier('nofluffjobs', NoFluffJobsApplier);
registerApplier('bulldogjob', BulldogJobApplier);
registerApplier('indeed', IndeedApplier);

// ── Register portal editors ─────────────────────────────────
import {
  registerEditor, pushToPortal, pullFromPortal, uploadCVToPortal,
  pushToAll, pullFromAll, uploadCVToAll, getSyncStatus,
  addSyncSSEClient
} from './editors/sync-orchestrator.js';
import { LinkedInProfileEditor } from './editors/linkedin.js';
import { IndeedProfileEditor } from './editors/indeed.js';
import { NoFluffJobsProfileEditor } from './editors/nofluffjobs.js';
import { PracujProfileEditor } from './editors/pracuj.js';
import { JustJoinProfileEditor } from './editors/justjoin.js';
import { RocketJobsProfileEditor } from './editors/rocketjobs.js';
import { SUPPORTED_FIELDS, FIELD_LABELS } from './editors/field-mapping.js';

registerEditor('linkedin', LinkedInProfileEditor);
registerEditor('indeed', IndeedProfileEditor);
registerEditor('nofluffjobs', NoFluffJobsProfileEditor);
registerEditor('pracuj.pl', PracujProfileEditor);
registerEditor('justjoin.it', JustJoinProfileEditor);
registerEditor('rocketjobs', RocketJobsProfileEditor);

// ── Profile Sync API ────────────────────────────────────────

app.get('/api/profile-sync/fields', (req, res) => {
  res.json({ fields: SUPPORTED_FIELDS, labels: FIELD_LABELS });
});

app.get('/api/profile-sync/status', (req, res) => {
  res.json(getSyncStatus());
});

app.get('/api/profile-sync/events', (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive'
  });
  res.write('data: {"type":"connected"}\n\n');
  addSyncSSEClient(res);
});

app.post('/api/profile-sync/push', async (req, res) => {
  if (!MASTER_PASSWORD) return res.status(503).json({ error: 'Requires MASTER_PASSWORD' });
  const { portal, profile, fields } = req.body;
  if (!portal || !profile || !fields?.length) {
    return res.status(400).json({ error: 'Missing portal, profile, or fields' });
  }
  try {
    const result = await pushToPortal(portal, profile, fields, getCredentials, getBrowserForPortal);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/profile-sync/pull', async (req, res) => {
  if (!MASTER_PASSWORD) return res.status(503).json({ error: 'Requires MASTER_PASSWORD' });
  const { portal } = req.body;
  if (!portal) return res.status(400).json({ error: 'Missing portal' });
  try {
    let result = await pullFromPortal(portal, getCredentials, getBrowserForPortal);
    // If raw text needs AI parsing, run it through the extraction prompt
    if (result.profile?._needsAIParsing && anthropic) {
      const rawText = result.profile._rawText;
      const message = await anthropic.messages.create({
        model: MODELS.fast,
        max_tokens: 4096,
        system: PROFILE_EXTRACTION_PROMPT,
        messages: [{ role: 'user', content: `Extract profile data from this text:\n\n<text>\n${rawText}\n</text>` }]
      });
      try {
        const jsonMatch = message.content[0].text.match(/```(?:json)?\s*([\s\S]*?)```/) || [null, message.content[0].text];
        result.profile = JSON.parse(jsonMatch[1].trim());
      } catch {
        result.profile = { _rawText: rawText };
      }
    }
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/profile-sync/upload-cv', async (req, res) => {
  if (!MASTER_PASSWORD) return res.status(503).json({ error: 'Requires MASTER_PASSWORD' });
  const { portal, pdfPath } = req.body;
  if (!portal || !pdfPath) return res.status(400).json({ error: 'Missing portal or pdfPath' });
  try {
    const result = await uploadCVToPortal(portal, join(__dirname, pdfPath), getCredentials, getBrowserForPortal);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/profile-sync/push-all', async (req, res) => {
  if (!MASTER_PASSWORD) return res.status(503).json({ error: 'Requires MASTER_PASSWORD' });
  const { profile, fields, portals } = req.body;
  if (!profile || !fields?.length || !portals?.length) {
    return res.status(400).json({ error: 'Missing profile, fields, or portals' });
  }
  try {
    const results = await pushToAll(portals, profile, fields, getCredentials, getBrowserForPortal);
    res.json({ results });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/profile-sync/pull-all', async (req, res) => {
  if (!MASTER_PASSWORD) return res.status(503).json({ error: 'Requires MASTER_PASSWORD' });
  const { portals, localProfile } = req.body;
  if (!portals?.length) return res.status(400).json({ error: 'Missing portals' });
  try {
    const result = await pullFromAll(portals, localProfile || {}, getCredentials, getBrowserForPortal);
    // AI-parse any raw text results
    if (anthropic) {
      for (const pr of result.portalResults) {
        if (pr.profile?._needsAIParsing) {
          try {
            const message = await anthropic.messages.create({
              model: MODELS.fast,
              max_tokens: 4096,
              system: PROFILE_EXTRACTION_PROMPT,
              messages: [{ role: 'user', content: `Extract profile data:\n\n<text>\n${pr.profile._rawText}\n</text>` }]
            });
            const jsonMatch = message.content[0].text.match(/```(?:json)?\s*([\s\S]*?)```/) || [null, message.content[0].text];
            pr.profile = JSON.parse(jsonMatch[1].trim());
          } catch { /* keep raw */ }
        }
      }
    }
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/profile-sync/generate-and-upload-cv', async (req, res) => {
  if (!MASTER_PASSWORD) return res.status(503).json({ error: 'Requires MASTER_PASSWORD' });
  if (!anthropic) return res.status(503).json({ error: 'Requires ANTHROPIC_API_KEY' });
  const { profile, language, portals } = req.body;
  if (!profile || !portals?.length) return res.status(400).json({ error: 'Missing profile or portals' });

  try {
    // Generate CV text
    const profileContext = buildProfileContext(profile);
    const cvMsg = await anthropic.messages.create({
      model: MODELS.smart,
      max_tokens: 3000,
      system: `You are a professional CV writer for the Warsaw tech/AI market.\n\nRules:\n- Plain text only\n- CAPS for section headers\n- Dashes for bullet points\n- Max 1-2 pages\n\n${EXPERIENCE_TRANSFORMATION_PROMPT}`,
      messages: [{ role: 'user', content: `Create a general-purpose CV:\n\n<candidate>\n${profileContext}\n</candidate>` }]
    });
    const cvText = cvMsg.content[0].text;

    // Generate PDF
    const pup = getPuppeteer();
    let browser;
    let pdfPath;
    try {
      browser = await pup.launch({
        headless: 'new',
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu', '--disable-dev-shm-usage']
      });
      const page = await browser.newPage();
      await page.setContent(cvTextToHtml(cvText, profile), { waitUntil: 'networkidle0' });
      const pdfBuffer = await page.pdf({
        format: 'A4',
        margin: { top: '1.2cm', bottom: '1.2cm', left: '0cm', right: '0cm' },
        printBackground: true
      });
      const filename = `master-cv-${Date.now()}.pdf`;
      pdfPath = join(CVS_DIR, filename);
      writeFileSync(pdfPath, pdfBuffer);
      console.log(`[profile-sync] Master CV generated: ${filename}`);
    } finally {
      if (browser) try { await browser.close(); } catch {}
    }

    // Upload to all requested portals
    const uploads = await uploadCVToAll(portals, pdfPath, getCredentials, getBrowserForPortal);
    res.json({ pdfPath: `data/cvs/${pdfPath.split(/[/\\]/).pop()}`, uploads });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Job staleness: expiry reason stamping & re-post detection ─
function stampExpireReasonsAndDetectReposts() {
  const dataPath = join(__dirname, 'data', 'jobs.json');
  if (!existsSync(dataPath)) return;

  let data;
  try {
    data = JSON.parse(readFileSync(dataPath, 'utf-8'));
  } catch { return; }

  const jobs = data.jobs || [];
  const now = new Date();
  let changed = false;

  // Build a lookup: "normalizedTitle||company" -> [urls] for re-post detection
  const titleCompanyUrls = {};
  for (const job of jobs) {
    const key = (job.title || '').toLowerCase().trim() + '||' + (job.company || '').toLowerCase().trim();
    if (!titleCompanyUrls[key]) titleCompanyUrls[key] = [];
    if (job.url && !titleCompanyUrls[key].includes(job.url)) {
      titleCompanyUrls[key].push(job.url);
    }
  }

  for (const job of jobs) {
    // Track URL history for re-post detection
    if (job.url) {
      const key = (job.title || '').toLowerCase().trim() + '||' + (job.company || '').toLowerCase().trim();
      const knownUrls = titleCompanyUrls[key] || [];
      if (!job.urlHistory) job.urlHistory = [];
      for (const u of knownUrls) {
        if (!job.urlHistory.includes(u)) {
          job.urlHistory.push(u);
          changed = true;
        }
      }
      // Mark as repost if same title+company has multiple distinct URLs
      const isRepost = job.urlHistory.length > 1;
      if (isRepost && !job.isRepost) {
        job.isRepost = true;
        changed = true;
      }
    }

    // Stamp expireReason on newly expired jobs
    if (job.status === 'expired' && !job.expireReason) {
      if (job.expiresAt && new Date(job.expiresAt) < now) {
        job.expireReason = 'portal_delisted';
      } else if ((job.missedRuns || 0) >= 24) {
        job.expireReason = `not_seen_${job.missedRuns}_runs`;
      } else if (job.postedDate) {
        const ageDays = (now - new Date(job.postedDate)) / (1000 * 60 * 60 * 24);
        if (ageDays > 60) job.expireReason = 'age_60_days';
      }
      if (job.expireReason) {
        job.expiredAt = job.expiredAt || now.toISOString();
        changed = true;
      }
    }
  }

  if (changed) {
    try {
      writeFileSync(dataPath, JSON.stringify(data, null, 2));
    } catch (err) {
      console.error('[staleness] Failed to write stamped jobs:', err.message);
    }
  }

  // Alert: count saved/interested jobs that just got expireReason stamped
  const USER_TRACKED = new Set(['interested', 'applied', 'interview']);
  const alertCount = jobs.filter(j => USER_TRACKED.has(j.status) && j.expireReason).length;
  if (alertCount > 0) {
    console.log(`[staleness] ${alertCount} saved/interested job(s) have expired — check /api/jobs/expiry-alerts`);
  }
}

// ── Auto-refresh scheduler ─────────────────────────────────────
async function scheduledScrape() {
  if (scrapeInProgress) {
    console.log('[scheduler] Skipping — scrape already in progress');
    return;
  }

  scrapeInProgress = true;
  console.log(`\n[scheduler] Auto-scrape started at ${new Date().toLocaleTimeString()}`);

  try {
    const searchKeywords = loadSearchKeywords();
    await runScrape(null, searchKeywords.length ? { searchKeywords } : {});
    stampExpireReasonsAndDetectReposts();
    console.log('[scheduler] Auto-scrape completed');
  } catch (err) {
    console.error('[scheduler] Auto-scrape failed:', err.message);
  } finally {
    scrapeInProgress = false;
  }
}

// ── Start server ───────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`
  ====================================
   AI Job Hunter — Server Running
  ====================================
   Dashboard:  http://localhost:${PORT}
   API:        http://localhost:${PORT}/api/jobs
   Scrape now: POST http://localhost:${PORT}/api/scrape
   Status:     http://localhost:${PORT}/api/status

   Auto-scrape: every ${SCRAPE_INTERVAL_MS / 60000} minutes
  ====================================
  `);

  // Run first scrape on startup (if no data exists)
  const dataPath = join(__dirname, 'data', 'jobs.json');
  if (!existsSync(dataPath)) {
    console.log('[server] No job data found — running initial scrape...');
    scheduledScrape();
  } else {
    console.log('[server] Existing job data found. Next auto-scrape in 30 min.');
  }

  // Schedule recurring scrapes
  setInterval(scheduledScrape, SCRAPE_INTERVAL_MS);

  // Process any queued webhooks on startup, then every 60s
  processWebhookQueue().catch(err => console.error('[webhook-queue] Startup flush failed:', err.message));
  setInterval(() => {
    processWebhookQueue().catch(err => console.error('[webhook-queue] Scheduled flush failed:', err.message));
  }, 60 * 1000);
});
