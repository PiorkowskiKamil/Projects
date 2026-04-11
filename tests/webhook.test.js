import {
  processWebhookQueue,
  makeQueueItem,
  pruneDescriptionCache,
  isCacheEntryFresh,
  DESCRIPTION_CACHE_TTL_MS,
  DESCRIPTION_CACHE_MAX,
} from './webhook-logic.js';

const NOW = 1_700_000_000_000;

// ── processWebhookQueue — successful delivery ─────────────────────────────────

describe('processWebhookQueue — successful delivery', () => {
  test('empty queue returns empty array', async () => {
    const result = await processWebhookQueue([], async () => {});
    expect(result).toEqual([]);
  });

  test('successful item is removed from queue', async () => {
    const queue = [makeQueueItem('https://discord.com/api/webhooks/123', { content: 'hi' })];
    const result = await processWebhookQueue(queue, async () => {}, NOW);
    expect(result).toHaveLength(0);
  });

  test('all successful items are removed', async () => {
    const queue = [
      makeQueueItem('https://discord.com/api/webhooks/1', {}, 'a'),
      makeQueueItem('https://discord.com/api/webhooks/2', {}, 'b'),
    ];
    const result = await processWebhookQueue(queue, async () => {}, NOW);
    expect(result).toHaveLength(0);
  });

  test('sender receives correct webhookUrl and payload', async () => {
    const calls = [];
    const queue = [makeQueueItem('https://hook.url/test', { embeds: [] }, 'x')];
    await processWebhookQueue(queue, async (url, payload) => { calls.push({ url, payload }); }, NOW);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://hook.url/test');
    expect(calls[0].payload).toEqual({ embeds: [] });
  });
});

// ── processWebhookQueue — not-yet-due items ───────────────────────────────────

describe('processWebhookQueue — not-yet-due items', () => {
  test('item with nextAttemptAt in the future is skipped', async () => {
    const item = { ...makeQueueItem('https://hook.url', {}), nextAttemptAt: NOW + 5000 };
    const result = await processWebhookQueue([item], async () => {}, NOW);
    expect(result).toHaveLength(1);
    expect(result[0]).toBe(item);
  });

  test('item with nextAttemptAt exactly at now is processed (not skipped)', async () => {
    const item = { ...makeQueueItem('https://hook.url', {}), nextAttemptAt: NOW };
    // now < item.nextAttemptAt is false when equal — item is processed
    const result = await processWebhookQueue([item], async () => {}, NOW);
    expect(result).toHaveLength(0); // success → removed
  });

  test('item with nextAttemptAt 1ms in future is skipped', async () => {
    const item = { ...makeQueueItem('https://hook.url', {}), nextAttemptAt: NOW + 1 };
    const result = await processWebhookQueue([item], async () => {}, NOW);
    expect(result).toHaveLength(1);
  });
});

// ── processWebhookQueue — failure and backoff ────────────────────────────────

describe('processWebhookQueue — failure increments attempts and sets backoff', () => {
  const failSender = async () => { throw new Error('HTTP 429'); };

  test('1st failure: attempts becomes 1, backoff = 2s', async () => {
    const queue = [makeQueueItem('https://hook.url', {})];
    const result = await processWebhookQueue(queue, failSender, NOW);
    expect(result).toHaveLength(1);
    expect(result[0].attempts).toBe(1);
    expect(result[0].nextAttemptAt).toBe(NOW + 2000);
    expect(result[0].lastError).toBe('HTTP 429');
  });

  test('2nd failure: attempts becomes 2, backoff = 4s', async () => {
    const queue = [{ ...makeQueueItem('https://hook.url', {}), attempts: 1, nextAttemptAt: 0 }];
    const result = await processWebhookQueue(queue, failSender, NOW);
    expect(result[0].attempts).toBe(2);
    expect(result[0].nextAttemptAt).toBe(NOW + 4000);
  });

  test('3rd failure: backoff = 8s', async () => {
    const queue = [{ ...makeQueueItem('https://hook.url', {}), attempts: 2, nextAttemptAt: 0 }];
    const result = await processWebhookQueue(queue, failSender, NOW);
    expect(result[0].attempts).toBe(3);
    expect(result[0].nextAttemptAt).toBe(NOW + 8000);
  });

  test('4th failure: backoff = 16s', async () => {
    const queue = [{ ...makeQueueItem('https://hook.url', {}), attempts: 3, nextAttemptAt: 0 }];
    const result = await processWebhookQueue(queue, failSender, NOW);
    expect(result[0].attempts).toBe(4);
    expect(result[0].nextAttemptAt).toBe(NOW + 16000);
  });

  test('backoff doubles each attempt (exponential property)', () => {
    // Verify the formula: 2^attempts * 1000
    for (let a = 1; a <= 4; a++) {
      expect(Math.pow(2, a) * 1000).toBe(Math.pow(2, a - 1) * 1000 * 2);
    }
  });
});

// ── processWebhookQueue — max retries ────────────────────────────────────────

describe('processWebhookQueue — max retries (5) drops item', () => {
  const failSender = async () => { throw new Error('still failing'); };

  test('item at attempts=4 becomes attempts=5 and is dropped', async () => {
    const queue = [{ ...makeQueueItem('https://hook.url', {}), attempts: 4, nextAttemptAt: 0 }];
    const result = await processWebhookQueue(queue, failSender, NOW);
    expect(result).toHaveLength(0);
  });

  test('item at attempts=5 is processed and dropped (already at limit)', async () => {
    // attempts starts at 5, increments to 6 ≥ 5 → dropped
    const queue = [{ ...makeQueueItem('https://hook.url', {}), attempts: 5, nextAttemptAt: 0 }];
    const result = await processWebhookQueue(queue, failSender, NOW);
    expect(result).toHaveLength(0);
  });

  test('mixed queue: success removes, failure retains, max-retry drops', async () => {
    let callCount = 0;
    const selectiveSender = async (url) => {
      callCount++;
      if (url.includes('fail')) throw new Error('fail');
    };
    const queue = [
      makeQueueItem('https://hook.url/ok', {}, 'ok'),
      { ...makeQueueItem('https://hook.url/fail', {}, 'fail'), attempts: 4, nextAttemptAt: 0 },
    ];
    const result = await processWebhookQueue(queue, selectiveSender, NOW);
    expect(result).toHaveLength(0); // ok → removed, fail → dropped (attempts 5)
    expect(callCount).toBe(2);
  });
});

// ── pruneDescriptionCache ─────────────────────────────────────────────────────

describe('pruneDescriptionCache — under limit', () => {
  test('returns cache unchanged when at or under DESCRIPTION_CACHE_MAX', () => {
    const cache = {};
    for (let i = 0; i < DESCRIPTION_CACHE_MAX; i++) {
      cache[`url-${i}`] = { cachedAt: i, data: {} };
    }
    const result = pruneDescriptionCache(cache);
    expect(Object.keys(result)).toHaveLength(DESCRIPTION_CACHE_MAX);
  });

  test('empty cache returns empty object', () => {
    expect(pruneDescriptionCache({})).toEqual({});
  });

  test('single entry under limit is unchanged', () => {
    const cache = { 'https://example.com/job': { cachedAt: 1000, data: { title: 'ML Engineer' } } };
    const result = pruneDescriptionCache(cache);
    expect(result).toEqual(cache);
  });
});

describe('pruneDescriptionCache — over limit', () => {
  test('prunes to exactly DESCRIPTION_CACHE_MAX entries', () => {
    const cache = {};
    for (let i = 0; i < DESCRIPTION_CACHE_MAX + 50; i++) {
      cache[`url-${i}`] = { cachedAt: i, data: {} };
    }
    const result = pruneDescriptionCache(cache);
    expect(Object.keys(result)).toHaveLength(DESCRIPTION_CACHE_MAX);
  });

  test('oldest entries are removed (lowest cachedAt)', () => {
    const cache = {
      'url-old-1': { cachedAt: 100, data: {} },
      'url-old-2': { cachedAt: 200, data: {} },
    };
    // Fill up to MAX + 2 so the two old entries are pruned
    for (let i = 0; i < DESCRIPTION_CACHE_MAX; i++) {
      cache[`url-new-${i}`] = { cachedAt: 1000 + i, data: {} };
    }
    const result = pruneDescriptionCache(cache);
    expect(result['url-old-1']).toBeUndefined();
    expect(result['url-old-2']).toBeUndefined();
  });

  test('newest entries are retained after pruning', () => {
    const cache = {};
    // Add MAX+1 entries; the entry with cachedAt=0 is oldest and should be pruned
    cache['url-oldest'] = { cachedAt: 0, data: {} };
    for (let i = 1; i <= DESCRIPTION_CACHE_MAX; i++) {
      cache[`url-${i}`] = { cachedAt: i * 1000, data: {} };
    }
    const result = pruneDescriptionCache(cache);
    expect(result['url-oldest']).toBeUndefined();
    expect(result['url-1']).toBeDefined(); // url-1 has cachedAt=1000 — retained
  });
});

// ── isCacheEntryFresh — 24h TTL ───────────────────────────────────────────────

describe('isCacheEntryFresh — TTL checks', () => {
  test('returns false for null/undefined entry', () => {
    expect(isCacheEntryFresh(null, NOW)).toBe(false);
    expect(isCacheEntryFresh(undefined, NOW)).toBe(false);
  });

  test('returns true for entry cached 1ms ago', () => {
    const entry = { cachedAt: NOW - 1 };
    expect(isCacheEntryFresh(entry, NOW)).toBe(true);
  });

  test('returns true for entry cached exactly at TTL boundary (exclusive)', () => {
    // TTL is 24h; entry cached exactly 24h ago: age === TTL → NOT < TTL → stale
    const entry = { cachedAt: NOW - DESCRIPTION_CACHE_TTL_MS };
    expect(isCacheEntryFresh(entry, NOW)).toBe(false);
  });

  test('returns true for entry 1ms short of TTL', () => {
    const entry = { cachedAt: NOW - DESCRIPTION_CACHE_TTL_MS + 1 };
    expect(isCacheEntryFresh(entry, NOW)).toBe(true);
  });

  test('returns false for entry 1ms past TTL', () => {
    const entry = { cachedAt: NOW - DESCRIPTION_CACHE_TTL_MS - 1 };
    expect(isCacheEntryFresh(entry, NOW)).toBe(false);
  });

  test('returns false for entry cached 48h ago', () => {
    const entry = { cachedAt: NOW - 2 * DESCRIPTION_CACHE_TTL_MS };
    expect(isCacheEntryFresh(entry, NOW)).toBe(false);
  });

  test('TTL_MS constant is exactly 24 hours', () => {
    expect(DESCRIPTION_CACHE_TTL_MS).toBe(24 * 60 * 60 * 1000);
  });
});
