// Indeed applier — handles mixed external/internal apply flows
import { BaseApplier, ApplyError } from './base.js';

export class IndeedApplier extends BaseApplier {
  constructor(portal, credentials, browser) {
    super(portal, credentials, browser);
    this.loginUrl = 'https://secure.indeed.com/account/login';
    this.portalDomain = 'indeed.com';
  }

  getPortalHomeUrl() { return 'https://www.indeed.com/'; }

  async isLoggedIn(page) {
    const url = page.url().toLowerCase();
    return !url.includes('login') && !url.includes('/account') && !url.includes('secure.indeed');
  }

  async login(page) {
    await this.loginViaCookies(page);
  }

  async navigateToJob(page, queueItem) {
    const jobUrl = queueItem.jobUrl || queueItem.url;
    if (!jobUrl) throw new ApplyError('No job URL', { portal: this.portal, retryable: false });

    console.log(`[indeed] Navigating to ${jobUrl}`);
    await page.goto(jobUrl, { waitUntil: 'networkidle2', timeout: 20000 });
    await this.humanDelay(1000, 2000);
    await this.dismissCookies(page);

    const is404 = await page.evaluate(() => {
      const text = document.body?.innerText?.toLowerCase() || '';
      return text.includes('this job has expired') || text.includes('no longer available') ||
             text.includes('oferta wygasła');
    });
    if (is404) {
      throw new ApplyError('Job expired on Indeed', {
        portal: this.portal, retryable: false, errorType: 'expired'
      });
    }
  }

  async fillApplication(page, queueItem) {
    // Wait up to 8s for the apply button to render (Indeed loads it asynchronously)
    try {
      await page.waitForFunction(() => {
        const els = Array.from(document.querySelectorAll('button, a'));
        return els.some(b => {
          const text = (b.textContent || '').trim().toLowerCase();
          return text.includes('apply now') || text.includes('apply on indeed') ||
                 text.includes('aplikuj') || text === 'apply';
        });
      }, { timeout: 8000 });
    } catch {
      console.warn('[indeed] Apply button did not appear within 8s');
    }

    // Click Apply button
    const applyClicked = await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button, a'));
      const applyBtn = btns.find(b => {
        const text = (b.textContent || '').trim().toLowerCase();
        return text.includes('apply now') || text.includes('apply on indeed') ||
               text.includes('aplikuj') || text === 'apply';
      });
      if (applyBtn) { applyBtn.click(); return true; }
      return false;
    });

    if (!applyClicked) {
      throw new ApplyError('Could not find Apply button on Indeed', {
        portal: this.portal, retryable: true
      });
    }

    await this.humanDelay(2000, 3000);

    // Check for external redirect (very common on Indeed) — use AI form filler
    const currentUrl = page.url();
    if (this.isExternalRedirect(currentUrl, this.portalDomain) &&
        !currentUrl.includes('indeed.com')) {
      console.log(`[indeed] External redirect to ${currentUrl} — pre-fetching via Firecrawl`);
      const prefetch = await this.prefetchWithFirecrawl(currentUrl);
      if (prefetch.success) {
        queueItem._prefetchedFormFields = prefetch.formFields;
        console.log(`[indeed] Firecrawl pre-fetch succeeded — ${prefetch.formFields.length} form fields mapped`);
      }
      await this.fillExternalForm(page, queueItem);
      return; // fillExternalForm handles everything
    }

    // If we're on Indeed Apply, fill the multi-step form
    // Indeed Apply typically has: contact info → resume → additional questions

    // Upload resume
    const fileInput = await page.$('input[type="file"]');
    if (fileInput && queueItem.cvPdfPath) {
      try {
        await fileInput.uploadFile(queueItem.cvPdfPath);
        console.log('[indeed] CV uploaded');
        await this.humanDelay(1000, 2000);
      } catch (err) {
        console.warn('[indeed] CV upload failed:', err.message);
      }
    }

    // Fill cover letter
    if (queueItem.coverLetter) {
      await page.evaluate((cl) => {
        const textareas = Array.from(document.querySelectorAll('textarea'));
        const field = textareas.find(t => {
          const label = t.closest('div')?.querySelector('label')?.textContent?.toLowerCase() || '';
          return label.includes('cover') || label.includes('message') || label.includes('letter');
        });
        if (field) {
          field.value = cl;
          field.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }, queueItem.coverLetter);
    }

    // Process multi-step (Indeed has Continue buttons between steps) — 30s timeout
    let steps = 5;
    const deadline = Date.now() + 30000;
    while (steps-- > 0) {
      if (Date.now() > deadline) {
        console.warn('[indeed] Multi-step form timeout reached');
        break;
      }

      const hasSubmit = await page.evaluate(() => {
        return !!Array.from(document.querySelectorAll('button')).find(b =>
          (b.textContent || '').toLowerCase().includes('submit'));
      });
      if (hasSubmit) break;

      const advanced = await page.evaluate(() => {
        const btns = Array.from(document.querySelectorAll('button'));
        const btn = btns.find(b => {
          const text = (b.textContent || '').toLowerCase();
          return text.includes('continue') || text.includes('next') || text.includes('dalej');
        });
        if (btn && !btn.disabled) { btn.click(); return true; }
        return false;
      });
      if (!advanced) break;
      await this.humanDelay(1500, 2500);
    }
  }

  async uploadCV(page, pdfPath) {
    // Handled in fillApplication
  }

  async submitApplication(page) {
    console.log('[indeed] Submitting...');
    await this.humanDelay(500, 1000);

    const submitted = await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      const btn = btns.find(b => {
        const text = (b.textContent || '').trim().toLowerCase();
        return text.includes('submit') || text.includes('apply') || text.includes('wyślij');
      });
      if (btn && !btn.disabled) { btn.click(); return true; }
      return false;
    });

    if (!submitted) {
      throw new ApplyError('Could not submit on Indeed', { portal: this.portal, retryable: true });
    }
    await this.humanDelay(2000, 3000);
  }

  async verifySubmission(page) {
    const result = await page.evaluate(() => {
      const text = document.body?.innerText || '';
      if (text.includes('Application submitted') || text.includes('applied') ||
          text.includes('Thank you') || text.includes('Dziękujemy')) {
        return 'submitted';
      }
      return 'unknown';
    });
    console.log(`[indeed] Result: ${result}`);
    return result;
  }
}
