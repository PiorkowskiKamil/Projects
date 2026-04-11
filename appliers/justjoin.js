// JustJoin.it applier
import { BaseApplier, ApplyError } from './base.js';

export class JustJoinApplier extends BaseApplier {
  constructor(portal, credentials, browser) {
    super(portal, credentials, browser);
    this.loginUrl = 'https://justjoin.it/login';
    this.portalDomain = 'justjoin.it';
  }

  getPortalHomeUrl() { return 'https://justjoin.it/'; }

  async login(page) {
    await this.loginViaCookies(page);
  }

  async navigateToJob(page, queueItem) {
    let jobUrl = queueItem.jobUrl || queueItem.url;
    if (!jobUrl) throw new ApplyError('No job URL', { portal: this.portal, retryable: false });

    // JustJoin URLs: /offers/slug → /job-offer/slug
    if (jobUrl.includes('/offers/')) {
      jobUrl = jobUrl.replace('/offers/', '/job-offer/');
    }

    console.log(`[justjoin] Navigating to ${jobUrl}`);
    await page.goto(jobUrl, { waitUntil: 'networkidle2', timeout: 20000 });
    await this.humanDelay(1000, 2000);
    await this.dismissCookies(page);

    const is404 = await page.evaluate(() => {
      const text = document.body?.innerText?.toLowerCase() || '';
      return text.includes('not found') || text.includes('nie znaleziono') ||
             document.title.toLowerCase().includes('404');
    });
    if (is404) {
      throw new ApplyError('Job not found on JustJoin.it', {
        portal: this.portal, retryable: false, errorType: 'expired'
      });
    }
  }

  async fillApplication(page, queueItem) {
    // Check if already applied before attempting
    if (await this.detectAlreadyApplied(page)) {
      throw new ApplyError('Already applied to this job on JustJoin.it', {
        portal: this.portal, retryable: false, errorType: 'duplicate'
      });
    }

    // Click Apply button
    const applyClicked = await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button, a'));
      const applyBtn = btns.find(b => {
        const text = (b.textContent || '').trim().toLowerCase();
        return text.includes('apply') || text.includes('aplikuj');
      });
      if (applyBtn) { applyBtn.click(); return true; }
      return false;
    });

    if (!applyClicked) {
      throw new ApplyError('Could not find Apply button on JustJoin.it', {
        portal: this.portal, retryable: true
      });
    }

    await this.humanDelay(1000, 1500);

    // Check for external redirect before attempting to fill
    if (this.isExternalRedirect(page.url(), this.portalDomain)) {
      throw new ApplyError(`External application redirect: ${page.url()}`, {
        portal: this.portal, retryable: false, requiresHuman: true, errorType: 'external'
      });
    }

    // Wait for form fields to appear in the modal
    try {
      await page.waitForFunction(() => {
        const fields = document.querySelectorAll('input[type="text"], input[type="email"], textarea, input[type="file"]');
        return fields.length > 0;
      }, { timeout: 8000 });
    } catch {
      console.warn('[justjoin] Form fields did not appear within 8s — proceeding anyway');
    }

    // Detect CAPTCHA before filling
    const captcha = await this.detectCaptcha(page);
    if (captcha.type !== 'none' && captcha.requiresHuman) {
      await this.screenshotOnError(page, `captcha-justjoin-${captcha.type}`);
      throw new ApplyError(`CAPTCHA detected (${captcha.type}) — requires manual intervention`, {
        portal: this.portal, retryable: false, requiresHuman: true, errorType: 'captcha'
      });
    }

    // Fill form fields
    // Name
    await page.evaluate((profile) => {
      const inputs = document.querySelectorAll('input[type="text"]');
      inputs.forEach(input => {
        const label = input.closest('div')?.querySelector('label')?.textContent?.toLowerCase() || '';
        const ph = (input.placeholder || '').toLowerCase();
        if ((label.includes('name') || label.includes('imię') || ph.includes('name')) && !input.value) {
          input.value = profile?.name || '';
          input.dispatchEvent(new Event('input', { bubbles: true }));
        }
      });
    }, queueItem.profile || {});

    // Email
    await page.evaluate((email) => {
      const inputs = document.querySelectorAll('input[type="email"], input[type="text"]');
      inputs.forEach(input => {
        const label = input.closest('div')?.querySelector('label')?.textContent?.toLowerCase() || '';
        const ph = (input.placeholder || '').toLowerCase();
        if ((label.includes('email') || label.includes('e-mail') || ph.includes('email')) && !input.value) {
          input.value = email;
          input.dispatchEvent(new Event('input', { bubbles: true }));
        }
      });
    }, queueItem.profile?.email || this.credentials.email);

    // Cover letter / message
    if (queueItem.coverLetter) {
      await page.evaluate((cl) => {
        const textareas = Array.from(document.querySelectorAll('textarea'));
        const field = textareas.find(t => {
          const label = t.closest('div')?.querySelector('label')?.textContent?.toLowerCase() || '';
          return !t.value || label.includes('message') || label.includes('cover') || label.includes('wiadomość');
        });
        if (field) {
          field.value = cl;
          field.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }, queueItem.coverLetter);
      console.log('[justjoin] Cover letter filled');
    }
  }

  async uploadCV(page, pdfPath) {
    if (!pdfPath) return;
    const fileInput = await page.$('input[type="file"]');
    if (fileInput) {
      try {
        await fileInput.uploadFile(pdfPath);
        console.log('[justjoin] CV uploaded');
        await this.humanDelay(1000, 2000);
      } catch (err) {
        console.warn('[justjoin] CV upload failed:', err.message);
      }
    }
  }

  async submitApplication(page) {
    console.log('[justjoin] Submitting...');
    await this.humanDelay(500, 1000);

    const submitted = await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      const btn = btns.find(b => {
        const text = (b.textContent || '').trim().toLowerCase();
        return text.includes('send') || text.includes('submit') || text.includes('wyślij') ||
               text.includes('apply') || text.includes('aplikuj');
      });
      if (btn && !btn.disabled) { btn.click(); return true; }
      return false;
    });

    if (!submitted) {
      throw new ApplyError('Could not submit on JustJoin.it', { portal: this.portal, retryable: true });
    }
    await this.humanDelay(2000, 3000);
  }

  async verifySubmission(page) {
    const result = await page.evaluate(() => {
      const text = document.body?.innerText || '';
      if (text.includes('Application sent') || text.includes('Aplikacja wysłana') ||
          text.includes('Thank you') || text.includes('Dziękujemy')) {
        return 'submitted';
      }
      return 'unknown';
    });
    console.log(`[justjoin] Application result: ${result}`);
    return result;
  }
}
