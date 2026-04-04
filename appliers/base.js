// Base applier class — shared interface and utilities for portal-specific appliers
import { mkdirSync, writeFileSync, readdirSync, statSync, unlinkSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { BaseBrowserAutomation, APP_BASE_URL } from './base-browser.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ERRORS_DIR = join(__dirname, '..', 'data', 'errors');

/**
 * Delete .png screenshots older than maxAgeDays from the given directory.
 * Called once when the orchestrator starts up.
 */
export function cleanupOldScreenshots(dir, maxAgeDays = 7) {
  try {
    const files = readdirSync(dir);
    const cutoff = Date.now() - maxAgeDays * 24 * 60 * 60 * 1000;
    for (const file of files) {
      if (!file.endsWith('.png')) continue;
      const filepath = join(dir, file);
      try {
        const stat = statSync(filepath);
        if (stat.mtimeMs < cutoff) {
          unlinkSync(filepath);
        }
      } catch {
        // Skip files that can't be stat'd or deleted
      }
    }
  } catch {
    // Directory may not exist yet — that's fine
  }
}

export class ApplyError extends Error {
  constructor(message, details = {}) {
    super(message);
    this.name = 'ApplyError';
    this.portal = details.portal || 'unknown';
    this.screenshot = details.screenshot || null;
    this.retryable = details.retryable ?? false;
    this.requiresHuman = details.requiresHuman ?? false;
    this.errorType = details.errorType || 'unknown';
  }
}

export class BaseApplier extends BaseBrowserAutomation {
  constructor(portal, credentials, browser) {
    super(portal, credentials, browser);
  }

  /**
   * Main entry point — called by the orchestrator for each queued job.
   * Subclasses override the individual step methods.
   */
  async apply(queueItem) {
    const page = await this.browser.newPage();
    try {
      await this.setupPage(page);
      await this.login(page);
      await this.navigateToJob(page, queueItem);
      await this.fillApplication(page, queueItem);
      if (queueItem.cvPdfPath) {
        await this.uploadCV(page, queueItem.cvPdfPath);
      }
      await this.submitApplication(page);
      const confirmation = await this.verifySubmission(page);
      return { success: true, confirmation };
    } catch (err) {
      if (err instanceof ApplyError) throw err;
      const screenshot = await this.captureError(page, queueItem.jobId);
      throw new ApplyError(err.message, {
        portal: this.portal,
        screenshot,
        retryable: this.isRetryable(err),
        errorType: this.classifyError(err)
      });
    } finally {
      await page.close().catch(() => {});
    }
  }

  // ── Applier-specific detection utilities ────────────────────

  /** Detect 2FA prompts. */
  async detectTwoFactor(page) {
    return page.evaluate(() => {
      const text = document.body?.innerText?.toLowerCase() || '';
      return text.includes('verification code') ||
             text.includes('two-factor') ||
             text.includes('two-step') ||
             text.includes('kod weryfikacyjny') ||
             text.includes('weryfikacja dwuetapowa');
    });
  }

  /** Detect if we've been redirected away from the portal. */
  isExternalRedirect(currentUrl, portalDomain) {
    try {
      const host = new URL(currentUrl).hostname;
      return !host.includes(portalDomain);
    } catch {
      return true;
    }
  }

  /** Detect "already applied" indicators. */
  async detectAlreadyApplied(page) {
    return page.evaluate(() => {
      const text = document.body?.innerText?.toLowerCase() || '';
      return text.includes('already applied') ||
             text.includes('already submitted') ||
             text.includes('już aplikowałeś') ||
             text.includes('już zaaplikowałeś');
    });
  }

  // ── Error classification ────────────────────────────────────

  /** Determine if an error is worth retrying. */
  isRetryable(err) {
    const msg = (err.message || '').toLowerCase();
    return msg.includes('timeout') ||
           msg.includes('navigation') ||
           msg.includes('net::') ||
           msg.includes('session expired') ||
           msg.includes('connection');
  }

  /** Classify error type for logging. */
  classifyError(err) {
    const msg = (err.message || '').toLowerCase();
    if (msg.includes('captcha')) return 'captcha';
    if (msg.includes('two-factor') || msg.includes('2fa') || msg.includes('verification code')) return '2fa';
    if (msg.includes('timeout')) return 'timeout';
    if (msg.includes('login') || msg.includes('password') || msg.includes('credential')) return 'auth';
    if (msg.includes('already applied')) return 'duplicate';
    if (msg.includes('not found') || msg.includes('404') || msg.includes('no longer')) return 'expired';
    if (msg.includes('external redirect')) return 'external';
    return 'unknown';
  }

  // ── Cookie-based login ───────────────────────────────────────

  /** Try logging in with stored cookies. Returns true if successful. */
  async loginWithCookies(page, cookies) {
    try {
      await page.setCookie(...cookies);
      const checkUrl = this.getPortalHomeUrl();
      await page.goto(checkUrl, { waitUntil: 'networkidle2', timeout: 15000 });
      await this.humanDelay(1000, 2000);
      return await this.isLoggedIn(page);
    } catch {
      return false;
    }
  }

  /** Check if we're logged in (not on a login/auth page). Override for portal-specific checks. */
  async isLoggedIn(page) {
    const url = page.url().toLowerCase();
    return !url.includes('login') && !url.includes('signin') &&
           !url.includes('authwall') && !url.includes('checkpoint') &&
           !url.includes('account/login');
  }

  /** Portal home URL to verify login state. Override if needed. */
  getPortalHomeUrl() {
    return 'about:blank';
  }

  /** Cookie-first login: try cookies → if no cookies, require manual login. */
  async loginViaCookies(page) {
    if (this.credentials?.cookies?.length) {
      const expiry = new Date(this.credentials.cookiesExpiry || 0);
      if (expiry > new Date()) {
        const success = await this.loginWithCookies(page, this.credentials.cookies);
        if (success) {
          console.log(`[${this.portal}] Logged in via saved cookies`);
          return;
        }
        console.warn(`[${this.portal}] Cookies invalid or expired`);
      } else {
        console.warn(`[${this.portal}] Cookies expired at ${expiry.toISOString()}`);
      }
    }

    throw new ApplyError(
      `No valid session for ${this.portal}. Click "Login" in Auto Apply settings to log in manually.`,
      { portal: this.portal, retryable: false, requiresHuman: true, errorType: 'auth' }
    );
  }

  // ── AI-driven external form filler ──────────────────────────

  /** Extract all form fields from the current page. */
  async extractFormFields(page) {
    return page.evaluate(() => {
      const fields = [];
      document.querySelectorAll('input, textarea, select').forEach((el, i) => {
        const label = el.closest('div,fieldset,li')?.querySelector('label')?.textContent?.trim()
                   || el.getAttribute('aria-label')
                   || el.getAttribute('placeholder')
                   || el.getAttribute('name') || '';
        const type = el.tagName === 'SELECT' ? 'select'
                   : el.tagName === 'TEXTAREA' ? 'textarea'
                   : el.getAttribute('type') || 'text';
        if (type === 'hidden' || type === 'submit' || type === 'button') return;
        if (type === 'file') { fields.push({ index: i, type: 'file', label }); return; }

        const options = type === 'select'
          ? Array.from(el.options).map(o => o.text.trim()).filter(t => t)
          : undefined;

        let selector = '';
        if (el.id) selector = '#' + CSS.escape(el.id);
        else if (el.name) selector = `[name="${el.name}"]`;
        else selector = `form ${el.tagName.toLowerCase()}:nth-of-type(${i + 1})`;

        fields.push({
          index: i, selector, label, type, options,
          required: el.hasAttribute('required'),
          value: el.value || ''
        });
      });
      return fields;
    });
  }

  /** Use LLM to map profile data to form fields, then fill them. */
  async fillExternalForm(page, queueItem) {
    const fields = await this.extractFormFields(page);
    const fillableFields = fields.filter(f => f.type !== 'file');

    if (!fillableFields.length) {
      throw new ApplyError('No form fields found on external page', {
        portal: this.portal, retryable: false
      });
    }

    // Safety: too many fields = complex wizard, bail out
    if (fillableFields.length > 30) {
      throw new ApplyError('External form too complex (30+ fields) — requires manual application', {
        portal: this.portal, retryable: false, requiresHuman: true, errorType: 'external'
      });
    }

    if (await this.detectCaptcha(page)) {
      throw new ApplyError('CAPTCHA on external application page', {
        portal: this.portal, retryable: false, requiresHuman: true, errorType: 'captcha'
      });
    }

    // Ask LLM to map profile to fields
    try {
      const res = await fetch(`${APP_BASE_URL}/api/analyze-form`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fields: fillableFields,
          profile: queueItem.profile || {},
          job: { title: queueItem.jobTitle, company: queueItem.jobCompany }
        })
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      const mappings = data.mappings || [];

      for (const { selector, value } of mappings) {
        if (!selector || !value) continue;
        try {
          await page.evaluate((sel, val) => {
            const el = document.querySelector(sel);
            if (!el) return;
            if (el.tagName === 'SELECT') {
              const opt = Array.from(el.options).find(o =>
                o.text.toLowerCase().includes(val.toLowerCase()));
              if (opt) { el.value = opt.value; }
            } else {
              el.value = val;
            }
            el.dispatchEvent(new Event('input', { bubbles: true }));
            el.dispatchEvent(new Event('change', { bubbles: true }));
          }, selector, value);
          await this.humanDelay(150, 350);
        } catch { /* skip unfillable fields */ }
      }
      console.log(`[${this.portal}] AI filled ${mappings.length} fields on external form`);
    } catch (err) {
      console.warn(`[${this.portal}] AI form analysis failed: ${err.message}`);
    }

    // Upload CV via file input
    if (queueItem.cvPdfPath) {
      const fileInput = await page.$('input[type="file"]');
      if (fileInput) {
        try {
          await fileInput.uploadFile(queueItem.cvPdfPath);
          console.log(`[${this.portal}] CV uploaded on external form`);
          await this.humanDelay(1000, 2000);
        } catch { /* skip */ }
      }
    }

    // Paste cover letter in any large unfilled textarea
    if (queueItem.coverLetter) {
      await page.evaluate((cl) => {
        const textareas = Array.from(document.querySelectorAll('textarea'));
        const clField = textareas.find(t => !t.value && (t.rows > 3 || t.offsetHeight > 80));
        if (clField) {
          clField.value = cl;
          clField.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }, queueItem.coverLetter);
    }

    // Handle multi-page: click Next/Continue if visible, fill again
    for (let step = 0; step < 4; step++) {
      const hasNext = await page.evaluate(() => {
        const btns = Array.from(document.querySelectorAll('button, input[type="submit"]'));
        const next = btns.find(b => {
          const text = (b.textContent || b.value || '').toLowerCase();
          return text.includes('next') || text.includes('continue') || text.includes('dalej');
        });
        if (next && !next.disabled) { next.click(); return true; }
        return false;
      });
      if (!hasNext) break;
      await this.humanDelay(2000, 3000);
      const newFields = await this.extractFormFields(page);
      if (newFields.filter(f => f.type !== 'file' && !f.value).length === 0) break;
      try {
        const res2 = await fetch(`${APP_BASE_URL}/api/analyze-form`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fields: newFields.filter(f => f.type !== 'file'),
            profile: queueItem.profile || {},
            job: { title: queueItem.jobTitle, company: queueItem.jobCompany }
          })
        });
        const data2 = await res2.json();
        for (const { selector, value } of (data2.mappings || [])) {
          if (!selector || !value) continue;
          try {
            await page.evaluate((sel, val) => {
              const el = document.querySelector(sel);
              if (!el || el.value) return;
              el.value = val;
              el.dispatchEvent(new Event('input', { bubbles: true }));
              el.dispatchEvent(new Event('change', { bubbles: true }));
            }, selector, value);
          } catch { /* skip */ }
        }
      } catch { /* skip page */ }
    }
  }

  // ── Abstract methods — must be overridden by subclasses ────

  async login(page) {
    throw new Error(`${this.portal}: login() not implemented`);
  }

  async navigateToJob(page, queueItem) {
    throw new Error(`${this.portal}: navigateToJob() not implemented`);
  }

  async fillApplication(page, queueItem) {
    throw new Error(`${this.portal}: fillApplication() not implemented`);
  }

  async uploadCV(page, pdfPath) {
    throw new Error(`${this.portal}: uploadCV() not implemented`);
  }

  async submitApplication(page) {
    throw new Error(`${this.portal}: submitApplication() not implemented`);
  }

  async verifySubmission(page) {
    throw new Error(`${this.portal}: verifySubmission() not implemented`);
  }
}
