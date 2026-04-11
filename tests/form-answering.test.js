import {
  levenshtein,
  bestOptionMatch,
  hashQuestion,
  makeAnswerCache,
  lookupAnswerCache,
  storeAnswerCache,
  ANSWER_CACHE_TTL_MS,
} from './form-answering-logic.js';

// ── levenshtein ───────────────────────────────────────────────────────────────

describe('levenshtein', () => {
  test('identical strings have distance 0', () => {
    expect(levenshtein('hello', 'hello')).toBe(0);
  });

  test('empty string to any string equals its length', () => {
    expect(levenshtein('', 'abc')).toBe(3);
    expect(levenshtein('abc', '')).toBe(3);
  });

  test('single character substitution has distance 1', () => {
    expect(levenshtein('cat', 'bat')).toBe(1);
  });

  test('single insertion has distance 1', () => {
    expect(levenshtein('cat', 'cats')).toBe(1);
  });

  test('single deletion has distance 1', () => {
    expect(levenshtein('cats', 'cat')).toBe(1);
  });

  test('completely different strings of same length', () => {
    expect(levenshtein('abc', 'xyz')).toBe(3);
  });

  test('close match (typo) returns small distance', () => {
    // "Senior" vs "Senior " (trailing space) → 1
    expect(levenshtein('senior', 'seniorf')).toBe(1);
  });

  test('no match at all returns max distance', () => {
    expect(levenshtein('yes', 'no')).toBe(3);
  });
});

// ── bestOptionMatch ───────────────────────────────────────────────────────────

describe('bestOptionMatch', () => {
  const options = ['Junior', 'Mid', 'Senior', 'Lead'];

  test('exact match returns the option unchanged', () => {
    expect(bestOptionMatch('Senior', options)).toBe('Senior');
  });

  test('case-insensitive exact match returns correct option', () => {
    expect(bestOptionMatch('senior', options)).toBe('Senior');
  });

  test('near match (1 char off) returns closest option', () => {
    expect(bestOptionMatch('Seniir', options)).toBe('Senior');
  });

  test('returns first option when no option is even close', () => {
    // All options are equally distant from "zzzzz"
    const result = bestOptionMatch('zzzzz', options);
    expect(options).toContain(result);
  });

  test('single-option array always returns that option', () => {
    expect(bestOptionMatch('anything', ['Only'])).toBe('Only');
  });

  test('whitespace is trimmed before comparison', () => {
    expect(bestOptionMatch('  Mid  ', options)).toBe('Mid');
  });

  test('picks correct option when answer is unambiguously one choice', () => {
    const yesNo = ['Yes', 'No'];
    expect(bestOptionMatch('yes', yesNo)).toBe('Yes');
    expect(bestOptionMatch('no', yesNo)).toBe('No');
  });
});

// ── hashQuestion ──────────────────────────────────────────────────────────────

describe('hashQuestion', () => {
  test('same inputs produce the same hash', () => {
    const h1 = hashQuestion('Years of experience?', 'numeric', []);
    const h2 = hashQuestion('Years of experience?', 'numeric', []);
    expect(h1).toBe(h2);
  });

  test('different question text produces different hash', () => {
    const h1 = hashQuestion('First name?', 'text', []);
    const h2 = hashQuestion('Last name?', 'text', []);
    expect(h1).not.toBe(h2);
  });

  test('different question type produces different hash', () => {
    const h1 = hashQuestion('Available?', 'text', []);
    const h2 = hashQuestion('Available?', 'checkbox', []);
    expect(h1).not.toBe(h2);
  });

  test('different options produce different hash', () => {
    const h1 = hashQuestion('Level?', 'select', ['Junior', 'Senior']);
    const h2 = hashQuestion('Level?', 'select', ['Junior', 'Mid', 'Senior']);
    expect(h1).not.toBe(h2);
  });

  test('undefined options treated the same as empty array', () => {
    const h1 = hashQuestion('Q', 'text', undefined);
    const h2 = hashQuestion('Q', 'text', []);
    expect(h1).toBe(h2);
  });

  test('returns a 64-char hex string (SHA-256)', () => {
    const h = hashQuestion('Q', 'text', []);
    expect(h).toMatch(/^[0-9a-f]{64}$/);
  });
});

// ── answer cache ──────────────────────────────────────────────────────────────

describe('answer cache — lookupAnswerCache', () => {
  test('returns null for empty cache', () => {
    const cache = makeAnswerCache();
    expect(lookupAnswerCache(cache, 'nonexistent-hash')).toBeNull();
  });

  test('returns stored entry for known hash', () => {
    const cache = makeAnswerCache();
    const hash = hashQuestion('City?', 'text', []);
    storeAnswerCache(cache, hash, 'Warsaw', 'high', 'text');
    const entry = lookupAnswerCache(cache, hash);
    expect(entry).not.toBeNull();
    expect(entry.answer).toBe('Warsaw');
    expect(entry.confidence).toBe('high');
    expect(entry.questionType).toBe('text');
  });

  test('returns null when entry is older than 30 days', () => {
    const cache = makeAnswerCache();
    const hash = hashQuestion('Phone?', 'text', []);
    const expiredDate = new Date(Date.now() - ANSWER_CACHE_TTL_MS - 1000).toISOString();
    cache.entries[hash] = { answer: '+48123456789', confidence: 'high', questionType: 'text', createdAt: expiredDate };
    const now = Date.now();
    expect(lookupAnswerCache(cache, hash, now)).toBeNull();
  });

  test('returns entry when exactly within 30-day TTL', () => {
    const cache = makeAnswerCache();
    const hash = hashQuestion('Email?', 'text', []);
    // 1 ms before TTL expiry
    const recentDate = new Date(Date.now() - ANSWER_CACHE_TTL_MS + 1000).toISOString();
    cache.entries[hash] = { answer: 'test@example.com', confidence: 'high', questionType: 'text', createdAt: recentDate };
    const now = Date.now();
    expect(lookupAnswerCache(cache, hash, now)).not.toBeNull();
  });
});

describe('answer cache — storeAnswerCache', () => {
  test('adds new entry with all fields', () => {
    const cache = makeAnswerCache();
    const hash = hashQuestion('Salary?', 'numeric', []);
    storeAnswerCache(cache, hash, '15000', 'high', 'numeric');
    expect(cache.entries[hash]).toBeDefined();
    expect(cache.entries[hash].answer).toBe('15000');
    expect(cache.entries[hash].confidence).toBe('high');
    expect(cache.entries[hash].questionType).toBe('numeric');
    expect(cache.entries[hash].createdAt).toBeDefined();
  });

  test('overwrites existing entry with same hash', () => {
    const cache = makeAnswerCache();
    const hash = hashQuestion('Level?', 'select', ['Junior', 'Senior']);
    storeAnswerCache(cache, hash, 'Junior', 'high', 'select');
    storeAnswerCache(cache, hash, 'Senior', 'medium', 'select');
    expect(cache.entries[hash].answer).toBe('Senior');
    expect(cache.entries[hash].confidence).toBe('medium');
  });

  test('createdAt is a valid ISO date string', () => {
    const cache = makeAnswerCache();
    const hash = hashQuestion('Name?', 'text', []);
    storeAnswerCache(cache, hash, 'Jan', 'high', 'text');
    const date = new Date(cache.entries[hash].createdAt);
    expect(isNaN(date.getTime())).toBe(false);
  });
});
