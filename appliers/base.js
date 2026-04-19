// Base applier class — shared interface and utilities for portal-specific appliers
import { mkdirSync, writeFileSync, readdirSync, statSync, unlinkSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { BaseBrowserAutomation, APP_BASE_URL, recordCaptchaEvent } from './base-browser.js';
import { fetchPage } from '../scrapers/firecrawl-client.js';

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
      // Include .html + .json alongside .png (team audit #4). Debugging
      // Discipline writes all three as a sibling set per failure, and
      // previously the HTML + JSON leaked forever while the PNG was swept.
      if (!/\.(png|html|json)$/.test(file)) continue;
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
    // Optional metadata carried to the orchestrator / queue (e.g. requires_registration path).
    this.externalUrl = details.externalUrl || null;
    this.atsFamily = details.atsFamily || null;
    this.htmlSnapshot = details.htmlSnapshot || null;
    this.evidence = details.evidence || null;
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
      // Pre-fetch form fields via Firecrawl before Puppeteer navigates
      const prefetch = await this.prefetchWithFirecrawl(queueItem.jobUrl || queueItem.url || '');
      if (prefetch.success && prefetch.formFields?.length) {
        queueItem._prefetchedFormFields = prefetch.formFields;
      }
      await this.login(page);
      await this.navigateToJob(page, queueItem);
      await this.fillApplication(page, queueItem);
      if (queueItem.cvPdfPath) {
        await this.uploadCV(page, queueItem.cvPdfPath);
      }
      if (queueItem.testMode) {
        console.log(`[${this.portal}] TEST MODE — stopping before submit`);
        return { success: true, confirmation: 'test_mode_ok' };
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

  /** Persistent-profile login: check if profile already has session → inject cookies → fail. */
  async loginViaCookies(page) {
    // 1. Try persistent profile — browser was launched with userDataDir, session may already be active
    try {
      const checkUrl = this.getPortalHomeUrl();
      if (checkUrl && checkUrl !== 'about:blank') {
        await page.goto(checkUrl, { waitUntil: 'networkidle2', timeout: 15000 });
        await this.humanDelay(1000, 2000);
        if (await this.isLoggedIn(page)) {
          console.log(`[${this.portal}] Logged in via persistent browser profile`);
          return;
        }
        console.warn(`[${this.portal}] Persistent profile not logged in, trying cookie injection`);
      }
    } catch (err) {
      console.warn(`[${this.portal}] Profile check failed: ${err.message}`);
    }

    // 2. Fall back to cookie injection (legacy method)
    if (this.credentials?.cookies?.length) {
      const expiry = new Date(this.credentials.cookiesExpiry || 0);
      if (expiry > new Date()) {
        const success = await this.loginWithCookies(page, this.credentials.cookies);
        if (success) {
          console.log(`[${this.portal}] Logged in via injected cookies`);
          return;
        }
        console.warn(`[${this.portal}] Injected cookies invalid or expired`);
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
      // Page may be a job listing that requires clicking Apply first (e.g. LinkedIn → Indeed job page)
      const clicked = await page.evaluate(() => {
        const els = Array.from(document.querySelectorAll('button, a'));
        const btn = els.find(b => {
          const text = (b.textContent || '').trim().toLowerCase();
          return text === 'apply' || text === 'apply now' || text.includes('apply on') ||
                 text === 'aplikuj' || text.includes('aplikuj teraz');
        });
        if (btn) { btn.click(); return true; }
        return false;
      });
      if (clicked) {
        await this.humanDelay(2000, 3000);
        const retryFields = await this.extractFormFields(page);
        const retryFillable = retryFields.filter(f => f.type !== 'file');
        if (retryFillable.length) {
          fields.push(...retryFillable);
          fillableFields.push(...retryFillable);
        }
      }
      if (!fillableFields.length) {
        throw new ApplyError('No form fields found on external page', {
          portal: this.portal, retryable: false
        });
      }
    }

    // Safety: too many fields = complex wizard, bail out
    if (fillableFields.length > 30) {
      throw new ApplyError('External form too complex (30+ fields) — requires manual application', {
        portal: this.portal, retryable: false, requiresHuman: true, errorType: 'external'
      });
    }

    const captcha = await this.detectCaptcha(page);
    if (captcha.type !== 'none') {
      recordCaptchaEvent(this.portal, captcha.type);
      if (captcha.requiresHuman) {
        await this.screenshotOnError(page, `captcha-${this.portal}-${captcha.type}`);
        throw new ApplyError(`CAPTCHA on external application page (${captcha.type})`, {
          portal: this.portal, retryable: false, requiresHuman: true, errorType: 'captcha'
        });
      }
      console.log(`[${this.portal}] Non-blocking CAPTCHA detected (${captcha.type}) — continuing`);
    }

    // Fill each field using the AI question-answering endpoint
    await this._fillFieldsWithAI(page, fillableFields, queueItem);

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
      const unfilled = newFields.filter(f => f.type !== 'file' && !f.value);
      if (!unfilled.length) break;
      await this._fillFieldsWithAI(page, unfilled, queueItem);
    }
  }

  /** Classify the HTML input type into a question type for the AI endpoint. */
  _classifyQuestionType(field) {
    if (field.type === 'select') return 'select';
    if (field.type === 'radio') return 'radio';
    if (field.type === 'checkbox') return 'checkbox';
    if (field.type === 'date') return 'date';
    if (field.type === 'number' || field.type === 'tel') return 'numeric';
    const label = (field.label || '').toLowerCase();
    if (/salary|wynagrodzeni|rate|stawka|year.*exp|lat.*do/.test(label)) return 'numeric';
    return 'text';
  }

  /** Route a question label to a profile section for targeted context. */
  _inferProfileSection(field) {
    const label = (field.label || '').toLowerCase();
    if (/name|imię|nazwisko|first|last|email|phone|tel|adres|address|city|miasto/.test(label)) return 'personal_info';
    if (/salary|wynagrodzeni|rate|stawka/.test(label)) return 'salary';
    if (/language|język/.test(label)) return 'languages';
    if (/education|wykształcen|degree|uczelnia|school/.test(label)) return 'education';
    if (/certif|certyfikat/.test(label)) return 'certifications';
    if (/project|projekt/.test(label)) return 'projects';
    if (/skill|umiej|tech|stack/.test(label)) return 'skills';
    if (/available|dostępn|start|notice|wypowiedzeni/.test(label)) return 'availability';
    if (/authoriz|uprawni|visa|permit|work permit|pozwolenie/.test(label)) return 'legal';
    if (/experience|doświadcz|year.*work|seniority/.test(label)) return 'experience';
    return null;
  }

  /** Ask AI to answer each field, fill it, then fix any immediate validation errors (max 2 retries). */
  async _fillFieldsWithAI(page, fillableFields, queueItem) {
    const profile = queueItem.profile || {};
    const prefetchedFields = queueItem._prefetchedFormFields || [];
    const prefetchNote = prefetchedFields.length
      ? `\n\nForm field inventory (pre-scraped):\n${prefetchedFields.map(f => `- ${f.name || f.id || f.placeholder} (${f.type})`).join('\n')}`
      : '';
    const jobDescription = (queueItem.jobDescription || '') + prefetchNote;
    let filledCount = 0;

    for (const field of fillableFields) {
      if (!field.selector || !field.label) continue;
      if (field.value) continue; // skip already-filled

      const questionType = this._classifyQuestionType(field);
      const profileSection = this._inferProfileSection(field);

      try {
        const res = await fetch(`${APP_BASE_URL}/api/answer-form-question`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ question: field.label, questionType, options: field.options, profileSection, profile, jobDescription })
        });
        const data = await res.json();
        if (data.error || !data.answer) continue;

        await this._applyFieldAnswer(page, field, data.answer, questionType);
        await this.humanDelay(150, 350);
        filledCount++;

        // Check for immediate validation error and fix up to 2 times
        let previousAnswer = data.answer;
        for (let fix = 0; fix < 2; fix++) {
          const fieldError = await this._getFieldError(page, field.selector);
          if (!fieldError) break;

          const fixRes = await fetch(`${APP_BASE_URL}/api/answer-form-question`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ question: field.label, questionType, options: field.options, profileSection, profile, jobDescription, error: fieldError, previousAnswer })
          });
          const fixData = await fixRes.json();
          if (fixData.error || !fixData.answer) break;

          previousAnswer = fixData.answer;
          await this._applyFieldAnswer(page, field, fixData.answer, questionType);
          await this.humanDelay(150, 350);
        }
      } catch (err) {
        console.warn(`[${this.portal}] Failed to AI-answer field "${field.label}": ${err.message}`);
      }
    }

    console.log(`[${this.portal}] AI answered and filled ${filledCount} fields`);
  }

  /** Apply a single answer to a form field element. */
  async _applyFieldAnswer(page, field, answer, questionType) {
    await page.evaluate((sel, val, qType) => {
      const el = document.querySelector(sel);
      if (!el) return;
      if (el.tagName === 'SELECT') {
        const opt = Array.from(el.options).find(o =>
          o.text.toLowerCase().trim() === val.toLowerCase().trim() ||
          o.text.toLowerCase().includes(val.toLowerCase()));
        if (opt) el.value = opt.value;
      } else if (qType === 'checkbox') {
        el.checked = val === 'true';
      } else if (qType === 'radio') {
        const radios = document.querySelectorAll(`[name="${el.name}"]`);
        for (const r of radios) {
          if (r.value.toLowerCase().trim() === val.toLowerCase().trim()) {
            r.checked = true;
            break;
          }
        }
      } else {
        el.value = val;
      }
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }, field.selector, String(answer), questionType);
  }

  /** Find validation error text near a field element. */
  async _getFieldError(page, selector) {
    return page.evaluate((sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const describedBy = el.getAttribute('aria-describedby');
      if (describedBy) {
        const desc = document.getElementById(describedBy);
        if (desc && desc.textContent.trim()) return desc.textContent.trim();
      }
      const container = el.closest('div,fieldset,li,p') || el.parentElement;
      if (!container) return null;
      const errorEl = container.querySelector('[class*="error"],[class*="invalid"],[role="alert"]');
      return errorEl ? errorEl.textContent.trim() : null;
    }, selector);
  }

  // ── Firecrawl pre-fetch ─────────────────────────────────────

  /**
   * Pre-fetch an application page via Firecrawl (handles Cloudflare / JS rendering).
   * Used before Puppeteer navigates, to pre-map form fields.
   *
   * @param {string} url
   * @returns {Promise<{ success: true, formFields: object[] }|{ success: false }>}
   */
  async prefetchWithFirecrawl(url) {
    try {
      const html = await fetchPage(url, { waitFor: 3000, timeout: 30000 });
      if (!html) return { success: false };

      // Extract form fields from HTML without a DOM — use simple regex-based parsing
      const formFields = this._extractFormFieldsFromHtml(html);
      return { success: true, formFields };
    } catch (err) {
      console.warn(`[${this.portal}] Firecrawl pre-fetch failed for ${url}: ${err.message}`);
      return { success: false };
    }
  }

  /**
   * Extract input/select/textarea elements from raw HTML string.
   * Returns a flat list of { tag, type, name, id, placeholder, label } objects.
   * @param {string} html
   * @returns {object[]}
   */
  _extractFormFieldsFromHtml(html) {
    const fields = [];
    // Match <input>, <textarea>, <select> tags
    const tagRe = /<(input|textarea|select)([^>]*)>/gi;
    let m;
    while ((m = tagRe.exec(html)) !== null) {
      const tag = m[1].toLowerCase();
      const attrs = m[2];
      const get = (attr) => {
        const re = new RegExp(`${attr}=["']([^"']*?)["']`, 'i');
        const match = attrs.match(re);
        return match ? match[1] : '';
      };
      const type = get('type') || (tag === 'select' ? 'select' : tag === 'textarea' ? 'textarea' : 'text');
      if (['hidden', 'submit', 'button', 'reset', 'image'].includes(type)) continue;
      fields.push({
        tag,
        type,
        name: get('name'),
        id: get('id'),
        placeholder: get('placeholder'),
      });
    }
    return fields;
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
