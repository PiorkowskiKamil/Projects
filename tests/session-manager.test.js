// tests/session-manager.test.js — scenarios for lib/session-manager.js.
//
// What we mock and why:
//   fs/atomic-write — auth-stats.json reads/writes are intercepted so we can
//     assert filenames/payloads without touching disk.
//   ../lib/browser.js — launchForLogin is replaced with a fake that returns a
//     browser stub whose lifetime we control across tests.
//   ../lib/portal-auth.js — loginToPortal is per-test-configurable so we can
//     drive fresh-login / already / LoginError paths.
//   ../lib/credential-vault.js — getCredentials is stubbed to return canned
//     creds so we can assert that session-manager forwards them.
import { jest } from '@jest/globals';

// ── fs / atomic-write mocks (registered before SUT import) ────────────────────

let fakeAuthStatsContent = null;
const atomicWriteCalls = [];

jest.unstable_mockModule('fs', () => ({
  existsSync: () => fakeAuthStatsContent !== null,
  readFileSync: () => (fakeAuthStatsContent ?? '{}'),
  mkdirSync: () => {},
  writeFileSync: () => {},
  renameSync: () => {},
  unlinkSync: () => {}
}));

jest.unstable_mockModule('../lib/atomic-write.js', () => ({
  atomicWriteSync: (path, data) => { atomicWriteCalls.push({ path, data }); },
  atomicWriteJsonSync: (path, obj) => {
    atomicWriteCalls.push({ path, data: JSON.stringify(obj) });
    fakeAuthStatsContent = JSON.stringify(obj);
  }
}));

// ── Browser launch mock ───────────────────────────────────────────────────────

let nextBrowserId = 1;
const launchCalls = [];

function makeFakeBrowser() {
  const id = nextBrowserId++;
  const handlers = {};
  return {
    _id: id,
    _connected: true,
    isConnected: function () { return this._connected; },
    on: function (evt, fn) { handlers[evt] = fn; },
    _emit: function (evt) { handlers[evt]?.(); },
    close: async function () { this._connected = false; handlers.disconnected?.(); }
  };
}

jest.unstable_mockModule('../lib/browser.js', () => ({
  launchForLogin: jest.fn(async (profileDir) => {
    launchCalls.push(profileDir);
    const browser = makeFakeBrowser();
    const page = { _tag: 'page', _browserId: browser._id };
    return { browser, page };
  })
}));

// ── portal-auth mock — per-test loginToPortal behavior ────────────────────────

const loginCalls = [];
let nextLoginResult = { status: 'ok', evidence: 'shot.png' };
let loginShouldThrow = null;

class LoginError extends Error {
  constructor(message, opts = {}) {
    super(message);
    this.name = 'LoginError';
    this.code = opts.code || 'unknown';
    this.requires_human_review = !!opts.requires_human_review;
    this.screenshot = opts.screenshot || null;
    this.domDump = opts.domDump || null;
  }
}

jest.unstable_mockModule('../lib/portal-auth.js', () => ({
  LoginError,
  loginToPortal: jest.fn(async (page, portal, creds) => {
    loginCalls.push({ page, portal, creds });
    if (loginShouldThrow) {
      const err = loginShouldThrow;
      loginShouldThrow = null;
      throw err;
    }
    return nextLoginResult;
  })
}));

// ── credential-vault mock ─────────────────────────────────────────────────────

let nextCreds = { username: 'user@x.com', password: 'pw' };
jest.unstable_mockModule('../lib/credential-vault.js', () => ({
  getCredentials: jest.fn(() => nextCreds)
}));

// ── logger mock — silence ─────────────────────────────────────────────────────

jest.unstable_mockModule('../lib/logger.js', () => ({
  log: { info: () => {}, warn: () => {}, error: () => {}, debug: () => {} }
}));

// ── Import SUT after all mocks ────────────────────────────────────────────────

const sm = await import('../lib/session-manager.js');

beforeEach(() => {
  sm.__resetForTests();
  fakeAuthStatsContent = null;
  atomicWriteCalls.length = 0;
  launchCalls.length = 0;
  loginCalls.length = 0;
  nextLoginResult = { status: 'ok', evidence: 'shot.png' };
  loginShouldThrow = null;
  nextCreds = { username: 'user@x.com', password: 'pw' };
  nextBrowserId = 1;
});

// ── Scenarios ────────────────────────────────────────────────────────────────

describe('getSession — first call performs fresh login', () => {
  test('returns {page, browser, freshLogin:true} and records timestamp', async () => {
    const result = await sm.getSession('pracuj.pl');

    expect(result.freshLogin).toBe(true);
    expect(result.browser).toBeDefined();
    expect(result.page).toBeDefined();

    // Login called once with the creds returned by getCredentials.
    expect(loginCalls).toHaveLength(1);
    expect(loginCalls[0].portal).toBe('pracuj.pl');
    expect(loginCalls[0].creds).toEqual({ username: 'user@x.com', password: 'pw' });

    // Browser launched against the per-portal profile dir.
    expect(launchCalls).toHaveLength(1);
    expect(launchCalls[0]).toMatch(/browser-profiles\/pracuj\.pl$/);

    // auth-stats.json was written with one timestamp under the portal key.
    const statsWrite = atomicWriteCalls.find(c => c.path.includes('auth-stats.json'));
    expect(statsWrite).toBeDefined();
    const stats = JSON.parse(statsWrite.data);
    expect(stats['pracuj.pl'].logins).toHaveLength(1);
    expect(typeof stats['pracuj.pl'].logins[0]).toBe('string');
  });
});

describe('getSession — TTL cache short-circuit', () => {
  test('second call within 5 min returns cached session, no second login', async () => {
    const a = await sm.getSession('pracuj.pl');
    const b = await sm.getSession('pracuj.pl');

    expect(b.freshLogin).toBe(false);
    expect(b.browser).toBe(a.browser);
    expect(b.page).toBe(a.page);
    expect(loginCalls).toHaveLength(1);
    expect(launchCalls).toHaveLength(1);
  });
});

describe('getSession — already-logged-in (cookie still valid)', () => {
  test('loginToPortal returns "already" → freshLogin:false, no rate-limit increment', async () => {
    nextLoginResult = { status: 'already', evidence: null };
    const result = await sm.getSession('pracuj.pl');

    expect(result.freshLogin).toBe(false);
    expect(loginCalls).toHaveLength(1);

    // No fresh-login timestamp recorded for an already-logged-in result.
    const statsWrites = atomicWriteCalls.filter(c => c.path.includes('auth-stats.json'));
    expect(statsWrites).toHaveLength(0);
  });
});

describe('getSession — LoginError propagates', () => {
  test('throws LoginError verbatim when loginToPortal throws', async () => {
    loginShouldThrow = new LoginError('captcha block', {
      code: 'captcha',
      requires_human_review: true,
      screenshot: '/tmp/cap.png'
    });

    await expect(sm.getSession('pracuj.pl')).rejects.toMatchObject({
      name: 'LoginError',
      code: 'captcha',
      requires_human_review: true
    });

    // No timestamp recorded (login never succeeded).
    const statsWrites = atomicWriteCalls.filter(c => c.path.includes('auth-stats.json'));
    expect(statsWrites).toHaveLength(0);
    // Session not cached on failure.
    expect((await sm.getAuthStats())['pracuj.pl']).toBeUndefined();
  });
});

describe('getSession — non-LoginError login failure', () => {
  test('rethrows but tagged via logger; no rate-limit recorded', async () => {
    loginShouldThrow = new Error('puppeteer crashed');
    await expect(sm.getSession('pracuj.pl')).rejects.toThrow(/puppeteer crashed/);
    const statsWrites = atomicWriteCalls.filter(c => c.path.includes('auth-stats.json'));
    expect(statsWrites).toHaveLength(0);
  });
});

describe('getSession — rate limit (3 fresh logins / 24h)', () => {
  test('throws auth_rate_limited when 3 timestamps already exist within window', async () => {
    const now = Date.now();
    const within = (offsetMs) => new Date(now - offsetMs).toISOString();
    fakeAuthStatsContent = JSON.stringify({
      'pracuj.pl': { logins: [within(60_000), within(120_000), within(180_000)] }
    });

    await expect(sm.getSession('pracuj.pl')).rejects.toMatchObject({
      code: 'auth_rate_limited',
      portal: 'pracuj.pl'
    });

    // No login attempt should have happened.
    expect(loginCalls).toHaveLength(0);
  });

  test('expired timestamps (> 24h ago) are filtered before counting', async () => {
    const now = Date.now();
    const ago25h = new Date(now - 25 * 60 * 60 * 1000).toISOString();
    fakeAuthStatsContent = JSON.stringify({
      'pracuj.pl': { logins: [ago25h, ago25h, ago25h] }
    });

    // None of those count — fresh login should proceed.
    const result = await sm.getSession('pracuj.pl');
    expect(result.freshLogin).toBe(true);
    expect(loginCalls).toHaveLength(1);
  });
});

describe('releaseSession', () => {
  test('clears tracking but does NOT close the browser (shared across callers)', async () => {
    const a = await sm.getSession('pracuj.pl');
    expect(a.browser._connected).toBe(true);

    await sm.releaseSession('pracuj.pl');

    // Browser still alive (no .close() called).
    expect(a.browser._connected).toBe(true);

    // Next getSession relaunches and re-authenticates.
    const b = await sm.getSession('pracuj.pl');
    expect(launchCalls).toHaveLength(2);
    expect(loginCalls).toHaveLength(2);
    expect(b.browser).not.toBe(a.browser);
  });
});

describe('__resetForTests', () => {
  test('clears in-memory session map', async () => {
    await sm.getSession('pracuj.pl');
    expect(loginCalls).toHaveLength(1);
    sm.__resetForTests();
    await sm.getSession('pracuj.pl');
    // Fresh session post-reset → login fired again.
    expect(loginCalls).toHaveLength(2);
  });
});

describe('getSession — concurrent callers (in-flight coalescing)', () => {
  test('two simultaneous calls launch only one browser and login once', async () => {
    // Make loginToPortal block briefly so both callers race past the TTL check.
    let resolveLogin;
    const pendingLogin = new Promise(r => { resolveLogin = r; });
    const portalAuth = await import('../lib/portal-auth.js');
    portalAuth.loginToPortal.mockImplementationOnce(async (page, portal, creds) => {
      loginCalls.push({ page, portal, creds });
      await pendingLogin;
      return { status: 'ok', evidence: 'shot.png' };
    });

    const p1 = sm.getSession('pracuj.pl');
    const p2 = sm.getSession('pracuj.pl');
    // Allow both to enter and observe an empty cache + same in-flight promise.
    await new Promise(r => setImmediate(r));
    resolveLogin();
    const [r1, r2] = await Promise.all([p1, p2]);

    expect(launchCalls).toHaveLength(1);
    expect(loginCalls).toHaveLength(1);
    // Both callers receive the same session (one of them gets freshLogin:true).
    expect(r1.browser).toBe(r2.browser);
    expect(r1.page).toBe(r2.page);
  });
});

describe('getAuthStats', () => {
  test('returns the parsed auth-stats payload', async () => {
    fakeAuthStatsContent = JSON.stringify({
      'pracuj.pl': { logins: ['2026-05-05T12:00:00.000Z'] }
    });
    const stats = sm.getAuthStats();
    expect(stats['pracuj.pl'].logins).toEqual(['2026-05-05T12:00:00.000Z']);
  });

  test('returns {} when file missing', () => {
    fakeAuthStatsContent = null;
    expect(sm.getAuthStats()).toEqual({});
  });
});
