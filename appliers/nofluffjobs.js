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

    // NoFluffJobs may redirect to an external company application page
    if (this.isExternalRedirect(page.url(), this.portalDomain)) {
      const currentUrl = page.url();
      console.log(`[nofluffjobs] External redirect to ${currentUrl} — pre-fetching via Firecrawl`);
      const prefetch = await this.prefetchWithFirecrawl(currentUrl);
      if (prefetch.success) {
        queueItem._prefetchedFormFields = prefetch.formFields;
        console.log(`[nofluffjobs] Firecrawl pre-fetch succeeded — ${prefetch.formFields.length} form fields mapped`);
      }
      await this.fillExternalForm(page, queueItem);
      return; // fillExternalForm handles fields and CV upload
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

    // Fill cover letter / message — find by label context, not generic textarea index
    if (queueItem.coverLetter) {
      const coverEl = await this.findElement(page, [
        'textarea[name*="message"]',
        'textarea[name*="cover"]',
        'textarea[placeholder*="wiadomość"]',
        'textarea[placeholder*="message"]',
        'textarea[placeholder*="cover"]',
      ], 'nofluffjobs-cover-letter');

      if (coverEl) {
        await coverEl.click();
        await coverEl.evaluate(el => { el.value = ''; el.dispatchEvent(new Event('input', { bubbles: true })); });
        await coverEl.type(queueItem.coverLetter, { delay: 10 });
        console.log('[nofluffjobs] Cover letter filled');
      } else {
        // Fallback: find by nearby label text
        const filled = await page.evaluate((cl) => {
          const textareas = Array.from(document.querySelectorAll('textarea'));
          const field = textareas.find(t => {
            const label = t.closest('div,section,form')?.querySelector('label')?.textContent?.toLowerCase() || '';
            const ph = (t.placeholder || '').toLowerCase();
            return label.includes('wiadomość') || label.includes('message') ||
                   label.includes('cover') || ph.includes('wiadomość') || ph.includes('message');
          });
          if (field) {
            field.value = cl;
            field.dispatchEvent(new Event('input', { bubbles: true }));
            return true;
          }
          return false;
        }, queueItem.coverLetter);
        if (filled) console.log('[nofluffjobs] Cover letter filled (fallback)');
      }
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
