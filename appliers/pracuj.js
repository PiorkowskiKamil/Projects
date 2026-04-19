// Pracuj.pl applier — leverages existing Puppeteer+stealth infrastructure
import { BaseApplier, ApplyError } from './base.js';
import { fillAndMaybeSubmit } from './external-filler.js';
import { mkdirSync, readFileSync, existsSync } from 'fs';
import { dirname, resolve, isAbsolute } from 'path';
import { fileURLToPath } from 'url';

export class PracujApplier extends BaseApplier {
  constructor(portal, credentials, browser) {
    super(portal, credentials, browser);
    this.loginUrl = 'https://login.pracuj.pl/';
    this.portalDomain = 'pracuj.pl';
  }

  // Cloudflare challenge requires scripts and images to load — don't block anything.
  blockedResourceTypes() { return []; }

  async setupPage(page) {
    await super.setupPage(page);
  }

  getPortalHomeUrl() { return 'https://www.pracuj.pl/'; }

  // Override the base apply() so that when fillApplication triggers an external
  // takeover (Kontynuuj aplikowanie → employer portal), we skip the base flow's
  // pracuj-specific uploadCV/verifySubmission and use the external filler's
  // own confirmation instead.
  async apply(queueItem) {
    const page = await this.browser.newPage();
    try {
      await this.setupPage(page);
      const prefetch = await this.prefetchWithFirecrawl(queueItem.jobUrl || queueItem.url || '');
      if (prefetch.success && prefetch.formFields?.length) {
        queueItem._prefetchedFormFields = prefetch.formFields;
      }
      await this.login(page);
      await this.navigateToJob(page, queueItem);
      await this.fillApplication(page, queueItem);

      // External takeover path: external-filler did/will do everything
      if (this._externalTakeover) {
        await this.submitApplication(page);
        if (this._applyResult) return { success: true, ...this._applyResult };
        // submitApplication should have either set _applyResult or thrown; defensive
        return { success: true, confirmation: 'submitted_external_unknown' };
      }

      // Normal pracuj-internal path
      if (queueItem.cvPdfPath) await this.uploadCV(page, queueItem.cvPdfPath);
      if (queueItem.testMode) {
        console.log('[pracuj] TEST MODE — stopping before submit');
        return { success: true, confirmation: 'test_mode_ok' };
      }
      await this.submitApplication(page);
      const confirmation = await this.verifySubmission(page);
      return { success: true, confirmation, ...this._applyResult };
    } catch (err) {
      if (err instanceof ApplyError) throw err;
      const screenshot = await this.captureError(page, queueItem.jobId);
      throw new ApplyError(err.message, {
        portal: this.portal,
        screenshot,
        retryable: true
      });
    } finally {
      await page.close().catch(() => {});
    }
  }

  async login(page) {
    // 1. Try persistent profile with longer timeout for Cloudflare
    try {
      await page.goto('https://www.pracuj.pl/', { waitUntil: 'domcontentloaded', timeout: 30000 });
      await this.handleCloudflare(page);
      await this.humanDelay(1000, 2000);
      if (await this.isLoggedIn(page)) {
        console.log(`[pracuj.pl] Logged in via persistent browser profile`);
        return;
      }
      console.warn(`[pracuj.pl] Persistent profile not logged in, trying cookie injection`);
    } catch (err) {
      console.warn(`[pracuj.pl] Profile check failed: ${err.message}`);
    }

    // 2. Fall back to cookie injection
    if (this.credentials?.cookies?.length) {
      const expiry = new Date(this.credentials.cookiesExpiry || 0);
      if (expiry > new Date()) {
        const success = await this.loginWithCookies(page, this.credentials.cookies);
        if (success) {
          await this.handleCloudflare(page);
          console.log(`[pracuj.pl] Logged in via injected cookies`);
          return;
        }
      }
    }

    throw new ApplyError(
      'No valid session for pracuj.pl. Click "Login" in Auto Apply settings to log in manually.',
      { portal: this.portal, retryable: false, requiresHuman: true, errorType: 'auth' }
    );
  }

  async handleCloudflare(page) {
    // Wait for Cloudflare challenge to auto-resolve
    const title = await page.title();
    if (title.includes('Just a moment') || title.includes('Checking')) {
      console.log('[pracuj] Cloudflare challenge detected, waiting...');
      for (let i = 0; i < 15; i++) {
        await this.humanDelay(1000, 1000);
        const newTitle = await page.title();
        if (!newTitle.includes('Just a moment') && !newTitle.includes('Checking')) break;
      }
    }
  }

  async navigateToJob(page, queueItem) {
    const jobUrl = queueItem.jobUrl || queueItem.url;
    if (!jobUrl) {
      throw new ApplyError('No job URL provided', { portal: this.portal, retryable: false });
    }

    // Note: Firecrawl pre-fetch is done by the base apply() before navigateToJob is called.
    // No need to repeat it here.

    console.log(`[pracuj] Navigating to ${jobUrl}`);
    await page.goto(jobUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await this.handleCloudflare(page);
    // Wait for SPA content to load after Cloudflare passes
    await this.humanDelay(3000, 5000);
    await this.dismissCookies(page);

    // Check job availability
    const is404 = await page.evaluate(() => {
      const text = document.body?.innerText?.toLowerCase() || '';
      return text.includes('nie znaleziono') || text.includes('wygasła') ||
             text.includes('nie jest już dostępna');
    });
    if (is404) {
      throw new ApplyError('Oferta pracy nie jest już dostępna', {
        portal: this.portal, retryable: false, errorType: 'expired'
      });
    }
  }

  async fillApplication(page, queueItem) {
    // Stash queue item for potential external-filler handoff in submitApplication
    this._currentQueueItem = queueItem;
    this._externalTakeover = null;
    this._applyResult = null;
    // Wait for Aplikuj button to appear (SPA loads it asynchronously)
    try {
      await page.waitForFunction(() => {
        const btns = Array.from(document.querySelectorAll('button, a'));
        return btns.some(b => {
          const text = (b.textContent || '').trim().toLowerCase();
          return text.includes('aplikuj') || text.includes('apply') ||
                 text.includes('wyślij cv') || text.includes('send cv');
        });
      }, { timeout: 8000 });
    } catch {
      console.warn('[pracuj] Apply button did not appear within 8s');
    }

    // Click "Aplikuj" button
    const applyClicked = await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button, a'));
      const applyBtn = btns.find(b => {
        const text = (b.textContent || '').trim().toLowerCase();
        return text.includes('aplikuj') || text.includes('apply') ||
               text.includes('wyślij cv') || text.includes('send cv');
      });
      if (applyBtn) { applyBtn.click(); return true; }
      return false;
    });

    if (!applyClicked) {
      // Check for external redirect
      if (this.isExternalRedirect(page.url(), this.portalDomain)) {
        throw new ApplyError('External application — redirected away from Pracuj.pl', {
          portal: this.portal, retryable: false, requiresHuman: true, errorType: 'external'
        });
      }
      throw new ApplyError('Could not find Apply button on Pracuj.pl', {
        portal: this.portal, retryable: true
      });
    }

    await this.humanDelay(2000, 3000);

    // Detect CAPTCHA before filling form fields
    const captcha = await this.detectCaptcha(page);
    if (captcha.type !== 'none' && captcha.requiresHuman) {
      await this.screenshotOnError(page, `captcha-pracuj-${captcha.type}`);
      throw new ApplyError(`CAPTCHA detected (${captcha.type}) — requires manual intervention`, {
        portal: this.portal, retryable: false, requiresHuman: true, errorType: 'captcha'
      });
    }

    // Check if we're redirected to login
    if (page.url().includes('login')) {
      throw new ApplyError('Session expired — redirected to login', {
        portal: this.portal, retryable: true, errorType: 'auth'
      });
    }

    // Fill cover letter if textarea is present
    if (queueItem.coverLetter) {
      await page.evaluate((cl) => {
        const textareas = Array.from(document.querySelectorAll('textarea'));
        const clField = textareas.find(t => {
          const label = t.closest('div')?.querySelector('label')?.textContent?.toLowerCase() || '';
          const ph = (t.placeholder || '').toLowerCase();
          return label.includes('list') || label.includes('motywacyjny') || label.includes('cover') ||
                 label.includes('wiadomość') || ph.includes('wiadomość');
        });
        if (clField) {
          clField.value = cl;
          clField.dispatchEvent(new Event('input', { bubbles: true }));
          clField.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }, queueItem.coverLetter);
      console.log('[pracuj] Cover letter filled');
    }

    // Check all required consent checkboxes ("Zgody")
    await page.evaluate(() => {
      document.querySelectorAll('input[type="checkbox"]').forEach(cb => {
        if (!cb.checked) {
          const label = cb.closest('label')?.textContent?.toLowerCase() || '';
          const container = cb.closest('div')?.textContent?.toLowerCase() || '';
          // Only check consent/required checkboxes, not optional marketing
          if (label.includes('zgadzam') || label.includes('wyrażam') || label.includes('consent') ||
              container.includes('wymagane') || container.includes('required') ||
              cb.hasAttribute('required')) {
            cb.click();
          }
        }
      });
    });
    console.log('[pracuj] Consent checkboxes checked');

    // Pracuj multi-step: click "Kontynuuj aplikowanie" if present.
    // IMPORTANT: For many listings this button opens a new employer ATS tab
    // (target=_blank) OR redirects in the same tab. In the new-tab case pracuj
    // lands on dziekujemy.pracuj.pl (its side of the record) while the real form
    // sits in the new tab — we must detect this and delegate to external-filler.
    await this.humanDelay(1000, 2000);
    const urlBeforeContinue = page.url();

    // Register popup listener BEFORE the click so the new-tab targetcreated event
    // cannot be missed regardless of JS event loop timing.
    let popupUrl = null;
    const popupHandler = target => {
      const url = target.url();
      // Ignore about:blank and pracuj-internal targets
      if (!url || url === 'about:blank' || url.includes('pracuj.pl')) return;
      popupUrl = url;
    };
    page.browser().on('targetcreated', popupHandler);

    const continued = await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      const btn = btns.find(b => {
        const text = (b.textContent || '').trim().toLowerCase();
        return text.includes('kontynuuj') || text.includes('continue');
      });
      if (btn && !btn.disabled) { btn.click(); return true; }
      return false;
    });

    if (continued) {
      console.log('[pracuj] Clicked "Kontynuuj aplikowanie"');

      try {
        await page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 8000 });
      } catch { /* no navigation — internal step 2 */ } finally {
        page.browser().off('targetcreated', popupHandler);
      }
      await this.humanDelay(1500, 2500);

      // New-tab popup opened → delegate to external-filler; pracuj's dziekujemy
      // page is NOT a real submission confirmation.
      if (popupUrl) {
        console.log(`[pracuj] Kontynuuj opened new tab: ${popupUrl} — delegating to external-filler`);
        this._externalTakeover = { url: popupUrl, urlBeforeContinue, popup: true };
        return;
      }

      const urlAfter = page.url();
      if (this.isExternalRedirect(urlAfter, this.portalDomain)) {
        console.log(`[pracuj] Redirected externally to ${urlAfter} — delegating to external-filler`);
        this._externalTakeover = { url: urlAfter, urlBeforeContinue };
        return;
      }
      console.log('[pracuj] Continued to internal pracuj step 2');
      // Step 2 consent boxes
      await page.evaluate(() => {
        document.querySelectorAll('input[type="checkbox"]').forEach(cb => {
          if (!cb.checked) {
            const label = cb.closest('label')?.textContent?.toLowerCase() || '';
            const container = cb.closest('div')?.textContent?.toLowerCase() || '';
            if (label.includes('zgadzam') || label.includes('wyrażam') || label.includes('consent') ||
                container.includes('wymagane') || container.includes('required') ||
                cb.hasAttribute('required')) {
              cb.click();
            }
          }
        });
      });
    } else {
      // No Kontynuuj button — detach the listener we registered before the evaluate.
      page.browser().off('targetcreated', popupHandler);
    }
  }

  async uploadCV(page, pdfPath) {
    if (!pdfPath) return;
    const fileInput = await page.$('input[type="file"]');
    if (fileInput) {
      try {
        await fileInput.uploadFile(pdfPath);
        console.log('[pracuj] CV uploaded');
        await this.humanDelay(1000, 2000);
      } catch (err) {
        console.warn('[pracuj] CV upload failed:', err.message);
      }
    }
  }

  async submitApplication(page) {
    console.log('[pracuj] Submitting application...');
    await this.humanDelay(500, 1000);

    // If fillApplication flagged an external takeover, hand off to the generic
    // external filler now. Must be checked BEFORE the dziekujemy hostname check
    // because when Kontynuuj opens a popup, pracuj navigates the original tab to
    // dziekujemy.pracuj.pl (its half of the record) — without this ordering the
    // dziekujemy branch fires first and the external form is never filled.
    if (this._externalTakeover) {
      const { url } = this._externalTakeover;

      // Pre-fetch the external ATS via Firecrawl to map form fields (mirrors linkedin.js:233-237)
      try {
        const prefetch = await this.prefetchWithFirecrawl(url);
        if (prefetch.success) {
          (this._currentQueueItem || {})._prefetchedFormFields = prefetch.formFields;
          console.log(`[pracuj] Firecrawl pre-fetch: ${prefetch.formFields.length} form fields found`);
        }
      } catch { /* prefetch miss — continue */ }

      // Popup case: the page reference is still on pracuj's dziekujemy tab.
      // Navigate it to the external URL before invoking fillAndMaybeSubmit.
      if (this._externalTakeover.popup === true) {
        await page.goto(url, { waitUntil: 'networkidle2', timeout: 25000 });
        await this.dismissCookies(page);
        await this.humanDelay(500, 1000);
      }
      const queueItem = this._currentQueueItem || {};
      const __dirname = dirname(fileURLToPath(import.meta.url));
      const projectRoot = resolve(__dirname, '..');
      const screenshotDir = resolve(projectRoot, 'data', 'errors');
      mkdirSync(screenshotDir, { recursive: true });

      // Load profile from disk (not carried on queue item)
      let profile = {};
      try {
        const profilePath = resolve(projectRoot, 'data', 'profile.json');
        if (existsSync(profilePath)) profile = JSON.parse(readFileSync(profilePath, 'utf8'));
      } catch (e) { console.warn('[pracuj] profile load failed:', e.message); }

      // Load job from jobs.json for salary / title context
      let job = { title: queueItem.jobTitle || '', company: queueItem.jobCompany || '' };
      try {
        const jobsPath = resolve(projectRoot, 'data', 'jobs.json');
        if (existsSync(jobsPath) && queueItem.jobId) {
          const all = JSON.parse(readFileSync(jobsPath, 'utf8'));
          const found = (all.jobs || []).find(j => j.id === queueItem.jobId);
          if (found) job = found;
        }
      } catch (e) { console.warn('[pracuj] job load failed:', e.message); }

      const cvRel = queueItem.cvPdfPath;
      const cvPdfPath = cvRel ? (isAbsolute(cvRel) ? cvRel : resolve(projectRoot, cvRel)) : null;
      const coverLetterText = queueItem.coverLetter || '';

      console.log(`[pracuj] External takeover — filling ${url}`);
      const result = await fillAndMaybeSubmit({
        page,
        queueItem: queueItem || {},
        profile: profile || {},
        job: job || {},
        cvPdfPath,
        coverLetterText,
        screenshotDir,
        autoSubmit: true
      });
      console.log(`[pracuj] External filler result: ${result.status}`, {
        filled: result.fieldsFilled?.length,
        skipped: result.fieldsSkipped?.length,
        requiredUnfilled: result.requiredUnfilled?.length,
        consent: `${result.consentTicked}/${result.consentTotal}`,
        url: result.externalUrl
      });

      if (result.status === 'submitted') {
        const evidence = await this.captureStep2Evidence(page, 'submitted-external');
        console.log(`[pracuj] Submit confirmation screenshot: ${evidence.screenshot}`);
        this._applyResult = { confirmation: `submitted_external (${result.externalUrl})`, submitConfirmationScreenshot: evidence.screenshot };
        return;
      }
      if (result.status === 'submitted_no_confirmation') {
        const evidence = await this.captureStep2Evidence(page, 'submitted-external-unverified');
        console.log(`[pracuj] Submit confirmation screenshot: ${evidence.screenshot}`);
        this._applyResult = { confirmation: `submitted_external_unverified (${result.externalUrl})`, submitConfirmationScreenshot: evidence.screenshot };
        return;
      }
      if (result.status === 'requires_registration') {
        // Registration wall — bail cleanly, carry metadata for the UI + resume flow.
        throw new ApplyError(
          `External ATS requires registration (url=${result.externalUrl}, ats=${result.atsFamily})`,
          {
            portal: this.portal,
            retryable: false,
            requiresHuman: true,
            errorType: 'requires_registration',
            screenshot: result.screenshot,
            externalUrl: result.externalUrl,
            atsFamily: result.atsFamily,
            htmlSnapshot: result.htmlSnapshot,
            evidence: result.evidence
          }
        );
      }
      if (result.status === 'requires_human_review') {
        // Pattern D: low-confidence fills on required fields. Surface for Kamil
        // to verify in the browser before clicking Wyślij himself.
        throw new ApplyError(
          `External form filled with low-confidence answers — human review needed (url=${result.externalUrl})`,
          {
            portal: this.portal,
            retryable: false,
            requiresHuman: true,
            errorType: 'requires_human_review',
            screenshot: result.screenshot,
            externalUrl: result.externalUrl,
            evidence: result.reason
          }
        );
      }
      // Fix (team audit #7): explicit status → errorType mapping instead of a
      // catch-all `external` non-retryable. Previously any external-filler bail
      // was treated the same, losing the retry opportunity on transient DOM
      // races (`no_submit_button`) and hiding CAPTCHA as a distinct cause.
      if (result.status === 'captcha_bail') {
        throw new ApplyError(
          `External ATS CAPTCHA at ${result.externalUrl}`,
          {
            portal: this.portal,
            retryable: false,
            requiresHuman: true,
            errorType: 'captcha',
            screenshot: result.screenshot
          }
        );
      }
      if (result.status === 'no_submit_button') {
        // Transient — ATS may have been mid-navigation when we scanned. Worth a retry.
        throw new ApplyError(
          `External form had no Submit button (url=${result.externalUrl})`,
          {
            portal: this.portal,
            retryable: true,
            requiresHuman: false,
            errorType: 'network',
            screenshot: result.screenshot
          }
        );
      }
      if (result.status === 'partial_fill' || result.status === 'filled_awaiting_review') {
        // Required fields we couldn't confidently fill OR auto-submit disabled.
        // Not a portal fault; not retryable without human input.
        throw new ApplyError(
          `External form incomplete (status=${result.status}, url=${result.externalUrl})`,
          {
            portal: this.portal,
            retryable: false,
            requiresHuman: true,
            errorType: 'external',
            screenshot: result.screenshot,
            externalUrl: result.externalUrl
          }
        );
      }
      // Anything truly unknown — classify as external non-retryable and surface status.
      throw new ApplyError(
        `External-form filler bailed with status=${result.status} (url=${result.externalUrl})`,
        {
          portal: this.portal,
          retryable: false,
          requiresHuman: true,
          errorType: 'external',
          screenshot: result.screenshot
        }
      );
    }

    // Pracuj can auto-submit on the first Aplikuj click when the user is
    // logged in and already has a CV on file in their pracuj profile. When
    // that happens we land on `dziekujemy.pracuj.pl` (the thank-you page)
    // before fillApplication/uploadCV can do anything meaningful. Without
    // this check the applier then throws "Could not find Submit button" on
    // the confirmation page — a false negative that turned every such
    // application into a retry-loop today (verified via pracuj-step2-
    // no-submit-button evidence 2026-04-19).
    //
    // Scoped to pracuj hosts to avoid the regression we hit earlier on
    // employer ATS pages (HIBERUS Traffit matched "dziękujemy" in its footer).
    const autoSubmitted = await page.evaluate(() => {
      try {
        const host = location.hostname;
        if (host === 'dziekujemy.pracuj.pl') return { yes: true, reason: 'dziekujemy-host' };
        if (!host.endsWith('pracuj.pl')) return { yes: false };
        // Fixes (team audit #2 + #6):
        //  - Narrow "Udało się zaaplikować" to require a scope marker ("na to
        //    stanowisko" / "do tej oferty" / end-of-sentence) so a gamification
        //    banner like "Udało się zaaplikować do 12 ofert w tym miesiącu!"
        //    on a regular www.pracuj.pl page does NOT false-fire.
        //  - Allow "Aplikacja wysłana" without "została" (A/B copy variant).
        const text = document.body?.innerText || '';
        const re = /Udało się zaaplikować(?:\s+(?:na to stanowisko|do tej oferty)\b|[.!]?\s*(?:\n|$))|Aplikacja (?:została )?wysłana\b|Twoje CV zostało wysłane\b/i;
        const m = text.match(re);
        return m ? { yes: true, reason: 'confirmation-text:' + String(m[0]).slice(0, 40) } : { yes: false };
      } catch { return { yes: false }; }
    });
    if (autoSubmitted.yes) {
      console.log(`[pracuj] Pracuj auto-submitted — on confirmation page (${autoSubmitted.reason}).`);
      const evidence = await this.captureStep2Evidence(page, 'submitted-dziekujemy');
      this._applyResult = { confirmation: 'submitted_dziekujemy', submitConfirmationScreenshot: evidence.screenshot };
      console.log(`[pracuj] Submit confirmation screenshot: ${evidence.screenshot}`);
      return;
    }

    const submitted = await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button, input[type="submit"], a[role="button"]'));
      const submitBtn = btns.find(b => {
        const text = (b.textContent || b.value || '').trim().toLowerCase();
        return text.includes('wyślij') || text.includes('send') || text.includes('aplikuj') ||
               text.includes('submit') || text.includes('zatwierdź') || text.includes('potwierdź') ||
               text.includes('dalej') || text.includes('prześlij') || text.includes('kontynuuj');
      });
      if (submitBtn && !submitBtn.disabled) { submitBtn.click(); return true; }
      return false;
    });

    if (!submitted) {
      // Per CLAUDE.md Debugging Discipline: capture PNG + HTML + button
      // inventory JSON before throwing so the next debugging round has
      // actual evidence instead of just the error string.
      const evidence = await this.captureStep2Evidence(page, 'step2-no-submit-button');
      throw new ApplyError('Could not find Submit button on Pracuj.pl', {
        portal: this.portal, retryable: true,
        screenshot: evidence.screenshot,
        htmlSnapshot: evidence.html,
        evidence: `domInventory=${evidence.json}`
      });
    }

    await this.humanDelay(2000, 3000);
    const evidence = await this.captureStep2Evidence(page, 'submitted-step2');
    this._applyResult = { submitConfirmationScreenshot: evidence.screenshot };
    console.log(`[pracuj] Submit confirmation screenshot: ${evidence.screenshot}`);
  }

  /**
   * Capture the current Puppeteer page as PNG + HTML + a structured JSON
   * inventory of every button/link/input so a future debugging pass has
   * enough to work with. Non-fatal — returns whatever it managed to write.
   */
  /**
   * Pracuj-scoped wrapper around BaseApplier.captureEvidence (team audit #8).
   * Prepends "pracuj-" to the stage tag for grepability; otherwise identical.
   */
  async captureStep2Evidence(page, stage = 'step2') {
    const result = await this.captureEvidence(page, `pracuj-${stage}`);
    console.log(`[pracuj] ${stage} evidence captured: ${result.screenshot}, ${result.html}, ${result.json}`);
    return result;
  }

  async verifySubmission(page) {
    const result = await page.evaluate(() => {
      const text = document.body?.innerText || '';
      if (text.includes('Aplikacja została wysłana') || text.includes('Twoje CV zostało') ||
          text.includes('Wysłano') || text.includes('Application sent') ||
          text.includes('Dziękujemy') || text.includes('Pokaż więcej ofert')) {
        return 'submitted';
      }
      const errors = document.querySelectorAll('.error, .alert-danger, [role="alert"]');
      for (const err of errors) {
        const msg = err.textContent?.trim();
        if (msg && msg.length > 5) return `error: ${msg}`;
      }
      return 'unknown';
    });

    if (result.startsWith('error:')) {
      const evidence = await this.captureStep2Evidence(page, 'step2-form-error');
      throw new ApplyError(`Pracuj.pl error: ${result}`, {
        portal: this.portal, retryable: false,
        screenshot: evidence.screenshot,
        htmlSnapshot: evidence.html
      });
    }

    console.log(`[pracuj] Application result: ${result}`);
    return result;
  }
}
