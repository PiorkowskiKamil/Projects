/**
 * Pure webhook retry queue logic, extracted from server.js for unit testing.
 * Mirrors processWebhookQueue(), enqueueWebhook(), and pruneDescriptionCache()
 * in server.js. Any change to those functions must be reflected here.
 */

export const DESCRIPTION_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
export const DESCRIPTION_CACHE_MAX = 1000;

/**
 * Process a webhook retry queue. Returns the remaining queue after one pass.
 * Items that succeed are dropped; failed items are retried with exponential backoff
 * until attempts >= 5, then dropped.
 *
 * @param {Array}    queue    - Array of queue items
 * @param {Function} sender   - async (webhookUrl, payload) => void — throws on failure
 * @param {number}   [now]    - Current epoch ms (injectable for testing)
 * @returns {Promise<Array>}  - Remaining queue items
 */
export async function processWebhookQueue(queue, sender, now = Date.now()) {
  if (!queue.length) return [];
  const remaining = [];

  for (const item of queue) {
    if (item.nextAttemptAt && now < item.nextAttemptAt) {
      remaining.push(item);
      continue;
    }

    try {
      await sender(item.webhookUrl, item.payload);
      // Successfully sent — do not re-add
    } catch (err) {
      item.attempts = (item.attempts || 0) + 1;
      if (item.attempts >= 5) {
        // Dropped — max retries reached
      } else {
        const backoffMs = Math.pow(2, item.attempts) * 1000;
        item.nextAttemptAt = now + backoffMs;
        item.lastError = err.message;
        remaining.push(item);
      }
    }
  }

  return remaining;
}

/**
 * Create a new queue item (mirrors enqueueWebhook structure).
 */
export function makeQueueItem(webhookUrl, payload, id = 'test-id') {
  return {
    id,
    webhookUrl,
    payload,
    attempts: 0,
    nextAttemptAt: 0,
    enqueuedAt: new Date().toISOString(),
  };
}

/**
 * Prune a description cache to DESCRIPTION_CACHE_MAX entries.
 * Removes oldest entries (by cachedAt) when over the limit.
 * Mirrors pruneDescriptionCache() in server.js.
 *
 * @param {object} cache - { [url]: { cachedAt, data } }
 * @returns {object}     - Pruned cache
 */
export function pruneDescriptionCache(cache) {
  const entries = Object.entries(cache);
  if (entries.length <= DESCRIPTION_CACHE_MAX) return cache;
  entries.sort((a, b) => (a[1].cachedAt || 0) - (b[1].cachedAt || 0));
  const pruned = {};
  for (const [k, v] of entries.slice(entries.length - DESCRIPTION_CACHE_MAX)) {
    pruned[k] = v;
  }
  return pruned;
}

/**
 * Check whether a cache entry is still valid (within TTL).
 * Mirrors the inline cache check in GET /api/job-description in server.js.
 */
export function isCacheEntryFresh(entry, now = Date.now()) {
  if (!entry) return false;
  return (now - entry.cachedAt) < DESCRIPTION_CACHE_TTL_MS;
}
