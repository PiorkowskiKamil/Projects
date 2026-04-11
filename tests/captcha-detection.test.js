import { detectCaptchaWithMeta } from './captcha-detect-logic.js';

// ── type field ────────────────────────────────────────────────────────────────

describe('detectCaptchaWithMeta — type', () => {
  test('no CAPTCHA → type: "none"', () => {
    expect(detectCaptchaWithMeta({}).type).toBe('none');
  });

  test('reCAPTCHA v2 visible widget → type: "recaptcha-v2"', () => {
    const dom = {
      elements: [{ classes: ['g-recaptcha'], attrs: { 'data-sitekey': 'abc' } }],
    };
    expect(detectCaptchaWithMeta(dom).type).toBe('recaptcha-v2');
  });

  test('reCAPTCHA v2 invisible widget (data-size=invisible) → type: "recaptcha-v2-invisible"', () => {
    const dom = {
      elements: [{ classes: ['g-recaptcha'], attrs: { 'data-sitekey': 'abc', 'data-size': 'invisible' } }],
    };
    expect(detectCaptchaWithMeta(dom).type).toBe('recaptcha-v2-invisible');
  });

  test('reCAPTCHA v3 script (render= param) → type: "recaptcha-v3"', () => {
    const dom = {
      scripts: ['https://www.google.com/recaptcha/api.js?render=site_key'],
    };
    expect(detectCaptchaWithMeta(dom).type).toBe('recaptcha-v3');
  });

  test('reCAPTCHA api2 iframe (triggered challenge) → type: "recaptcha-v2"', () => {
    const dom = {
      iframes: [{ src: 'https://www.google.com/recaptcha/api2/anchor' }],
    };
    expect(detectCaptchaWithMeta(dom).type).toBe('recaptcha-v2');
  });

  test('hCaptcha visible widget (no data-size) → type: "hcaptcha"', () => {
    const dom = {
      elements: [{ classes: ['h-captcha'], attrs: { 'data-sitekey': 'abc' } }],
    };
    expect(detectCaptchaWithMeta(dom).type).toBe('hcaptcha');
  });

  test('hCaptcha invisible widget (data-size=invisible) → type: "hcaptcha-invisible"', () => {
    const dom = {
      elements: [{ classes: ['h-captcha'], attrs: { 'data-sitekey': 'abc', 'data-size': 'invisible' } }],
    };
    expect(detectCaptchaWithMeta(dom).type).toBe('hcaptcha-invisible');
  });

  test('hCaptcha iframe with "widget" title (not "checkbox") → type: "hcaptcha-invisible"', () => {
    const dom = {
      iframes: [{ src: 'https://newassets.hcaptcha.com/captcha/v1/...', title: 'hCaptcha Widget content' }],
    };
    expect(detectCaptchaWithMeta(dom).type).toBe('hcaptcha-invisible');
  });

  test('hCaptcha iframe with "checkbox" title → type: "hcaptcha"', () => {
    const dom = {
      iframes: [{ src: 'https://newassets.hcaptcha.com/captcha/v1/...', title: 'hCaptcha checkbox' }],
    };
    expect(detectCaptchaWithMeta(dom).type).toBe('hcaptcha');
  });

  test('generic #captcha element → type: "generic"', () => {
    const dom = {
      elements: [{ id: 'captcha', attrs: {} }],
    };
    expect(detectCaptchaWithMeta(dom).type).toBe('generic');
  });

  test('security verification text → type: "generic"', () => {
    const dom = { bodyText: 'Please complete the security verification.' };
    expect(detectCaptchaWithMeta(dom).type).toBe('generic');
  });
});

// ── requiresHuman field ───────────────────────────────────────────────────────

describe('detectCaptchaWithMeta — requiresHuman', () => {
  test('no CAPTCHA → requiresHuman: false', () => {
    expect(detectCaptchaWithMeta({}).requiresHuman).toBe(false);
  });

  test('reCAPTCHA v2 visible → requiresHuman: true', () => {
    const dom = {
      elements: [{ classes: ['g-recaptcha'], attrs: { 'data-sitekey': 'abc' } }],
    };
    expect(detectCaptchaWithMeta(dom).requiresHuman).toBe(true);
  });

  test('reCAPTCHA v2 invisible → requiresHuman: false', () => {
    const dom = {
      elements: [{ classes: ['g-recaptcha'], attrs: { 'data-sitekey': 'abc', 'data-size': 'invisible' } }],
    };
    expect(detectCaptchaWithMeta(dom).requiresHuman).toBe(false);
  });

  test('reCAPTCHA v3 (script) → requiresHuman: false', () => {
    const dom = {
      scripts: ['https://www.google.com/recaptcha/api.js?render=sitekey'],
    };
    expect(detectCaptchaWithMeta(dom).requiresHuman).toBe(false);
  });

  test('reCAPTCHA api2 iframe (triggered v2 challenge) → requiresHuman: true', () => {
    const dom = {
      iframes: [{ src: 'https://www.google.com/recaptcha/api2/bframe' }],
    };
    expect(detectCaptchaWithMeta(dom).requiresHuman).toBe(true);
  });

  test('hCaptcha visible → requiresHuman: true', () => {
    const dom = {
      elements: [{ classes: ['h-captcha'], attrs: { 'data-sitekey': 'abc' } }],
    };
    expect(detectCaptchaWithMeta(dom).requiresHuman).toBe(true);
  });

  test('hCaptcha invisible → requiresHuman: false', () => {
    const dom = {
      elements: [{ classes: ['h-captcha'], attrs: { 'data-sitekey': 'abc', 'data-size': 'invisible' } }],
    };
    expect(detectCaptchaWithMeta(dom).requiresHuman).toBe(false);
  });

  test('generic CAPTCHA element → requiresHuman: true', () => {
    const dom = {
      elements: [{ id: 'captcha', attrs: {} }],
    };
    expect(detectCaptchaWithMeta(dom).requiresHuman).toBe(true);
  });

  test('normal page without CAPTCHA → requiresHuman: false', () => {
    const dom = {
      scripts: ['/app.js'],
      bodyText: 'Welcome to the job board.',
    };
    expect(detectCaptchaWithMeta(dom).requiresHuman).toBe(false);
  });
});

// ── v2 vs v3 disambiguation ───────────────────────────────────────────────────

describe('detectCaptchaWithMeta — v2 vs v3 disambiguation', () => {
  test('v3 script alone (no widget) → recaptcha-v3, not v2', () => {
    const dom = {
      scripts: ['https://www.google.com/recaptcha/api.js?render=abc123'],
    };
    const result = detectCaptchaWithMeta(dom);
    expect(result.type).toBe('recaptcha-v3');
    expect(result.requiresHuman).toBe(false);
  });

  test('api.js without render= does NOT trigger v3', () => {
    const dom = {
      scripts: ['https://www.google.com/recaptcha/api.js'],
    };
    expect(detectCaptchaWithMeta(dom).type).toBe('none');
  });

  test('v2 widget takes priority over v3 script', () => {
    // If both a v2 widget and v3 script are present, widget match fires first
    const dom = {
      scripts: ['https://www.google.com/recaptcha/api.js?render=abc'],
      elements: [{ classes: ['g-recaptcha'], attrs: { 'data-sitekey': 'abc' } }],
    };
    expect(detectCaptchaWithMeta(dom).type).toBe('recaptcha-v2');
  });
});
