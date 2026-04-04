// NoFluffJobs applier
import { BaseApplier, ApplyError } from './base.js';

export class NoFluffJobsApplier extends BaseApplier {
  constructor(portal, credentials, browser) {
    super(portal, credentials, browser);
    this.loginUrl = 'https://nofluffjobs.com/login';
    this.portalDomain = 'nofluffjobs.com';
  }

  getPortalHomeUrl() { return 'https://nofluffjobs.com/'; }

  async login(page) {
    await this.loginViaCookies(page);
  }

  async navigateToJob(page, queueItem) {
    const jobUrl = queueItem.jobUrl || queueItem.url;
    if (!jobUrl) throw new ApplyError('No job URL', { portal: this.portal, retryable: false });

    console.log(`[nofluffjobs] Navigating to ${jobUrl}`);
    await page.goto(jobUrl, { waitUntil: 'networkidle2', timeout: 20000 });
    await this.humanDelay(1000, 2000);
    await this.dismissCookies(page);

    const is404 = await page.evaluate(() => {
      const text = document.body?.innerText?.toLowerCase() || '';
      return text.includes('not found') || text.includes('nie znaleziono') ||
             text.includes('expired') || text.includes('wygasła');
    });
    if (is404) {
      throw new ApplyError('Job not found on NoFluffJobs', {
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
      throw new ApplyError('Could not find Apply button on NoFluffJobs', {
        portal: this.portal, retryable: true
      });
    }

    await this.humanDelay(2000, 3000);

    if (this.isExternalRedirect(page.url(), this.portalDomain)) {
      throw new ApplyError(`External redirect: ${page.url()}`, {
        portal: this.portal, retryable: false, requiresHuman: true, errorType: 'external'
      });
    }

    // NoFluffJobs may ask for salary expectations
    await page.evaluate((profile) => {
      // Fill salary field if present
      const inputs = document.querySelectorAll('input[type="number"], input[type="text"]');
      inputs.forEach(input => {
        const label = input.closest('div')?.querySelector('label')?.textContent?.toLowerCase() || '';
        if ((label.includes('salary') || label.includes('wynagrodzenie') || label.includes('oczekiwania')) && !input.value) {
          const salary = profile?.minSalary || 15000;
          input.value = salary;
          input.dispatchEvent(new Event('input', { bubbles: true }));
        }
      });
    }, queueItem.profile || {});

    // Fill cover letter / message
    if (queueItem.coverLetter) {
      await page.evaluate((cl) => {
        const textareas = Array.from(document.querySelectorAll('textarea'));
        const field = textareas.find(t => {
          const label = t.closest('div')?.querySelector('label')?.textContent?.toLowerCase() || '';
          return label.includes('message') || label.includes('cover') || label.includes('wiadomość') || !t.value;
        });
        if (field) {
          field.value = cl;
          field.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }, queueItem.coverLetter);
      console.log('[nofluffjobs] Cover letter filled');
    }

    // Check consent checkboxes
    await page.evaluate(() => {
      document.querySelectorAll('input[type="checkbox"]').forEach(cb => {
        if (!cb.checked && (cb.hasAttribute('required') ||
            cb.closest('label')?.textContent?.toLowerCase().includes('zgadzam'))) {
          cb.click();
        }
      });
    });
  }

  async uploadCV(page, pdfPath) {
    if (!pdfPath) return;
    const fileInput = await page.$('input[type="file"]');
    if (fileInput) {
      try {
        await fileInput.uploadFile(pdfPath);
        console.log('[nofluffjobs] CV uploaded');
        await this.humanDelay(1000, 2000);
      } catch (err) {
        console.warn('[nofluffjobs] CV upload failed:', err.message);
      }
    }
  }

  async submitApplication(page) {
    console.log('[nofluffjobs] Submitting...');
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
      throw new ApplyError('Could not submit on NoFluffJobs', { portal: this.portal, retryable: true });
    }
    await this.humanDelay(2000, 3000);
  }

  async verifySubmission(page) {
    const result = await page.evaluate(() => {
      const text = document.body?.innerText || '';
      if (text.includes('Application sent') || text.includes('Aplikacja wysłana') ||
          text.includes('Thank you') || text.includes('Dziękujemy') || text.includes('Success')) {
        return 'submitted';
      }
      return 'unknown';
    });
    console.log(`[nofluffjobs] Result: ${result}`);
    return result;
  }
}
