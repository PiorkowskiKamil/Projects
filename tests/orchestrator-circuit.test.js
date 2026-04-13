/**
 * Integration tests for circuit breaker functions in appliers/orchestrator.js.
 *
 * These tests call the real exported functions which read/write data/rate-limits.json.
 * Each test suite uses beforeEach/afterEach to backup and restore that file so the
 * project state is never permanently altered.
 */
import { writeFileSync, readFileSync, existsSync, unlinkSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

import { tmpdir } from 'os';

import {
  checkCircuitBreaker,
  recordCircuitSuccess,
  recordCircuitFailure,
  getRateLimitStats,
  setRateLimitsPath,
} from '../appliers/orchestrator.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

// Use a temp file so tests don't touch the real data/rate-limits.json
const RATE_LIMITS_PATH = join(tmpdir(), `rate-limits-test-${process.pid}.json`);
setRateLimitsPath(RATE_LIMITS_PATH);

// ── Test isolation helpers ────────────────────────────────────────────────────

beforeEach(() => {
  // Start each test from a clean state (no rate limits)
  if (existsSync(RATE_LIMITS_PATH)) unlinkSync(RATE_LIMITS_PATH);
});

afterAll(() => {
  // Clean up temp file
  if (existsSync(RATE_LIMITS_PATH)) unlinkSync(RATE_LIMITS_PATH);
  // Also clean up any .tmp sibling from atomic writes
  const tmp = RATE_LIMITS_PATH + '.tmp';
  if (existsSync(tmp)) unlinkSync(tmp);
});

// Use a unique portal name per describe block to avoid cross-test bleed
const PORTAL = 'test-portal-' + process.pid;

// ── checkCircuitBreaker ───────────────────────────────────────────────────────

describe('checkCircuitBreaker — fresh state', () => {
  test('returns allowed:true when no rate-limits file exists', () => {
    expect(checkCircuitBreaker(PORTAL)).toEqual({ allowed: true });
  });

  test('returns allowed:true for unknown portal in existing file', () => {
    writeFileSync(RATE_LIMITS_PATH, JSON.stringify({ 'other-portal': { consecutiveFailures: 0, blockedUntil: 0 } }));
    expect(checkCircuitBreaker(PORTAL)).toEqual({ allowed: true });
  });
});

// ── recordCircuitFailure + checkCircuitBreaker ────────────────────────────────

describe('recordCircuitFailure — thresholds', () => {
  test('2 failures: still allowed', () => {
    recordCircuitFailure(PORTAL);
    recordCircuitFailure(PORTAL);
    expect(checkCircuitBreaker(PORTAL).allowed).toBe(true);
  });

  test('3 failures: circuit blocked (5-min delay)', () => {
    const before = Date.now();
    recordCircuitFailure(PORTAL);
    recordCircuitFailure(PORTAL);
    recordCircuitFailure(PORTAL);
    const result = checkCircuitBreaker(PORTAL);
    expect(result.allowed).toBe(false);
    expect(result.blockedUntilMs).toBeGreaterThan(before + 4 * 60 * 1000);
    expect(result.blockedUntilMs).toBeLessThanOrEqual(before + 5 * 60 * 1000 + 100);
  });

  test('5 failures: exponential backoff — trip #3 at 20 min', () => {
    const before = Date.now();
    for (let i = 0; i < 5; i++) recordCircuitFailure(PORTAL);
    const result = checkCircuitBreaker(PORTAL);
    expect(result.allowed).toBe(false);
    // 3rd trip: base 5min * 2^2 = 20 min
    expect(result.blockedUntilMs).toBeGreaterThan(before + 19 * 60 * 1000);
    expect(result.blockedUntilMs).toBeLessThanOrEqual(before + 20 * 60 * 1000 + 100);
  });

  test('recordCircuitFailure returns updated state object', () => {
    const state = recordCircuitFailure(PORTAL);
    expect(state).toHaveProperty('consecutiveFailures', 1);
    expect(state).toHaveProperty('consecutiveTrips', 0);
    expect(state).toHaveProperty('blockedUntil');
  });
});

// ── recordCircuitSuccess ──────────────────────────────────────────────────────

describe('recordCircuitSuccess — resets blocked state', () => {
  test('allowed again after success clears 3-failure block', () => {
    recordCircuitFailure(PORTAL);
    recordCircuitFailure(PORTAL);
    recordCircuitFailure(PORTAL);
    expect(checkCircuitBreaker(PORTAL).allowed).toBe(false);
    recordCircuitSuccess(PORTAL);
    expect(checkCircuitBreaker(PORTAL).allowed).toBe(true);
  });

  test('consecutive failures reset to 0 after success', () => {
    for (let i = 0; i < 3; i++) recordCircuitFailure(PORTAL);
    recordCircuitSuccess(PORTAL);
    const stats = getRateLimitStats();
    expect(stats[PORTAL]?.consecutiveFailures).toBe(0);
    expect(stats[PORTAL]?.blockedUntil).toBe(0);
  });

  test('single failure after success does not re-block', () => {
    for (let i = 0; i < 3; i++) recordCircuitFailure(PORTAL);
    recordCircuitSuccess(PORTAL);
    recordCircuitFailure(PORTAL);
    expect(checkCircuitBreaker(PORTAL).allowed).toBe(true);
  });
});

// ── getRateLimitStats ─────────────────────────────────────────────────────────

describe('getRateLimitStats', () => {
  test('returns empty object when no file exists', () => {
    expect(getRateLimitStats()).toEqual({});
  });

  test('returns current state after recording failures', () => {
    recordCircuitFailure(PORTAL);
    recordCircuitFailure(PORTAL);
    const stats = getRateLimitStats();
    expect(stats[PORTAL]).toBeDefined();
    expect(stats[PORTAL].consecutiveFailures).toBe(2);
  });

  test('reflects success reset in stats', () => {
    for (let i = 0; i < 3; i++) recordCircuitFailure(PORTAL);
    recordCircuitSuccess(PORTAL);
    const stats = getRateLimitStats();
    expect(stats[PORTAL].consecutiveFailures).toBe(0);
    expect(stats[PORTAL].blockedUntil).toBe(0);
  });
});

// ── multiple portals ──────────────────────────────────────────────────────────

describe('circuit breaker — multiple portals are isolated', () => {
  test('failure on one portal does not affect another', () => {
    const portalA = PORTAL + '-A';
    const portalB = PORTAL + '-B';
    for (let i = 0; i < 3; i++) recordCircuitFailure(portalA);
    expect(checkCircuitBreaker(portalA).allowed).toBe(false);
    expect(checkCircuitBreaker(portalB).allowed).toBe(true);
  });

  test('success on one portal does not reset another', () => {
    const portalA = PORTAL + '-A';
    const portalB = PORTAL + '-B';
    for (let i = 0; i < 3; i++) recordCircuitFailure(portalA);
    for (let i = 0; i < 3; i++) recordCircuitFailure(portalB);
    recordCircuitSuccess(portalA);
    expect(checkCircuitBreaker(portalA).allowed).toBe(true);
    expect(checkCircuitBreaker(portalB).allowed).toBe(false);
  });
});
