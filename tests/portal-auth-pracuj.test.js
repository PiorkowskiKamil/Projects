// tests/portal-auth-pracuj.test.js — scenario tests for lib/portal-auth/pracuj.js.
// Puppeteer page is mocked. fs + atomic-write are mocked so the failure-path
// "evidence on disk" assertions can run without touching the filesystem.
import { jest } from '@jest/globals';

// ── fs / atomic-write mocks (must be registered BEFORE importing the SUT) ────

const mkdirCalls = [];
jest.unstable_mockModule('fs', () => ({
  mkdirSync: (...args) => { mkdirCalls.push(args); },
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

const { loginPracuj } = await import('../lib/portal-auth/pracuj.js');
const { LoginError } = await import('../lib/portal-auth/_helpers.js');

beforeEach(() => {
  mkdirCalls.length = 0;
  atomicWriteCalls.length = 0;
});

// ── Mock page builder ─────────────────────────────────────────────────────────
//
// Ergonomic page mock that lets each test customise:
//   - title()           — used by Cloudflare detection
//   - currentUrl        — used by isLoggedInOnProfile + detectPostSubmitState
//   - evaluateImpl      — handles all page.evaluate() bodies
//   - hasLoginForm      — whether email/password/submit selectors are present
//
// A fast `clock` lets the post-submit polling loop terminate without real waits.

function makeMockPage(opts = {}) {
  const state = {
    title: opts.title || 'pracuj.pl - Twoje konto',
    url: opts.url || 'https://www.pracuj.pl/profil',
    evaluateImpl: opts.evaluateImpl || (() => null),
    hasLoginForm: opts.hasLoginForm !== false,
    onSubmit: opts.onSubmit || (() => {})
  };

  const page = {
    state,
    title: jest.fn(async () => state.title),
    url: jest.fn(() => state.url),
    goto: jest.fn(async (newUrl) => {
      // Simulate the navigation: profile vs login lands on different URLs.
      if (newUrl.includes('login.pracuj.pl')) state.url = newUrl;
      else if (newUrl.includes('/profil')) state.url = newUrl;
      return null;
    }),
    evaluate: jest.fn(async (fn) => state.evaluateImpl(fn.toString())),
    $: jest.fn(async (sel) => {
      if (!state.hasLoginForm) return null;
      if (sel.includes('email') || sel.includes('password') || sel.includes('submit')) {
        return { _tag: sel };
      }
      return null;
    }),
    click: jest.fn(async (sel) => {
      if (sel.includes('submit')) state.onSubmit(state);
    }),
    type: jest.fn(async () => {}),
    screenshot: jest.fn(async () => {}),
    content: jest.fn(async () => '<html></html>')
  };

  return page;
}

// Default evaluate handler: no-op except for the inventory dump (returns
// minimal structure so JSON.stringify never blows up).
function defaultEvaluate(src) {
  if (src.includes('innerText') && src.includes('wyloguj')) return false;
  if (src.includes('checking your browser')) return false;
  if (src.includes('nieprawidłowy')) return null;
  if (src.includes('summarize')) {
    return { url: 'mock', title: 'mock', buttons: [], submits: [], inputs: [] };
  }
  return null;
}

// Helper to count failure-path artifacts written for a given stage.
function evidenceFor(stage) {
  return atomicWriteCalls.filter(c => c.path.includes(`pracuj-login-${stage}`));
}

// ── Scenarios ────────────────────────────────────────────────────────────────

describe('loginPracuj — already-logged-in short-circuit', () => {
  test('returns {status:"already"} without filling the form', async () => {
    const page = makeMockPage({
      url: 'https://www.pracuj.pl/profil',
      evaluateImpl: (src) => {
        if (src.includes('summarize')) return { url: 'x', title: 'x', buttons: [], submits: [], inputs: [] };
        // logged-in marker check returns true
        if (src.includes('wyloguj')) return true;
        return null;
      }
    });

    const result = await loginPracuj(page, { username: 'u@x.com', password: 'pw' });

    expect(result.status).toBe('already');
    // No form interaction
    expect(page.type).not.toHaveBeenCalled();
    expect(page.click).not.toHaveBeenCalled();
    // Only the profile navigation, no login URL navigation
    const navUrls = page.goto.mock.calls.map(c => c[0]);
    expect(navUrls).toEqual(['https://www.pracuj.pl/profil']);
  });
});

describe('loginPracuj — Cloudflare interstitial', () => {
  test('throws LoginError(captcha) and writes evidence (screenshot + html + json)', async () => {
    const page = makeMockPage({
      title: 'Just a moment...',
      url: 'https://login.pracuj.pl/',
      evaluateImpl: defaultEvaluate
    });

    await expect(loginPracuj(page, { username: 'u@x.com', password: 'pw' })).rejects.toMatchObject({
      name: 'LoginError',
      code: 'captcha',
      requires_human_review: true
    });

    expect(page.screenshot).toHaveBeenCalled();
    const stageWrites = evidenceFor('cloudflare-interstitial');
    // html + json for this stage
    expect(stageWrites.length).toBe(2);
    expect(stageWrites.some(w => w.path.endsWith('.html'))).toBe(true);
    expect(stageWrites.some(w => w.path.endsWith('.json'))).toBe(true);
  });
});

describe('loginPracuj — invalid credentials', () => {
  test('throws LoginError(invalid_credentials) after submit and writes evidence', async () => {
    const page = makeMockPage({
      title: 'Logowanie',
      url: 'https://login.pracuj.pl/',
      evaluateImpl: (src) => {
        if (src.includes('summarize')) return { url: 'x', title: 'x', buttons: [], submits: [], inputs: [] };
        // not logged in
        if (src.includes('wyloguj')) return false;
        // not cloudflare
        if (src.includes('checking your browser')) return false;
        // invalid-credentials detection — finds the polish error string
        if (src.includes('nieprawidłowy')) return 'nieprawidłowy adres e-mail lub hasło';
        return null;
      },
      onSubmit: (state) => {
        // Stay on login URL — triggers the invalid-credentials branch
        state.url = 'https://login.pracuj.pl/?error=1';
      }
    });

    await expect(loginPracuj(page, { username: 'u@x.com', password: 'badpw' })).rejects.toMatchObject({
      name: 'LoginError',
      code: 'invalid_credentials',
      requires_human_review: false
    });

    expect(page.type).toHaveBeenCalled();
    const stageWrites = evidenceFor('invalid-credentials');
    expect(stageWrites.length).toBe(2);
    expect(stageWrites.some(w => w.path.endsWith('.html'))).toBe(true);
    expect(stageWrites.some(w => w.path.endsWith('.json'))).toBe(true);
  });
});

describe('loginPracuj — successful login', () => {
  test('returns {status:"ok"} after submit redirects off the login host', async () => {
    const page = makeMockPage({
      title: 'Logowanie',
      url: 'https://login.pracuj.pl/',
      evaluateImpl: (src) => {
        if (src.includes('summarize')) return { url: 'x', title: 'x', buttons: [], submits: [], inputs: [] };
        if (src.includes('wyloguj')) return false;
        if (src.includes('checking your browser')) return false;
        if (src.includes('nieprawidłowy')) return null;
        return null;
      },
      onSubmit: (state) => {
        // Successful redirect — URL leaves login host
        state.url = 'https://www.pracuj.pl/profil';
      }
    });

    const result = await loginPracuj(page, { username: 'u@x.com', password: 'goodpw' });
    expect(result.status).toBe('ok');
    expect(result.evidence).toMatch(/pracuj-login-success-\d+\.png$/);
    // Form was filled
    expect(page.type).toHaveBeenCalled();
  });
});

describe('loginPracuj — no credentials', () => {
  test('throws LoginError(invalid_credentials) when creds are missing', async () => {
    const page = makeMockPage();
    await expect(loginPracuj(page, null)).rejects.toMatchObject({
      name: 'LoginError',
      code: 'invalid_credentials'
    });
  });
});

// Defensive: ensure the LoginError class is the actual class, not just a string match.
describe('loginPracuj — error type', () => {
  test('thrown error is an instance of LoginError', async () => {
    const page = makeMockPage({
      title: 'Just a moment...',
      url: 'https://login.pracuj.pl/',
      evaluateImpl: defaultEvaluate
    });
    let caught;
    try { await loginPracuj(page, { username: 'u', password: 'p' }); }
    catch (e) { caught = e; }
    expect(caught).toBeInstanceOf(LoginError);
  });
});
