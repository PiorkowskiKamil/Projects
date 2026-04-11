// BulldogJob applier — handles external redirects
import { BaseApplier, ApplyError } from './base.js';

export class BulldogJobApplier extends BaseApplier {
  constructor(portal, credentials, browser) {
    super(portal, credentials, browser);
    this.portalDomain = 'bulldogjob.pl';
  }

  async login(page) {
    // BulldogJob may not require login for applying
    // Most jobs redirect to external company sites
    console.log('[bulldogjob] Login step — BulldogJob typically redirects externally');
  }

  async navigateToJob(page, queueItem) {
    const jobUrl = queueItem.jobUrl || queueItem.url;
    if (!jobUrl) throw new ApplyError('No job URL', { portal: this.portal, retryable: false });

    console.log(`[bulldogjob] Navigating to ${jobUrl}`);
    await page.goto(jobUrl, { waitUntil: 'networkidle2', timeout: 20000 });
    await this.humanDelay(1000, 2000);
    await this.dismissCookies(page);

    const is404 = await page.evaluate(() => {
      const text = document.body?.innerText?.toLowerCase() || '';
      return text.includes('not found') || text.includes('nie znaleziono') ||
             document.title.toLowerCase().includes('404');
    });
    if (is404) {
      throw new ApplyError('Job not found on BulldogJob', {
        portal: this.portal, retryable: false, errorType: 'expired'
      });
    }
  }

  async fillApplication(page, queueItem) {
    // Click Apply button
    const applyClicked = await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button, a'));
      const applyBtn = btns.find(b => {
        const text = (b.textContent || '').trim().toLowerCase();
        return text.includes('apply') || text.includes('aplikuj') || text.includes('respond');
      });
      if (applyBtn) { applyBtn.click(); return true; }
      return false;
    });

    if (!applyClicked) {
      throw new ApplyError('Could not find Apply button on BulldogJob', {
        portal: this.portal, retryable: true
      });
    }

    await this.humanDelay(2000, 3000);

    // BulldogJob typically redirects to external sites — pre-fetch then use AI form filler
    const currentUrl = page.url();
    if (this.isExternalRedirect(currentUrl, this.portalDomain)) {
      console.log(`[bulldogjob] External redirect to ${currentUrl} — pre-fetching via Firecrawl`);
      const prefetch = await this.prefetchWithFirecrawl(currentUrl);
      if (prefetch.success) {
        queueItem._prefetchedFormFields = prefetch.formFields;
        console.log(`[bulldogjob] Firecrawl pre-fetch succeeded — ${prefetch.formFields.length} form fields mapped`);
      }
      await this.fillExternalForm(page, queueItem);
      return; // fillExternalForm handles everything including CV upload
    }

    // If we're still on BulldogJob (rare), try to fill the form
    if (queueItem.coverLetter) {
      await page.evaluate((cl) => {
        const ta = document.querySelector('textarea');
        if (ta) {
          ta.value = cl;
          ta.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }, queueItem.coverLetter);
    }
  }

  async uploadCV(page, pdfPath) {
    if (!pdfPath) return;
    const fileInput = await page.$('input[type="file"]');
    if (fileInput) {
      try {
        await fileInput.uploadFile(pdfPath);
        console.log('[bulldogjob] CV uploaded');
        await this.humanDelay(1000, 2000);
      } catch (err) {
        console.warn('[bulldogjob] CV upload failed:', err.message);
      }
    }
  }

  async submitApplication(page) {
    const submitted = await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      const btn = btns.find(b => {
        const text = (b.textContent || '').trim().toLowerCase();
        return text.includes('send') || text.includes('submit') || text.includes('wyślij');
      });
      if (btn && !btn.disabled) { btn.click(); return true; }
      return false;
    });

    if (!submitted) {
      throw new ApplyError('Could not find a submit button on application page', {
        portal: this.portal, retryable: true, requiresHuman: false, errorType: 'unknown'
      });
    }
    await this.humanDelay(2000, 3000);
  }

  async verifySubmission(page) {
    const result = await page.evaluate(() => {
      const text = document.body?.innerText || '';
      if (text.includes('sent') || text.includes('wysłano') || text.includes('dziękujemy')) {
        return 'submitted';
      }
      return 'unknown';
    });
    console.log(`[bulldogjob] Result: ${result}`);
    return result;
  }
}
