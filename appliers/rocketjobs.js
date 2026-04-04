// RocketJobs applier — sister company to JustJoin.it, similar flow
import { BaseApplier, ApplyError } from './base.js';

export class RocketJobsApplier extends BaseApplier {
  constructor(portal, credentials, browser) {
    super(portal, credentials, browser);
    this.loginUrl = 'https://rocketjobs.pl/login';
    this.portalDomain = 'rocketjobs.pl';
  }

  getPortalHomeUrl() { return 'https://rocketjobs.pl/'; }

  async login(page) {
    await this.loginViaCookies(page);
  }

  async navigateToJob(page, queueItem) {
    const jobUrl = queueItem.jobUrl || queueItem.url;
    if (!jobUrl) throw new ApplyError('No job URL', { portal: this.portal, retryable: false });

    console.log(`[rocketjobs] Navigating to ${jobUrl}`);
    await page.goto(jobUrl, { waitUntil: 'networkidle2', timeout: 20000 });
    await this.humanDelay(1000, 2000);
    await this.dismissCookies(page);

    const is404 = await page.evaluate(() => {
      const text = document.body?.innerText?.toLowerCase() || '';
      return text.includes('not found') || text.includes('nie znaleziono');
    });
    if (is404) {
      throw new ApplyError('Job not found on RocketJobs', {
        portal: this.portal, retryable: false, errorType: 'expired'
      });
    }
  }

  async fillApplication(page, queueItem) {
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
      throw new ApplyError('Could not find Apply button on RocketJobs', {
        portal: this.portal, retryable: true
      });
    }

    await this.humanDelay(2000, 3000);

    if (this.isExternalRedirect(page.url(), this.portalDomain)) {
      throw new ApplyError(`External redirect: ${page.url()}`, {
        portal: this.portal, retryable: false, requiresHuman: true, errorType: 'external'
      });
    }

    // Fill form fields (similar to JustJoin)
    await page.evaluate((profile, email) => {
      const inputs = document.querySelectorAll('input[type="text"], input[type="email"]');
      inputs.forEach(input => {
        const label = input.closest('div')?.querySelector('label')?.textContent?.toLowerCase() || '';
        const ph = (input.placeholder || '').toLowerCase();
        if ((label.includes('name') || label.includes('imię') || ph.includes('name')) && !input.value) {
          input.value = profile?.name || '';
          input.dispatchEvent(new Event('input', { bubbles: true }));
        }
        if ((label.includes('email') || ph.includes('email')) && !input.value) {
          input.value = email;
          input.dispatchEvent(new Event('input', { bubbles: true }));
        }
      });
    }, queueItem.profile || {}, this.credentials.email);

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
        console.log('[rocketjobs] CV uploaded');
        await this.humanDelay(1000, 2000);
      } catch (err) {
        console.warn('[rocketjobs] CV upload failed:', err.message);
      }
    }
  }

  async submitApplication(page) {
    console.log('[rocketjobs] Submitting...');
    await this.humanDelay(500, 1000);

    const submitted = await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      const btn = btns.find(b => {
        const text = (b.textContent || '').trim().toLowerCase();
        return text.includes('send') || text.includes('submit') || text.includes('wyślij') || text.includes('aplikuj');
      });
      if (btn && !btn.disabled) { btn.click(); return true; }
      return false;
    });

    if (!submitted) {
      throw new ApplyError('Could not submit on RocketJobs', { portal: this.portal, retryable: true });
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
    console.log(`[rocketjobs] Result: ${result}`);
    return result;
  }
}
