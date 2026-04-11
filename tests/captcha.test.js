import { detectCaptchaFromDom } from './captcha-logic.js';

// ── reCAPTCHA v3 ──────────────────────────────────────────────────────────────

describe('detectCaptcha — recaptcha_v3', () => {
  test('returns recaptcha_v3 when script src contains recaptcha/api.js and render=', () => {
    const dom = {
      scripts: ['https://www.google.com/recaptcha/api.js?render=6Lc_site_key'],
    };
    expect(detectCaptchaFromDom(dom)).toBe('recaptcha_v3');
  });

  test('returns recaptcha_v3 when g-recaptcha widget has data-size=invisible', () => {
    const dom = {
      elements: [{
        classes: ['g-recaptcha'],
        attrs: { 'data-sitekey': 'abc123', 'data-size': 'invisible' },
      }],
    };
    expect(detectCaptchaFromDom(dom)).toBe('recaptcha_v3');
  });

  test('recaptcha/api.js without render= does NOT trigger v3', () => {
    // Bare api.js without render= is v2 loader — should fall through to other checks
    const dom = {
      scripts: ['https://www.google.com/recaptcha/api.js'],
    };
    expect(detectCaptchaFromDom(dom)).toBeNull();
  });

  test('v3 script takes priority over other signals', () => {
    const dom = {
      scripts: ['https://www.google.com/recaptcha/api.js?render=sitekey'],
      iframes: [{ src: 'https://www.google.com/recaptcha/api2/bframe' }],
    };
    expect(detectCaptchaFromDom(dom)).toBe('recaptcha_v3');
  });
});

// ── reCAPTCHA v2 ──────────────────────────────────────────────────────────────

describe('detectCaptcha — recaptcha_v2', () => {
  test('returns recaptcha_v2 when recaptcha/api2 iframe is present', () => {
    const dom = {
      iframes: [{ src: 'https://www.google.com/recaptcha/api2/anchor?ar=1' }],
    };
    expect(detectCaptchaFromDom(dom)).toBe('recaptcha_v2');
  });

  test('returns recaptcha_v2 when bframe recaptcha iframe is present', () => {
    const dom = {
      iframes: [{ src: 'https://www.google.com/recaptcha/enterprise/bframe' }],
    };
    expect(detectCaptchaFromDom(dom)).toBe('recaptcha_v2');
  });

  test('returns recaptcha_v2 when g-recaptcha widget with sitekey is present', () => {
    const dom = {
      elements: [{
        classes: ['g-recaptcha'],
        attrs: { 'data-sitekey': 'abc123' },
      }],
    };
    expect(detectCaptchaFromDom(dom)).toBe('recaptcha_v2');
  });

  test('returns recaptcha_v2 when g-recaptcha widget has no data-size', () => {
    const dom = {
      elements: [{
        classes: ['g-recaptcha'],
        attrs: { 'data-sitekey': 'xyz', 'data-size': '' },
      }],
    };
    expect(detectCaptchaFromDom(dom)).toBe('recaptcha_v2');
  });
});

// ── hCaptcha invisible ────────────────────────────────────────────────────────

describe('detectCaptcha — hcaptcha_invisible', () => {
  test('returns hcaptcha_invisible when h-captcha widget has data-size=invisible', () => {
    const dom = {
      elements: [{
        classes: ['h-captcha'],
        attrs: { 'data-sitekey': 'abc', 'data-size': 'invisible' },
      }],
    };
    expect(detectCaptchaFromDom(dom)).toBe('hcaptcha_invisible');
  });

  test('returns hcaptcha_invisible when hcaptcha.com iframe title contains "widget"', () => {
    const dom = {
      iframes: [{ src: 'https://newassets.hcaptcha.com/captcha/v1/...', title: 'Main content of the hCaptcha Widget' }],
    };
    expect(detectCaptchaFromDom(dom)).toBe('hcaptcha_invisible');
  });
});

// ── hCaptcha interactive ──────────────────────────────────────────────────────

describe('detectCaptcha — hcaptcha_interactive', () => {
  test('returns hcaptcha_interactive when hcaptcha iframe has non-widget title', () => {
    const dom = {
      iframes: [{ src: 'https://newassets.hcaptcha.com/captcha/v1/...', title: 'hCaptcha checkbox' }],
    };
    expect(detectCaptchaFromDom(dom)).toBe('hcaptcha_interactive');
  });

  test('returns hcaptcha_interactive when h-captcha widget has no size attribute', () => {
    const dom = {
      elements: [{
        classes: ['h-captcha'],
        attrs: { 'data-sitekey': 'abc' },
      }],
    };
    expect(detectCaptchaFromDom(dom)).toBe('hcaptcha_interactive');
  });

  test('returns hcaptcha_interactive when data-hcaptcha-widget-id element is present', () => {
    const dom = {
      elements: [{
        attrs: { 'data-hcaptcha-widget-id': 'widget_1' },
      }],
    };
    expect(detectCaptchaFromDom(dom)).toBe('hcaptcha_interactive');
  });
});

// ── generic fallback ──────────────────────────────────────────────────────────

describe('detectCaptcha — generic', () => {
  test('returns generic when #captcha element is present', () => {
    const dom = {
      elements: [{ id: 'captcha', attrs: {} }],
    };
    expect(detectCaptchaFromDom(dom)).toBe('generic');
  });

  test('returns generic when [data-captcha] element is present', () => {
    const dom = {
      elements: [{ attrs: { 'data-captcha': 'true' } }],
    };
    expect(detectCaptchaFromDom(dom)).toBe('generic');
  });

  test('returns generic on "security verification" body text', () => {
    const dom = { bodyText: 'Please complete the security verification to continue.' };
    expect(detectCaptchaFromDom(dom)).toBe('generic');
  });

  test('returns generic on "prove you\'re not a robot" body text', () => {
    const dom = { bodyText: "Please prove you're not a robot to continue." };
    expect(detectCaptchaFromDom(dom)).toBe('generic');
  });

  test('returns generic on Polish text "weryfikacja bezpieczeństwa"', () => {
    // Pattern in base-browser.js checks for the nominative form exactly
    const dom = { bodyText: 'Wymagana weryfikacja bezpieczeństwa przed kontynuowaniem.' };
    expect(detectCaptchaFromDom(dom)).toBe('generic');
  });

  test('returns generic on "complete the captcha" body text', () => {
    const dom = { bodyText: 'Please complete the captcha to access this page.' };
    expect(detectCaptchaFromDom(dom)).toBe('generic');
  });

  test('body text matching is case-insensitive', () => {
    const dom = { bodyText: 'SECURITY VERIFICATION required.' };
    expect(detectCaptchaFromDom(dom)).toBe('generic');
  });
});

// ── null — no CAPTCHA ─────────────────────────────────────────────────────────

describe('detectCaptcha — null (no CAPTCHA)', () => {
  test('returns null for empty DOM', () => {
    expect(detectCaptchaFromDom({})).toBeNull();
  });

  test('returns null for normal page with no CAPTCHA signals', () => {
    const dom = {
      scripts: ['https://www.googletagmanager.com/gtag/js', '/app.js'],
      bodyText: 'Welcome to our job board. Browse listings below.',
    };
    expect(detectCaptchaFromDom(dom)).toBeNull();
  });

  test('returns null when recaptcha script is present without render= param', () => {
    const dom = {
      scripts: ['https://www.google.com/recaptcha/api.js'],
    };
    expect(detectCaptchaFromDom(dom)).toBeNull();
  });

  test('returns null when body mentions "captcha" only as part of unrelated text', () => {
    // "captcha" alone does not trigger generic — requires specific phrase
    const dom = { bodyText: 'Our anti-bot captcha library is open source.' };
    // "complete the captcha" is the trigger — just "captcha" alone doesn't match
    expect(detectCaptchaFromDom(dom)).toBeNull();
  });
});
