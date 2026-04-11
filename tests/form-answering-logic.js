/**
 * Pure form-answering logic extracted from server.js for unit testing.
 *
 * Mirrors:
 *   levenshtein()       server.js ~2541
 *   bestOptionMatch()   server.js ~2554
 *   hashQuestion()      server.js ~185
 *   lookupAnswerCache() server.js ~190
 *   storeAnswerCache()  server.js ~198
 *
 * Any change to those functions in server.js must be mirrored here.
 */

import crypto from 'crypto';

export const ANSWER_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export function levenshtein(a, b) {
  const m = a.length, n = b.length;
  const dp = Array.from({ length: m + 1 }, (_, i) =>
    Array.from({ length: n + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0))
  );
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] = a[i - 1] === b[j - 1]
        ? dp[i - 1][j - 1]
        : 1 + Math.min(dp[i - 1][j - 1], dp[i - 1][j], dp[i][j - 1]);
    }
  }
  return dp[m][n];
}

export function bestOptionMatch(llmAnswer, options) {
  const normalized = llmAnswer.toLowerCase().trim();
  let best = options[0];
  let bestDist = Infinity;
  for (const opt of options) {
    const dist = levenshtein(normalized, opt.toLowerCase().trim());
    if (dist < bestDist) { bestDist = dist; best = opt; }
  }
  return best;
}

export function hashQuestion(questionText, questionType, options) {
  const raw = JSON.stringify({ q: questionText, t: questionType, o: options || [] });
  return crypto.createHash('sha256').update(raw).digest('hex');
}

/**
 * In-memory cache store for testing — avoids touching the filesystem.
 * Tests create a fresh store object and pass it to the functions below.
 */
export function makeAnswerCache() {
  return { entries: {} };
}

export function lookupAnswerCache(cache, hash, now = Date.now()) {
  const entry = cache.entries[hash];
  if (!entry) return null;
  if (now - new Date(entry.createdAt).getTime() > ANSWER_CACHE_TTL_MS) return null;
  return entry;
}

export function storeAnswerCache(cache, hash, answer, confidence, questionType) {
  cache.entries[hash] = {
    answer,
    confidence,
    questionType,
    createdAt: new Date().toISOString(),
  };
}
