// LinkedIn Easy Apply applier
import { BaseApplier, ApplyError } from './base.js';

export class LinkedInApplier extends BaseApplier {
  constructor(portal, credentials, browser) {
    super(portal, credentials, browser);
    this.loginUrl = 'https://www.linkedin.com/login';
    this.portalDomain = 'linkedin.com';
  }

  getPortalHomeUrl() { return 'https://www.linkedin.com/feed/'; }

  async isLoggedIn(page) {
    const url = page.url().toLowerCase();
    return !url.includes('/login') && !url.includes('/authwall') &&
           !url.includes('/checkpoint') && !url.includes('/uas/');
  }

  async login(page) {
    await this.loginViaCookies(page);
  }

  async navigateToJob(page, queueItem) {
    const jobUrl = queueItem.jobUrl || queueItem.url;
    if (!jobUrl) {
      throw new ApplyError('No job URL provided', { portal: this.portal, retryable: false });
    }

    console.log(`[linkedin] Navigating to ${jobUrl}`);
    await page.goto(jobUrl, { waitUntil: 'networkidle2', timeout: 20000 });
    await this.humanDelay(1000, 2000);
    await this.dismissCookies(page);

    // Check if job still exists
    const is404 = await page.evaluate(() => {
      const text = document.body?.innerText?.toLowerCase() || '';
      return text.includes('no longer accepting') || text.includes('no longer available') ||
             text.includes('page not found') || document.title.includes('Page not found');
    });
    if (is404) {
      throw new ApplyError('Job listing is no longer available', {
        portal: this.portal, retryable: false, errorType: 'expired'
      });
    }

    // Check if already applied
    if (await this.detectAlreadyApplied(page)) {
      throw new ApplyError('Already applied to this job', {
        portal: this.portal, retryable: false, errorType: 'duplicate'
      });
    }
  }

  async fillApplication(page, queueItem) {
    // Find and click Easy Apply button
    const easyApplyBtn = await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('button'));
      const easyApply = buttons.find(b => {
        const text = (b.textContent || '').trim().toLowerCase();
        return text.includes('easy apply') || text.includes('simple apply');
      });
      if (easyApply) {
        easyApply.click();
        return true;
      }
      // Also check for specific class patterns
      const btn = document.querySelector('.jobs-apply-button, [data-control-name="jobdetail_send_application"]');
      if (btn) { btn.click(); return true; }
      return false;
    });

    if (!easyApplyBtn) {
      // Check if this is an external apply
      const externalLink = await page.evaluate(() => {
        const btn = document.querySelector('a[href*="externalApply"], a.jobs-apply-button');
        return btn?.href || null;
      });
      if (externalLink) {
        throw new ApplyError(`External application required: ${externalLink}`, {
          portal: this.portal, retryable: false, requiresHuman: true, errorType: 'external'
        });
      }
      throw new ApplyError('Could not find Easy Apply button', {
        portal: this.portal, retryable: false
      });
    }

    console.log('[linkedin] Easy Apply modal opened');
    await this.humanDelay(1500, 2500);

    // Process multi-step form
    let maxSteps = 8;
    while (maxSteps-- > 0) {
      // Check for submit button (final step)
      const isLastStep = await page.evaluate(() => {
        const btns = Array.from(document.querySelectorAll('button'));
        return btns.some(b => {
          const text = (b.textContent || '').trim().toLowerCase();
          return text.includes('submit application') || text.includes('submit') ||
                 text.includes('wyślij aplikację');
        });
      });

      if (isLastStep) {
        console.log('[linkedin] Reached submit step');
        break;
      }

      // Handle current step — fill any visible form fields
      await this.fillCurrentStep(page, queueItem);

      // Click Next/Continue/Review
      const advanced = await page.evaluate(() => {
        const btns = Array.from(document.querySelectorAll('button'));
        const nextBtn = btns.find(b => {
          const text = (b.textContent || '').trim().toLowerCase();
          return text.includes('next') || text.includes('continue') ||
                 text.includes('review') || text.includes('dalej');
        });
        if (nextBtn && !nextBtn.disabled) {
          nextBtn.click();
          return true;
        }
        return false;
      });

      if (!advanced) {
        console.log('[linkedin] No Next button found — may be single step');
        break;
      }

      await this.humanDelay(1000, 2000);
    }
  }

  async fillCurrentStep(page, queueItem) {
    // Upload resume if file input is visible
    const fileInput = await page.$('input[type="file"]');
    if (fileInput && queueItem.cvPdfPath) {
      try {
        const absPath = queueItem.cvPdfPath.startsWith('data/')
          ? queueItem.cvPdfPath  // relative path, Puppeteer handles it
          : queueItem.cvPdfPath;
        await fileInput.uploadFile(absPath);
        console.log('[linkedin] CV uploaded');
        await this.humanDelay(1000, 1500);
      } catch (err) {
        console.warn('[linkedin] CV upload failed:', err.message);
      }
    }

    // Fill cover letter textarea if present
    const hasClField = await page.evaluate((cl) => {
      const textareas = Array.from(document.querySelectorAll('textarea'));
      const clField = textareas.find(t => {
        const label = t.closest('div')?.querySelector('label')?.textContent?.toLowerCase() || '';
        const placeholder = (t.placeholder || '').toLowerCase();
        return label.includes('cover') || label.includes('letter') || label.includes('message') ||
               label.includes('list motywacyjny') || placeholder.includes('cover') ||
               placeholder.includes('additional');
      });
      if (clField && cl) {
        clField.value = cl;
        clField.dispatchEvent(new Event('input', { bubbles: true }));
        clField.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      }
      return false;
    }, queueItem.coverLetter || '');
    if (hasClField) console.log('[linkedin] Cover letter filled');

    // Handle custom questions (text inputs, selects, radios)
    await this.handleCustomQuestions(page, queueItem);
  }

  async handleCustomQuestions(page, queueItem) {
    // Find unfilled form fields that aren't standard (name/email/phone already filled by LinkedIn)
    const questions = await page.evaluate(() => {
      const results = [];
      // Text/number inputs
      document.querySelectorAll('input[type="text"], input[type="number"], input[type="tel"]').forEach(input => {
        if (input.value) return; // skip pre-filled
        const label = input.closest('.fb-dash-form-element')?.querySelector('label')?.textContent?.trim() ||
                      input.closest('div')?.querySelector('label')?.textContent?.trim() || '';
        if (!label) return;
        results.push({ type: 'text', label, selector: `#${input.id}` || null });
      });
      // Selects
      document.querySelectorAll('select').forEach(sel => {
        if (sel.value && sel.value !== '') return;
        const label = sel.closest('.fb-dash-form-element')?.querySelector('label')?.textContent?.trim() ||
                      sel.closest('div')?.querySelector('label')?.textContent?.trim() || '';
        const options = Array.from(sel.options).map(o => o.text).filter(t => t && t !== 'Select an option');
        if (label && options.length) results.push({ type: 'select', label, options });
      });
      // Radio groups
      const radioGroups = {};
      document.querySelectorAll('input[type="radio"]').forEach(radio => {
        const name = radio.name;
        if (!radioGroups[name]) {
          const label = radio.closest('fieldset')?.querySelector('legend')?.textContent?.trim() || '';
          radioGroups[name] = { type: 'radio', label, options: [] };
        }
        const optLabel = radio.closest('label')?.textContent?.trim() ||
                         radio.nextElementSibling?.textContent?.trim() || '';
        if (optLabel) radioGroups[name].options.push(optLabel);
      });
      Object.values(radioGroups).forEach(g => { if (g.label && g.options.length) results.push(g); });
      return results;
    });

    // Use LLM to answer each question
    for (const q of questions) {
      try {
        const res = await fetch('/api/answer-question', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            question: q.label,
            questionType: q.type,
            profile: queueItem.profile || {},
            job: { title: queueItem.jobTitle, company: queueItem.jobCompany },
            options: q.options
          })
        });
        const { answer } = await res.json();
        if (!answer || answer === 'SKIP') continue;

        await page.evaluate((question, answer) => {
          if (question.type === 'text') {
            const inputs = Array.from(document.querySelectorAll('input[type="text"], input[type="number"], input[type="tel"]'));
            const input = inputs.find(i => {
              const label = i.closest('.fb-dash-form-element')?.querySelector('label')?.textContent?.trim() ||
                            i.closest('div')?.querySelector('label')?.textContent?.trim() || '';
              return label === question.label;
            });
            if (input) {
              input.value = answer;
              input.dispatchEvent(new Event('input', { bubbles: true }));
              input.dispatchEvent(new Event('change', { bubbles: true }));
            }
          } else if (question.type === 'select') {
            const selects = Array.from(document.querySelectorAll('select'));
            const sel = selects.find(s => {
              const label = s.closest('.fb-dash-form-element')?.querySelector('label')?.textContent?.trim() ||
                            s.closest('div')?.querySelector('label')?.textContent?.trim() || '';
              return label === question.label;
            });
            if (sel) {
              const opt = Array.from(sel.options).find(o => o.text.toLowerCase().includes(answer.toLowerCase()));
              if (opt) { sel.value = opt.value; sel.dispatchEvent(new Event('change', { bubbles: true })); }
            }
          } else if (question.type === 'radio') {
            const radios = Array.from(document.querySelectorAll(`input[type="radio"]`));
            const radio = radios.find(r => {
              const optLabel = r.closest('label')?.textContent?.trim() || r.nextElementSibling?.textContent?.trim() || '';
              return optLabel.toLowerCase().includes(answer.toLowerCase());
            });
            if (radio) { radio.click(); }
          }
        }, q, answer);

        console.log(`[linkedin] Answered: "${q.label}" → "${answer}"`);
        await this.humanDelay(300, 600);
      } catch (err) {
        console.warn(`[linkedin] Failed to answer "${q.label}":`, err.message);
      }
    }
  }

  async uploadCV(page, pdfPath) {
    // CV upload is handled in fillCurrentStep — this is a no-op fallback
  }

  async submitApplication(page) {
    console.log('[linkedin] Submitting application...');
    await this.humanDelay(500, 1000);

    const submitted = await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      const submitBtn = btns.find(b => {
        const text = (b.textContent || '').trim().toLowerCase();
        return text.includes('submit application') || text.includes('submit') ||
               text.includes('wyślij aplikację');
      });
      if (submitBtn && !submitBtn.disabled) {
        submitBtn.click();
        return true;
      }
      return false;
    });

    if (!submitted) {
      throw new ApplyError('Could not find or click Submit button', {
        portal: this.portal, retryable: true
      });
    }

    await this.humanDelay(2000, 3000);
  }

  async verifySubmission(page) {
    // Check for success indicators
    const result = await page.evaluate(() => {
      const text = document.body?.innerText || '';
      if (text.includes('Application submitted') || text.includes('Your application was sent') ||
          text.includes('Twoja aplikacja została wysłana')) {
        return 'submitted';
      }
      // Check for error messages
      const errors = document.querySelectorAll('.artdeco-inline-feedback--error, [role="alert"]');
      for (const err of errors) {
        const msg = err.textContent?.trim();
        if (msg) return `error: ${msg}`;
      }
      return 'unknown';
    });

    if (result.startsWith('error:')) {
      throw new ApplyError(`LinkedIn form error: ${result}`, {
        portal: this.portal, retryable: false
      });
    }

    // Dismiss the post-submit modal
    await page.evaluate(() => {
      const dismissBtn = document.querySelector('button[aria-label="Dismiss"], button[data-control-name="done_button"]');
      if (dismissBtn) dismissBtn.click();
    });

    console.log(`[linkedin] Application result: ${result}`);
    return result;
  }
}
