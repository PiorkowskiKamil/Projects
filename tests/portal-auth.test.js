// tests/portal-auth.test.js — unit tests for lib/portal-auth.js + helpers.
// fs is mocked via jest.unstable_mockModule so captureLoginEvidence does not
// touch disk, and atomic-write is intercepted to capture file paths.
import { jest } from '@jest/globals';

// ── fs / atomic-write mocks ───────────────────────────────────────────────────

const mkdirCalls = [];
jest.unstable_mockModule('fs', () => ({
  mkdirSync: (...args) => { mkdirCalls.push(args); },
  // unused-but-imported elsewhere stubs
  readFileSync: () => '',
  writeFileSync: () => {},
  existsSync: () => false,
  renameSync: () => {},
  unlinkSync: () => {}
}));

const atomicWriteCalls = [];
jest.unstable_mockModule('../lib/atomic-write.js', () => ({
  atomicWriteSync: (path, data) => { atomicWriteCalls.push({ path, data }); },
  atomicWriteJsonSync: (path, obj) => { atomicWriteCalls.push({ path, data: JSON.stringify(obj) }); }
}));

// Import under test AFTER mocks are registered.
const {
  LOGIN_FNS,
  LoginError,
  loginToPortal,
  humanType,
  captureLoginEvidence
} = await import('../lib/portal-auth.js');

beforeEach(() => {
  mkdirCalls.length = 0;
  atomicWriteCalls.length = 0;
});

// ── LoginError shape ──────────────────────────────────────────────────────────

describe('LoginError', () => {
  test('exposes code, requires_human_review, screenshot, domDump fields', () => {
    const err = new LoginError('boom', {
      code: 'captcha',
      requires_human_review: true,
      screenshot: '/tmp/a.png',
      domDump: '/tmp/a.html'
    });
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe('LoginError');
    expect(err.message).toBe('boom');
    expect(err.code).toBe('captcha');
    expect(err.requires_human_review).toBe(true);
    expect(err.screenshot).toBe('/tmp/a.png');
    expect(err.domDump).toBe('/tmp/a.html');
  });

  test('defaults: code=unknown, requires_human_review=false, paths=null', () => {
    const err = new LoginError('msg');
    expect(err.code).toBe('unknown');
    expect(err.requires_human_review).toBe(false);
    expect(err.screenshot).toBeNull();
    expect(err.domDump).toBeNull();
  });

  test('accepted code values cover the 4 documented categories', () => {
    for (const code of ['captcha', 'mfa', 'invalid_credentials', 'unknown']) {
      const err = new LoginError('x', { code });
      expect(err.code).toBe(code);
    }
  });
});

// ── LOGIN_FNS lookup ──────────────────────────────────────────────────────────

describe('LOGIN_FNS map', () => {
  // Each portal registers under both its short key and the canonical id used
  // by the orchestrator/server.js. Both keys must point at the same function.
  test.each([
    ['pracuj', 'pracuj.pl'],
    ['linkedin', 'linkedin.com'],
    ['justjoin', 'justjoin.it'],
    ['rocketjobs', 'rocketjobs.pl'],
    ['nofluffjobs', 'nofluffjobs.com']
  ])('%s and %s both registered as the same function', (short, canonical) => {
    expect(LOGIN_FNS.has(short)).toBe(true);
    expect(LOGIN_FNS.has(canonical)).toBe(true);
    expect(typeof LOGIN_FNS.get(short)).toBe('function');
    expect(LOGIN_FNS.get(canonical)).toBe(LOGIN_FNS.get(short));
  });
});

// ── loginToPortal dispatcher ─────────────────────────────────────────────────

describe('loginToPortal', () => {
  test('throws when portal is not registered', async () => {
    await expect(loginToPortal({}, 'unregistered-portal', {}))
      .rejects.toThrow(/No login function registered/);
  });

  test('dispatches to the registered fn and returns its result', async () => {
    const fakeFn = jest.fn(async () => ({ status: 'ok', evidence: 'screenshot.png' }));
    LOGIN_FNS.set('__test_portal__', fakeFn);
    try {
      const fakePage = { id: 'page-stub' };
      const fakeCreds = { username: 'u', password: 'p' };
      const result = await loginToPortal(fakePage, '__test_portal__', fakeCreds);
      expect(fakeFn).toHaveBeenCalledTimes(1);
      expect(fakeFn).toHaveBeenCalledWith(fakePage, fakeCreds);
      expect(result).toEqual({ status: 'ok', evidence: 'screenshot.png' });
    } finally {
      LOGIN_FNS.delete('__test_portal__');
    }
  });
});

// ── humanType ────────────────────────────────────────────────────────────────

describe('humanType', () => {
  test('calls page.type once per character with delay in [50, 150) ms', async () => {
    const calls = [];
    const page = {
      type: jest.fn(async (sel, ch, opts) => { calls.push({ sel, ch, delay: opts.delay }); })
    };
    await humanType(page, '#email', 'abc');
    expect(page.type).toHaveBeenCalledTimes(3);
    expect(calls.map(c => c.ch).join('')).toBe('abc');
    for (const { sel, delay } of calls) {
      expect(sel).toBe('#email');
      expect(delay).toBeGreaterThanOrEqual(50);
      expect(delay).toBeLessThan(150);
    }
  });

  test('empty string is a no-op', async () => {
    const page = { type: jest.fn() };
    await humanType(page, '#x', '');
    expect(page.type).not.toHaveBeenCalled();
  });
});

// ── captureLoginEvidence ──────────────────────────────────────────────────────

describe('captureLoginEvidence', () => {
  function makePage() {
    return {
      screenshot: jest.fn(async () => {}),
      content: jest.fn(async () => '<html><body>ok</body></html>'),
      evaluate: jest.fn(async () => ({ url: 'https://x', title: 't', buttons: [], submits: [], inputs: [] }))
    };
  }

  test('writes screenshot + html + json with the expected filename pattern', async () => {
    const page = makePage();
    const result = await captureLoginEvidence(page, 'pracuj', 'cloudflare-interstitial');

    expect(page.screenshot).toHaveBeenCalledTimes(1);
    const screenshotArg = page.screenshot.mock.calls[0][0];
    expect(screenshotArg.path).toMatch(/pracuj-login-cloudflare-interstitial-\d+\.png$/);
    expect(screenshotArg.fullPage).toBe(true);

    // 2 atomic-write calls: html + json
    expect(atomicWriteCalls).toHaveLength(2);
    const [htmlCall, jsonCall] = atomicWriteCalls;
    expect(htmlCall.path).toMatch(/pracuj-login-cloudflare-interstitial-\d+\.html$/);
    expect(jsonCall.path).toMatch(/pracuj-login-cloudflare-interstitial-\d+\.json$/);

    expect(result.screenshot).toMatch(/\.png$/);
    expect(result.html).toMatch(/\.html$/);
    expect(result.json).toMatch(/\.json$/);
  });

  test('mkdir is called for the errors directory', async () => {
    const page = makePage();
    await captureLoginEvidence(page, 'pracuj', 'x');
    expect(mkdirCalls.length).toBeGreaterThan(0);
    const [path, opts] = mkdirCalls[0];
    expect(path).toMatch(/data\/errors$/);
    expect(opts).toEqual({ recursive: true });
  });

  test('sanitises the stage tag for filenames', async () => {
    const page = makePage();
    await captureLoginEvidence(page, 'pracuj', 'weird stage/with bad chars!');
    const screenshotArg = page.screenshot.mock.calls[0][0];
    // Just the basename should contain only [a-zA-Z0-9_-] (plus the '.png').
    const base = screenshotArg.path.split('/').pop();
    expect(base).toMatch(/^[a-zA-Z0-9_-]+\.png$/);
  });

  test('survives screenshot failure — still writes html + json', async () => {
    const page = makePage();
    page.screenshot = jest.fn(async () => { throw new Error('screenshot crashed'); });
    const result = await captureLoginEvidence(page, 'pracuj', 'x');
    expect(result.screenshot).toBeNull();
    expect(result.html).toMatch(/\.html$/);
    expect(result.json).toMatch(/\.json$/);
  });
});
