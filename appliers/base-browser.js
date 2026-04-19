// BaseBrowserAutomation — shared Puppeteer utilities for appliers and profile editors.
// Both BaseApplier (appliers/base.js) and BaseProfileEditor (editors/base-editor.js) extend this.
import { mkdirSync, readFileSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ERRORS_DIR = join(__dirname, '..', 'data', 'errors');
const CAPTCHA_LOG_PATH = join(__dirname, '..', 'data', 'captcha-log.json');

// ── CAPTCHA telemetry ─────────────────────────────────────────

function loadCaptchaLog() {
  try { return JSON.parse(readFileSync(CAPTCHA_LOG_PATH, 'utf-8')); }
  catch { return {}; }
}

function saveCaptchaLog(log) {
  try { writeFileSync(CAPTCHA_LOG_PATH, JSON.stringify(log, null, 2)); }
  catch { /* non-fatal */ }
}

export function recordCaptchaEvent(portal, captchaType) {
  const log = loadCaptchaLog();
  if (!log[portal]) log[portal] = {};
  const key = captchaType;
  log[portal][key] = (log[portal][key] || 0) + 1;
  saveCaptchaLog(log);
}

export function getCaptchaStats() {
  return loadCaptchaLog();
}

// Base URL for the local API server.  Override via APP_BASE_URL env var.
const APP_BASE_URL = process.env.APP_BASE_URL || 'http://localhost:3000';

export { APP_BASE_URL };

export class BaseBrowserAutomation {
  constructor(portal, credentials, browser) {
    this.portal = portal;
    this.credentials = credentials;
    this.browser = browser;
  }

  // ── Page setup ──────────────────────────────────────────────

  /**
   * Override in subclasses to change which resource types are blocked.
   * Appliers block images too (speed); editors allow images (profile photos).
   */
  blockedResourceTypes() {
    return ['image', 'font', 'media'];
  }

  async setupPage(page) {
    await page.setViewport({ width: 1280, height: 900 });
    await page.setUserAgent(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
    );
    await page.setRequestInterception(true);
    const blocked = this.blockedResourceTypes();
    page.on('request', req => {
      if (blocked.includes(req.resourceType())) req.abort();
      else req.continue();
    });
  }

  // ── Human-like interaction utilities ────────────────────────

  /**
   * Type text with random delays between keystrokes (50-150ms).
   * Clears the field first and fires an 'input' event after clearing.
   */
  async typeHuman(page, selector, text) {
    await page.waitForSelector(selector, { timeout: 10000 });
    await page.click(selector);
    await page.evaluate(sel => {
      const el = document.querySelector(sel);
      if (el) {
        el.value = '';
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }, selector);
    for (const char of text) {
      await page.type(selector, char, { delay: 50 + Math.random() * 100 });
    }
  }

  /** Select all, delete, then retype — for fields that resist plain clear. */
  async clearAndType(page, selector, text) {
    await page.waitForSelector(selector, { timeout: 10000 });
    await page.click(selector, { clickCount: 3 });
    await page.keyboard.press('Backspace');
    await this.humanDelay(200, 400);
    for (const char of text) {
      await page.type(selector, char, { delay: 40 + Math.random() * 80 });
    }
  }

  /** Click element without waiting for navigation. */
  async clickElement(page, selector, timeout = 10000) {
    await page.waitForSelector(selector, { timeout });
    await page.click(selector);
  }

  /** Click element and wait for navigation (with timeout). */
  async clickAndWait(page, selector, timeout = 15000) {
    await page.waitForSelector(selector, { timeout: 10000 });
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'networkidle2', timeout }).catch(() => {}),
      page.click(selector)
    ]);
  }

  /** Wait and then click — simple delay for UI transitions. */
  async waitAndClick(page, selector, delay = 1000) {
    await this.humanDelay(delay, delay + 500);
    await this.clickElement(page, selector);
  }

  /** Random delay to mimic human behaviour. */
  async humanDelay(minMs = 500, maxMs = 2000) {
    const ms = minMs + Math.random() * (maxMs - minMs);
    await new Promise(r => setTimeout(r, ms));
  }

  /** Scroll page naturally (for lazy-loaded content). */
  async scrollPage(page, steps = 3) {
    for (let i = 0; i < steps; i++) {
      await page.evaluate(() => window.scrollBy(0, 400));
      await this.humanDelay(300, 600);
    }
  }

  // ── Cookie & popup handling ─────────────────────────────────

  /** Dismiss common cookie consent banners (best-effort). */
  async dismissCookies(page) {
    try {
      await page.evaluate(() => {
        const patterns = [
          'accept all', 'accept cookies', 'accept', 'agree', 'got it',
          'zaakceptuj', 'akceptuję', 'zgadzam się', 'rozumiem'
        ];
        for (const btn of document.querySelectorAll('button, a[role="button"]')) {
          const text = (btn.textContent || '').trim().toLowerCase();
          if (patterns.some(p => text.includes(p))) {
            btn.click();
            return;
          }
        }
      });
      await this.humanDelay(500, 1000);
    } catch {
      // Cookie banner dismissal is best-effort
    }
  }

  // ── Detection utilities ─────────────────────────────────────

  /**
   * Detect CAPTCHA on the page and classify it.
   *
   * Returns { type, requiresHuman } where type is one of:
   *   'none'                 — no CAPTCHA detected
   *   'recaptcha-v2'         — reCAPTCHA v2 visible checkbox/image challenge
   *   'recaptcha-v2-invisible' — reCAPTCHA v2 with data-size="invisible" (auto-triggers)
   *   'recaptcha-v3'         — reCAPTCHA v3 (truly invisible, score-based, no user action)
   *   'hcaptcha'             — hCaptcha visible challenge
   *   'hcaptcha-invisible'   — hCaptcha with data-size="invisible"
   *   'generic'              — unknown CAPTCHA element or text clue
   *
   * requiresHuman is true only for v2 visible and hcaptcha visible.
   */
  async detectCaptcha(page) {
    return page.evaluate(() => {
      const scripts = Array.from(document.scripts).map(s => s.src || '');

      // reCAPTCHA v3: script contains render= param but NO visible .g-recaptcha widget.
      // grecaptcha.execute() is the v3 API — it fires silently without user interaction.
      const hasV3Script = scripts.some(src =>
        src.includes('recaptcha/api.js') && src.includes('render=')
      );

      // .g-recaptcha widget (v2 family — may be visible or invisible)
      const v2Widget = document.querySelector('.g-recaptcha');
      if (v2Widget) {
        const size = (v2Widget.getAttribute('data-size') || '').toLowerCase();
        if (size === 'invisible') {
          // Invisible v2: auto-triggers on form submit, no checkbox shown to user
          return { type: 'recaptcha-v2-invisible', requiresHuman: false };
        }
        return { type: 'recaptcha-v2', requiresHuman: true };
      }

      // reCAPTCHA v3: no widget element, but v3 script present OR iframe challenge loaded
      const recaptchaIframe = document.querySelector('iframe[src*="recaptcha/api2"]') ||
                              document.querySelector('iframe[src*="recaptcha"][src*="bframe"]');
      if (recaptchaIframe) {
        // An api2 iframe means a v2 challenge was triggered (e.g. by a v2-invisible that failed)
        return { type: 'recaptcha-v2', requiresHuman: true };
      }
      if (hasV3Script) {
        return { type: 'recaptcha-v3', requiresHuman: false };
      }

      // hCaptcha
      const hcaptchaIframe = document.querySelector('iframe[src*="hcaptcha.com"]');
      const hcaptchaWidget = document.querySelector('[data-hcaptcha-widget-id], .h-captcha');
      if (hcaptchaIframe || hcaptchaWidget) {
        const widgetEl = hcaptchaWidget || hcaptchaIframe?.closest('[class*="captcha"]');
        const size = (widgetEl?.getAttribute('data-size') || '').toLowerCase();
        if (size === 'invisible') {
          return { type: 'hcaptcha-invisible', requiresHuman: false };
        }
        // iframe title 'widget' (vs 'checkbox') indicates passive/invisible mode
        if (hcaptchaIframe) {
          const title = (hcaptchaIframe.getAttribute('title') || '').toLowerCase();
          if (title.includes('widget') && !title.includes('checkbox')) {
            return { type: 'hcaptcha-invisible', requiresHuman: false };
          }
        }
        return { type: 'hcaptcha', requiresHuman: true };
      }

      // Generic fallback
      const hasCaptchaEl = document.querySelector('#captcha, [data-captcha], [name*="captcha"]');
      const bodyText = document.body?.innerText?.toLowerCase() || '';
      const hasTextClue = bodyText.includes('security verification') ||
                          bodyText.includes("prove you're not a robot") ||
                          bodyText.includes('weryfikacja bezpieczeństwa') ||
                          bodyText.includes('complete the captcha');
      if (hasCaptchaEl || hasTextClue) return { type: 'generic', requiresHuman: true };

      return { type: 'none', requiresHuman: false };
    });
  }

  // ── Selector utilities ──────────────────────────────────────

  /**
   * Try each selector in order and return the first matching element.
   * If none match, saves a screenshot and returns null.
   * @param {import('puppeteer').Page} page
   * @param {string[]} selectors
   * @param {string} [description] - used in screenshot filename on failure
   * @returns {Promise<import('puppeteer').ElementHandle|null>}
   */
  async findElement(page, selectors, description = '') {
    for (const sel of selectors) {
      const el = await page.$(sel);
      if (el) return el;
    }
    await this.screenshotOnError(page, `missing-${description}`);
    return null;
  }

  // ── Error handling ──────────────────────────────────────────

  /**
   * Save a full-page screenshot to data/errors/ with timestamp + context in filename.
   * Non-fatal — never throws.
   */
  async screenshotOnError(page, context = 'error') {
    try {
      mkdirSync(ERRORS_DIR, { recursive: true });
      const safe = context.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 80);
      const filename = `${safe}-${Date.now()}.png`;
      const filepath = join(ERRORS_DIR, filename);
      await page.screenshot({ path: filepath, fullPage: true });
      return filepath;
    } catch {
      return null;
    }
  }

  /** Take a full-page screenshot on error and return its path (or null). */
  async captureError(page, prefix) {
    return this.screenshotOnError(page, prefix);
  }

  /**
   * Capture PNG + HTML + structured JSON inventory for a page at a specific
   * failure stage. Per CLAUDE.md Debugging Discipline — every ambiguous bail
   * point in an applier should emit all three so future debugging is
   * evidence-based, not speculation.
   *
   * Team-audit fix #8: unifies the previously-duplicated `captureStep2Evidence`
   * (pracuj.js) and external-filler's inline artifact logic.
   *
   * @param {object} page     Puppeteer page
   * @param {string} stage    Short tag used in filenames (e.g. 'pracuj-step2-no-submit-button')
   * @returns {Promise<{screenshot: string|null, html: string|null, json: string|null}>}
   */
  async captureEvidence(page, stage = 'evidence') {
    const stamp = Date.now();
    const safe = String(stage).replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 80);
    const base = join(ERRORS_DIR, `${safe}-${stamp}`);
    const out = { screenshot: null, html: null, json: null };
    try { mkdirSync(ERRORS_DIR, { recursive: true }); } catch {}
    try { await page.screenshot({ path: `${base}.png`, fullPage: true }); out.screenshot = `${base}.png`; } catch {}
    try {
      const html = await page.content();
      writeFileSync(`${base}.html`, html.slice(0, 250_000));
      out.html = `${base}.html`;
    } catch {}
    try {
      const inventory = await page.evaluate(() => {
        const summarize = (el) => ({
          tag: el.tagName?.toLowerCase(),
          id: el.id || null,
          name: el.name || null,
          type: el.type || null,
          role: el.getAttribute('role') || null,
          ariaLabel: el.getAttribute('aria-label') || null,
          ariaLabelledBy: el.getAttribute('aria-labelledby') || null,
          dataTestid: el.getAttribute('data-testid') || el.getAttribute('data-test-id') || null,
          className: typeof el.className === 'string' ? el.className.slice(0, 120) : null,
          text: (el.innerText || el.value || '').trim().slice(0, 120),
          disabled: !!el.disabled,
          visible: el.offsetParent !== null
        });
        return {
          url: location.href,
          buttons:   Array.from(document.querySelectorAll('button')).map(summarize),
          links:     Array.from(document.querySelectorAll('a[role="button"], a.btn, a.button')).map(summarize),
          submits:   Array.from(document.querySelectorAll('input[type="submit"]')).map(summarize),
          inputs:    Array.from(document.querySelectorAll('input:not([type=hidden])')).map(summarize).slice(0, 30),
          textareas: Array.from(document.querySelectorAll('textarea')).map(summarize),
          iframes:   Array.from(document.querySelectorAll('iframe')).map(f => ({ src: f.src, visible: f.offsetParent !== null }))
        };
      });
      writeFileSync(`${base}.json`, JSON.stringify(inventory, null, 2));
      out.json = `${base}.json`;
    } catch {}
    return out;
  }
}
