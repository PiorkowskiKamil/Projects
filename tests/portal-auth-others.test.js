// tests/portal-auth-others.test.js — smoke tests for the 4 non-pracuj portal
// login modules (linkedin, justjoin, rocketjobs, nofluffjobs).
//
// Each portal's login fn is exercised through 4 scenarios:
//   1. Missing credentials → LoginError(invalid_credentials)
//   2. Already-logged-in marker present → returns { status: 'already' }
//   3. Pre-submit captcha/checkpoint → LoginError(captcha) + evidence
//   4. Successful login (URL leaves login host) → returns { status: 'ok' }
//
// Deeper behaviour coverage lives in tests/portal-auth-pracuj.test.js, which
// is the canonical reference for the pattern. These 4 modules mirror its
// shape, so smoke coverage here is enough until each portal has been soaked
// with real DOM fixtures and the selectors verified against live markup.
import { jest } from '@jest/globals';

// ── fs / atomic-write mocks ───────────────────────────────────────────────────

jest.unstable_mockModule('fs', () => ({
  mkdirSync: () => {},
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

const { loginLinkedin } = await import('../lib/portal-auth/linkedin.js');
const { loginJustjoin } = await import('../lib/portal-auth/justjoin.js');
const { loginRocketjobs } = await import('../lib/portal-auth/rocketjobs.js');
const { loginNofluffjobs } = await import('../lib/portal-auth/nofluffjobs.js');
const { LoginError } = await import('../lib/portal-auth/_helpers.js');

beforeEach(() => { atomicWriteCalls.length = 0; });

// ── Per-portal config ─────────────────────────────────────────────────────────

const PORTALS = [
  {
    name: 'linkedin',
    fn: loginLinkedin,
    profileUrl: 'https://www.linkedin.com/feed/',
    loginUrl: 'https://www.linkedin.com/login',
    successUrl: 'https://www.linkedin.com/feed/',
    captchaUrl: 'https://www.linkedin.com/checkpoint/challenge/123',
    captchaCode: 'captcha',
    loggedInMarker: '.global-nav__me'
  },
  {
    name: 'justjoin',
    fn: loginJustjoin,
    profileUrl: 'https://justjoin.it/account/profile',
    loginUrl: 'https://justjoin.it/login',
    successUrl: 'https://justjoin.it/account/profile',
    captchaTitle: 'Just a moment...',
    captchaCode: 'captcha',
    loggedInMarker: '[data-test="user-menu"]'
  },
  {
    name: 'rocketjobs',
    fn: loginRocketjobs,
    profileUrl: 'https://rocketjobs.pl/account/profile',
    loginUrl: 'https://rocketjobs.pl/login',
    successUrl: 'https://rocketjobs.pl/account/profile',
    captchaTitle: 'Just a moment...',
    captchaCode: 'captcha',
    loggedInMarker: '[data-test="user-menu"]'
  },
  {
    name: 'nofluffjobs',
    fn: loginNofluffjobs,
    profileUrl: 'https://nofluffjobs.com/profile',
    loginUrl: 'https://nofluffjobs.com/login',
    successUrl: 'https://nofluffjobs.com/profile',
    captchaTitle: 'Just a moment...',
    captchaCode: 'captcha',
    loggedInMarker: '[data-test="user-menu"]'
  }
];

// ── Mock page builder ─────────────────────────────────────────────────────────

function makeMockPage({ title = 'login', url, loggedInMarker, evaluateImpl, onSubmit }) {
  const state = {
    title,
    url,
    loggedInMarker,
    evaluateImpl: evaluateImpl || (() => null),
    onSubmit: onSubmit || (() => {})
  };
  return {
    state,
    title: jest.fn(async () => state.title),
    url: jest.fn(() => state.url),
    goto: jest.fn(async (newUrl) => { state.url = newUrl; }),
    evaluate: jest.fn(async (fn) => state.evaluateImpl(fn.toString(), state)),
    $: jest.fn(async (sel) => {
      // Login form selectors always present unless test overrides
      if (sel.includes('email') || sel.includes('username') ||
          sel.includes('password') || sel.includes('submit')) {
        return { _tag: sel };
      }
      return null;
    }),
    click: jest.fn(async (sel) => { if (sel.includes('submit')) state.onSubmit(state); }),
    type: jest.fn(async () => {}),
    screenshot: jest.fn(async () => {}),
    content: jest.fn(async () => '<html></html>')
  };
}

// Default evaluate handler — returns "no marker, no error, minimal inventory".
function neutralEvaluate(src) {
  if (src.includes('summarize')) {
    return { url: 'mock', title: 'mock', buttons: [], submits: [], inputs: [] };
  }
  return null;
}

// ── Scenarios ────────────────────────────────────────────────────────────────

describe.each(PORTALS)('login$name', (cfg) => {
  test('rejects LoginError(invalid_credentials) when creds missing', async () => {
    const page = makeMockPage({ url: cfg.profileUrl });
    await expect(cfg.fn(page, null)).rejects.toMatchObject({
      name: 'LoginError',
      code: 'invalid_credentials'
    });
  });

  test('returns {status:"already"} when logged-in marker is present on profile', async () => {
    const page = makeMockPage({
      url: cfg.profileUrl,
      evaluateImpl: (src) => {
        if (src.includes('summarize')) return { url: 'x', title: 'x', buttons: [], submits: [], inputs: [] };
        // Logged-in DOM check returns true (any querySelector hit OR text-based match).
        return true;
      }
    });
    const result = await cfg.fn(page, { username: 'u@x.com', password: 'pw' });
    expect(result.status).toBe('already');
    expect(page.type).not.toHaveBeenCalled();
  });

  test('returns {status:"ok"} when post-submit URL leaves login host', async () => {
    const page = makeMockPage({
      title: 'login',
      url: cfg.loginUrl,
      evaluateImpl: (src, state) => {
        if (src.includes('summarize')) return { url: state.url, title: state.title, buttons: [], submits: [], inputs: [] };
        return null; // no captcha, no logged-in marker, no error message
      },
      onSubmit: (state) => { state.url = cfg.successUrl; }
    });
    const result = await cfg.fn(page, { username: 'u@x.com', password: 'goodpw' });
    expect(result.status).toBe('ok');
    expect(result.evidence).toMatch(new RegExp(`${cfg.name}-login-success-\\d+\\.png$`));
    expect(page.type).toHaveBeenCalled();
  });

  test('throws LoginError on pre-submit captcha/checkpoint with evidence on disk', async () => {
    const page = makeMockPage({
      title: cfg.captchaTitle || 'login',
      url: cfg.loginUrl,
      evaluateImpl: (src) => {
        if (src.includes('summarize')) return { url: 'x', title: 'x', buttons: [], submits: [], inputs: [] };
        // Cloudflare (justjoin/rocket/nofluff) or LinkedIn checkpoint text-scan
        // branch returns true. Each portal's interstitial/checkpoint detector
        // looks for a different substring in the eval body source.
        if (src.includes('checking your browser') ||
            src.includes('verification code')) return true;
        return null;
      }
    });
    let caught;
    try { await cfg.fn(page, { username: 'u@x.com', password: 'pw' }); }
    catch (e) { caught = e; }
    expect(caught).toBeInstanceOf(LoginError);
    expect(caught.code).toBe(cfg.captchaCode);
    expect(caught.requires_human_review).toBe(true);
    // Evidence written for this portal — matches portal-prefixed filename.
    const evidenceWrites = atomicWriteCalls.filter(c => c.path.includes(`${cfg.name}-login-`));
    expect(evidenceWrites.length).toBeGreaterThan(0);
  });
});
