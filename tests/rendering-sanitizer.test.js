// tests/rendering-sanitizer.test.js
import { existsSync, statSync, readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { SANITIZE_CONFIG, sanitizeHTML } from './sanitize-logic.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DOMPURIFY_PATH = join(__dirname, '..', 'js', 'vendor', 'dompurify-3.4.0.min.js');

// ── DOMPurify vendored build integrity ───────────────────────────────────────

describe('DOMPurify vendored build', () => {
  test('js/vendor/dompurify-3.4.0.min.js exists', () => {
    expect(existsSync(DOMPURIFY_PATH)).toBe(true);
  });

  test('is between 10 KB and 50 KB (sanity — 3.4.0 is ~23 KB)', () => {
    const size = statSync(DOMPURIFY_PATH).size;
    expect(size).toBeGreaterThan(10 * 1024);
    expect(size).toBeLessThan(50 * 1024);
  });

  test('carries the DOMPurify 3.4.0 license banner', () => {
    const head = readFileSync(DOMPURIFY_PATH, 'utf-8').slice(0, 400);
    expect(head).toMatch(/DOMPurify 3\.4\.0/);
    expect(head).toMatch(/Cure53/);
  });
});

// ── SANITIZE_CONFIG shape ────────────────────────────────────────────────────

describe('SANITIZE_CONFIG', () => {
  const DANGEROUS_TAGS = ['script', 'style', 'iframe', 'form', 'object', 'embed', 'svg', 'math', 'input', 'link', 'meta', 'base'];
  const DANGEROUS_ATTRS = ['onerror', 'onload', 'onclick', 'onmouseover', 'srcdoc', 'formaction', 'xlink:href'];

  test('allowlist contains only safe inline/content tags', () => {
    for (const tag of DANGEROUS_TAGS) {
      expect(SANITIZE_CONFIG.ALLOWED_TAGS).not.toContain(tag);
    }
  });

  test('attribute allowlist contains only link attrs (href/target/rel)', () => {
    expect(SANITIZE_CONFIG.ALLOWED_ATTR).toEqual(['href', 'target', 'rel']);
    for (const attr of DANGEROUS_ATTRS) {
      expect(SANITIZE_CONFIG.ALLOWED_ATTR).not.toContain(attr);
    }
  });

  test('ALLOWED_URI_REGEXP accepts http/https/anchor/relative URLs', () => {
    const re = SANITIZE_CONFIG.ALLOWED_URI_REGEXP;
    expect(re.test('http://example.com')).toBe(true);
    expect(re.test('https://example.com/page')).toBe(true);
    expect(re.test('#anchor')).toBe(true);
    expect(re.test('/relative/path')).toBe(true);
  });

  test('ALLOWED_URI_REGEXP rejects javascript: / data: / vbscript: URIs', () => {
    const re = SANITIZE_CONFIG.ALLOWED_URI_REGEXP;
    expect(re.test('javascript:alert(1)')).toBe(false);
    expect(re.test('JaVaScRiPt:alert(1)')).toBe(false);
    expect(re.test('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(re.test('vbscript:msgbox(1)')).toBe(false);
    expect(re.test('file:///etc/passwd')).toBe(false);
  });
});

// ── Dispatch wiring ──────────────────────────────────────────────────────────

describe('sanitizeHTML dispatcher', () => {
  test('empty input returns the "no description" fallback', () => {
    expect(sanitizeHTML('')).toBe('<em class="desc-empty">No description available</em>');
    expect(sanitizeHTML(null)).toBe('<em class="desc-empty">No description available</em>');
  });

  test('when DOMPurify is absent, falls back to escaped plain text', () => {
    const out = sanitizeHTML('<script>alert(1)</script><p>ok</p>', { DOMPurify: null });
    expect(out).not.toContain('<script>');
    expect(out).toContain('&lt;script&gt;');
    expect(out).toContain('&lt;p&gt;');
  });

  test('when DOMPurify is present, delegates sanitize() with SANITIZE_CONFIG', () => {
    const captured = { calls: [] };
    const stubDOMPurify = {
      sanitize(html, config) {
        captured.calls.push({ html, config });
        return 'STUB_RESULT';
      }
    };
    const out = sanitizeHTML('<p>hi</p>', { DOMPurify: stubDOMPurify });
    expect(out).toBe('STUB_RESULT');
    expect(captured.calls).toHaveLength(1);
    expect(captured.calls[0].html).toBe('<p>hi</p>');
    expect(captured.calls[0].config).toBe(SANITIZE_CONFIG);
  });

  test('when native Sanitizer is available, short-circuits before DOMPurify', () => {
    const captured = { calls: [] };
    const stubDOMPurify = {
      sanitize(html, config) {
        captured.calls.push({ html, config });
        return 'WRONG_PATH';
      }
    };
    const out = sanitizeHTML('<p>hi</p>', { DOMPurify: stubDOMPurify, hasNativeSanitizer: true });
    expect(captured.calls).toHaveLength(0);
    expect(out).toEqual({ usedNative: true });
  });
});

// ── XSS fixtures — validates the fallback path sanitizes by escaping ────────
// (Full DOMPurify behaviour is verified by its own test suite upstream; these
// fixtures confirm the SAFETY-OF-LAST-RESORT path when DOMPurify fails to load.)

describe('no-DOMPurify fallback against common XSS vectors', () => {
  const cases = [
    ['plain paragraph becomes escaped text (no raw tags)', '<p>Hello</p>', /&lt;p&gt;Hello&lt;\/p&gt;/],
    ['<script> stripped (escaped, not executed)', '<script>alert(1)</script>', /&lt;script&gt;/],
    ['onerror handler escaped', '<img src=x onerror="alert(1)">', /&lt;img/],
    ['javascript: URL escaped', '<a href="javascript:alert(1)">x</a>', /javascript:/],
    ['data: URL escaped', '<a href="data:text/html,<script>alert(1)</script>">x</a>', /data:/]
  ];
  for (const [label, input, expectedPattern] of cases) {
    test(label, () => {
      const out = sanitizeHTML(input, { DOMPurify: null });
      expect(out).toMatch(expectedPattern);
      // Every `<` in the input must be escaped — tags cannot execute as HTML.
      expect(out.match(/</g)).toBeNull();
      // Every `>` in the input must be escaped too.
      expect(out.match(/>/g)).toBeNull();
    });
  }
});
