// Pattern A (research file): cached answers for screening-form questions that
// don't fit FIELD_MAP. Stored in data/answer-cache.json keyed by a normalized
// question string. Exact-match first, substring-match fallback. Entries that
// mention a company name are never cached (too job-specific — one of the
// lessons from Furlanetto's Gemini-based applier).

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CACHE_PATH = resolve(__dirname, '..', 'data', 'answer-cache.json');
const CACHE_TTL_MS = 180 * 24 * 60 * 60 * 1000; // 6 months
const MAX_ENTRIES = 500;

// Words that, if present, signal the cached answer is too specific to reuse
// (matches Furlanetto's rule for rejecting company-name-laden responses).
const NON_CACHEABLE = /\b(company|corporation|corp|inc\b|ltd\b|gmbh|sp\. ?z ?o\.? ?o\.?)\b/i;

/** Collapse whitespace, strip punctuation, lowercase, trim. */
export function normalizeQuestion(q) {
  return String(q || '')
    .toLowerCase()
    .replace(/[^a-z0-9ąćęłńóśźż\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function loadCache() {
  try {
    if (!existsSync(CACHE_PATH)) return { entries: {}, version: 1 };
    return JSON.parse(readFileSync(CACHE_PATH, 'utf8'));
  } catch {
    return { entries: {}, version: 1 };
  }
}

function saveCache(cache) {
  try {
    mkdirSync(dirname(CACHE_PATH), { recursive: true });
    writeFileSync(CACHE_PATH, JSON.stringify(cache, null, 2));
  } catch (e) {
    console.warn('[answer-cache] save failed:', e.message);
  }
}

function now() { return Date.now(); }

function isFresh(entry) {
  if (!entry) return false;
  if (!entry.updatedAt) return false;
  return now() - entry.updatedAt < CACHE_TTL_MS;
}

/**
 * Look up a cached answer.
 *   1. Exact normalized-key match.
 *   2. Substring match — the question contains a cached key as a substring, or vice versa,
 *      PROVIDED the cached key is ≥ 12 chars (avoids "when" matching "when can you start").
 * Returns { answer, source, matchType } or null.
 */
export function getAnswer(question) {
  const key = normalizeQuestion(question);
  if (!key) return null;
  const cache = loadCache();
  const direct = cache.entries[key];
  if (isFresh(direct)) return { answer: direct.answer, source: direct.source, matchType: 'exact' };

  // Substring fallback — find the LONGEST matching cached key that's a
  // substring of the current question (or vice versa).
  let bestKey = null, bestLen = 0;
  for (const k of Object.keys(cache.entries)) {
    const e = cache.entries[k];
    if (!isFresh(e)) continue;
    if (k.length < 12) continue;
    if (key.includes(k) || k.includes(key)) {
      if (k.length > bestLen) { bestLen = k.length; bestKey = k; }
    }
  }
  if (bestKey) {
    const e = cache.entries[bestKey];
    return { answer: e.answer, source: e.source, matchType: 'substring' };
  }
  return null;
}

/**
 * Write an answer back to the cache.
 * source: 'user', 'haiku', 'default', 'profile' — for telemetry.
 * Rejects entries with company-name-ish tokens (too specific to reuse).
 */
export function cacheAnswer(question, answer, source = 'unknown') {
  const key = normalizeQuestion(question);
  if (!key) return false;
  const answerStr = String(answer || '').trim();
  if (!answerStr) return false;
  if (NON_CACHEABLE.test(question) || NON_CACHEABLE.test(answerStr)) return false;

  const cache = loadCache();
  cache.entries[key] = {
    answer: answerStr,
    source,
    updatedAt: now(),
    hitCount: (cache.entries[key]?.hitCount || 0)
  };

  // LRU eviction to bound the file. Keep the most-recently-updated MAX_ENTRIES.
  const entries = Object.entries(cache.entries)
    .sort((a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0))
    .slice(0, MAX_ENTRIES);
  cache.entries = Object.fromEntries(entries);

  saveCache(cache);
  return true;
}

/** Increment hit counter on a cache entry — informational. */
export function recordHit(question) {
  const key = normalizeQuestion(question);
  const cache = loadCache();
  const e = cache.entries[key];
  if (!e) return;
  e.hitCount = (e.hitCount || 0) + 1;
  e.lastHitAt = now();
  saveCache(cache);
}

/** Stats for debugging / UI. */
export function cacheStats() {
  const cache = loadCache();
  const entries = Object.values(cache.entries);
  const total = entries.length;
  const fresh = entries.filter(isFresh).length;
  const totalHits = entries.reduce((sum, e) => sum + (e.hitCount || 0), 0);
  return { total, fresh, stale: total - fresh, totalHits };
}
