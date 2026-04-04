// Pracuj.pl applier — leverages existing Puppeteer+stealth infrastructure
import { BaseApplier, ApplyError } from './base.js';

export class PracujApplier extends BaseApplier {
  constructor(portal, credentials, browser) {
    super(portal, credentials, browser);
    this.loginUrl = 'https://login.pracuj.pl/';
    this.portalDomain = 'pracuj.pl';
  }

  async setupPage(page) {
    await super.setupPage(page);
    // Pracuj.pl uses Cloudflare — need extra handling
    page.removeAllListeners('request');
    await page.setRequestInterception(true);
    page.on('request', req => {
      const type = req.resourceType();
      if (['image', 'font', 'media'].includes(type)) req.abort();
      else req.continue();
    });
  }

  getPortalHomeUrl() { return 'https://www.pracuj.pl/'; }

  async login(page) {
    await this.loginViaCookies(page);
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

    console.log(`[pracuj] Navigating to ${jobUrl}`);
    await page.goto(jobUrl, { waitUntil: 'networkidle2', timeout: 25000 });
    await this.handleCloudflare(page);
    await this.humanDelay(1000, 2000);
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

    const submitted = await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      const submitBtn = btns.find(b => {
        const text = (b.textContent || '').trim().toLowerCase();
        return text.includes('wyślij') || text.includes('send') || text.includes('aplikuj') ||
               text.includes('submit') || text.includes('zatwierdź');
      });
      if (submitBtn && !submitBtn.disabled) {
        submitBtn.click();
        return true;
      }
      return false;
    });

    if (!submitted) {
      throw new ApplyError('Could not find Submit button on Pracuj.pl', {
        portal: this.portal, retryable: true
      });
    }

    await this.humanDelay(2000, 3000);
  }

  async verifySubmission(page) {
    const result = await page.evaluate(() => {
      const text = document.body?.innerText || '';
      if (text.includes('Aplikacja została wysłana') || text.includes('Twoje CV zostało') ||
          text.includes('Wysłano') || text.includes('Application sent') ||
          text.includes('Dziękujemy')) {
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
      throw new ApplyError(`Pracuj.pl error: ${result}`, {
        portal: this.portal, retryable: false
      });
    }

    console.log(`[pracuj] Application result: ${result}`);
    return result;
  }
}
