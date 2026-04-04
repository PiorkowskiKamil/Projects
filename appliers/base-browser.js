// BaseBrowserAutomation — shared Puppeteer utilities for appliers and profile editors.
// Both BaseApplier (appliers/base.js) and BaseProfileEditor (editors/base-editor.js) extend this.
import { mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ERRORS_DIR = join(__dirname, '..', 'data', 'errors');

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

  /** Detect CAPTCHA on the page (hCaptcha, reCAPTCHA v2/v3, generic). */
  async detectCaptcha(page) {
    return page.evaluate(() => {
      const captchaSelectors = [
        'iframe[src*="captcha"]',
        'iframe[src*="recaptcha"]',
        'iframe[src*="hcaptcha"]',
        '.g-recaptcha',
        '#captcha',
        '[data-captcha]',
        '[data-sitekey]'   // reCAPTCHA v3 widget root
      ];
      for (const sel of captchaSelectors) {
        if (document.querySelector(sel)) return true;
      }
      const text = document.body?.innerText?.toLowerCase() || '';
      return text.includes('security verification') ||
             text.includes("prove you're not a robot") ||
             text.includes('weryfikacja bezpieczeństwa');
    });
  }

  // ── Error handling ──────────────────────────────────────────

  /** Take a full-page screenshot on error and return its path (or null). */
  async captureError(page, prefix) {
    try {
      mkdirSync(ERRORS_DIR, { recursive: true });
      const filename = `${prefix}-${Date.now()}.png`;
      const filepath = join(ERRORS_DIR, filename);
      await page.screenshot({ path: filepath, fullPage: true });
      return filepath;
    } catch {
      return null;
    }
  }
}
