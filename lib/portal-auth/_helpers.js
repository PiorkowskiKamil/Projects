// Shared helpers for lib/portal-auth/*.js — kept in their own module so the
// per-portal files and the top-level dispatcher (lib/portal-auth.js) can both
// import them without a circular dependency.
import { mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { atomicWriteSync } from '../atomic-write.js';
import { log } from '../logger.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ERRORS_DIR = join(__dirname, '..', '..', 'data', 'errors');

export class LoginError extends Error {
  constructor(message, { code = 'unknown', requires_human_review = false, screenshot = null, domDump = null } = {}) {
    super(message);
    this.name = 'LoginError';
    this.code = code;
    this.requires_human_review = requires_human_review;
    this.screenshot = screenshot;
    this.domDump = domDump;
  }
}

// Type into `selector` one char at a time with random 50-150ms keystroke
// delays. Conforms to CLAUDE.md "Human-like delays in automation" rule.
export async function humanType(page, selector, text) {
  for (const char of text) {
    const delay = 50 + Math.random() * 100;
    await page.type(selector, char, { delay });
  }
}

// Thin wrapper around page.waitForSelector — kept here so portal modules don't
// reach into puppeteer's option shape directly.
export async function waitForMarker(page, selector, timeout = 10000) {
  return page.waitForSelector(selector, { timeout });
}

// Save PNG + outerHTML + structured JSON inventory for the page at a specific
// login stage. Mirrors BaseBrowserAutomation.captureEvidence — duplicated here
// only because portal-auth must not depend on the applier base class.
//
// Filenames: data/errors/<portal>-login-<stage>-<ts>.{png,html,json}
export async function captureLoginEvidence(page, portal, stage) {
  const stamp = Date.now();
  const safe = String(stage).replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 80);
  const base = join(ERRORS_DIR, `${portal}-login-${safe}-${stamp}`);
  const out = { screenshot: null, html: null, json: null };

  try { mkdirSync(ERRORS_DIR, { recursive: true }); } catch {}

  try {
    await page.screenshot({ path: `${base}.png`, fullPage: true });
    out.screenshot = `${base}.png`;
  } catch (err) {
    log.warn('[portal-auth] screenshot failed:', err.message);
  }

  try {
    const html = await page.content();
    atomicWriteSync(`${base}.html`, String(html).slice(0, 250_000));
    out.html = `${base}.html`;
  } catch (err) {
    log.warn('[portal-auth] html dump failed:', err.message);
  }

  try {
    const inventory = await page.evaluate(() => {
      const summarize = (el) => ({
        tag: el.tagName?.toLowerCase(),
        id: el.id || null,
        name: el.name || null,
        type: el.type || null,
        ariaLabel: el.getAttribute('aria-label') || null,
        text: (el.innerText || el.value || '').trim().slice(0, 120),
        disabled: !!el.disabled,
        visible: el.offsetParent !== null
      });
      return {
        url: location.href,
        title: document.title,
        buttons: Array.from(document.querySelectorAll('button')).map(summarize),
        submits: Array.from(document.querySelectorAll('input[type="submit"]')).map(summarize),
        inputs: Array.from(document.querySelectorAll('input:not([type=hidden])')).map(summarize).slice(0, 30)
      };
    });
    atomicWriteSync(`${base}.json`, JSON.stringify(inventory, null, 2));
    out.json = `${base}.json`;
  } catch (err) {
    log.warn('[portal-auth] inventory dump failed:', err.message);
  }

  return out;
}
