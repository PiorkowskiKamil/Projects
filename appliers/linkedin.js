// LinkedIn Easy Apply applier
import { BaseApplier, ApplyError } from './base.js';
import { APP_BASE_URL } from './base-browser.js';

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
    // Wait for LinkedIn SPA to render the apply button (up to 10s)
    try {
      await page.waitForFunction(() => {
        const btns = Array.from(document.querySelectorAll('button'));
        const links = Array.from(document.querySelectorAll('a'));
        return btns.some(b => {
          const t = (b.textContent || '').toLowerCase();
          const l = (b.getAttribute('aria-label') || '').toLowerCase();
          return t.includes('apply') || l.includes('apply');
        }) || links.some(a => {
          const t = (a.textContent || '').toLowerCase();
          return t.includes('apply');
        });
      }, { timeout: 10000 });
    } catch {
      console.warn(`[linkedin] No apply button appeared within 10s`);
    }

    // Detect which apply flow this job uses
    const applyInfo = await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('button'));
      const links = Array.from(document.querySelectorAll('a'));

      // 1. Easy Apply button
      const easyApplyBtn = buttons.find(b => {
        const text = (b.textContent || '').trim().toLowerCase();
        const label = (b.getAttribute('aria-label') || '').toLowerCase();
        return text.includes('easy apply') || text.includes('simple apply') ||
               text.includes('aplikuj teraz') || label.includes('easy apply');
      }) || document.querySelector(
        '.jobs-apply-button--top-card, .jobs-apply-button, [data-control-name="jobdetail_send_application"]'
      );

      if (easyApplyBtn) {
        // Confirm it's actually Easy Apply, not a generic apply button
        const text = (easyApplyBtn.textContent || '').trim().toLowerCase();
        if (text.includes('easy') || text.includes('simple') || text.includes('aplikuj teraz')) {
          return { type: 'easy_apply' };
        }
      }

      // 2. External apply link (redirects to company ATS)
      // LinkedIn wraps external URLs as /safety/go/?url=... redirects
      const externalLink = links.find(a => {
        const href = (a.href || '').toLowerCase();
        const text = (a.textContent || '').trim();
        // Only match standalone "Apply" links, not job cards with long text
        if (text.length > 30) return false;
        const isApply = text.toLowerCase().includes('apply');
        if (!isApply) return false;
        return href.includes('externalapply') || href.includes('external-apply') ||
               href.includes('/safety/go/') || href.includes('easyapply.jobs') ||
               (isApply && !href.includes('linkedin.com/jobs'));
      });
      if (externalLink) {
        // Resolve the actual target URL from LinkedIn's /safety/go/ redirect
        let targetUrl = externalLink.href;
        try {
          const u = new URL(targetUrl);
          const wrapped = u.searchParams.get('url');
          if (wrapped) targetUrl = wrapped;
        } catch {}
        return { type: 'external', url: targetUrl };
      }

      // 3. External apply button that opens a new tab/redirect
      const externalBtn = buttons.find(b => {
        const text = (b.textContent || '').trim().toLowerCase();
        const label = (b.getAttribute('aria-label') || '').toLowerCase();
        return (text.includes('apply') || label.includes('apply')) &&
               !text.includes('easy') && !text.includes('simple');
      });
      if (externalBtn) {
        return { type: 'apply_button' };
      }

      // 4. Any remaining apply element
      if (easyApplyBtn) return { type: 'easy_apply' };

      return { type: 'none' };
    });

    console.log(`[linkedin] Detected apply type: ${applyInfo.type}`);

    if (applyInfo.type === 'external') {
      await this._handleExternalApply(page, queueItem, applyInfo.url);
    } else if (applyInfo.type === 'apply_button') {
      await this._handleApplyButton(page, queueItem);
    } else if (applyInfo.type === 'easy_apply') {
      await this._handleEasyApply(page, queueItem);
    } else {
      await this.screenshotOnError(page, 'linkedin-no-apply-button');
      throw new ApplyError('Could not find any Apply button on this job listing', {
        portal: this.portal, retryable: false
      });
    }
  }

  // ── Easy Apply flow (LinkedIn-hosted multi-step form) ────────
  async _handleEasyApply(page, queueItem) {
    // Click the Easy Apply button
    const clicked = await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      const btn = btns.find(b => {
        const text = (b.textContent || '').trim().toLowerCase();
        return text.includes('easy apply') || text.includes('simple apply') || text.includes('aplikuj teraz');
      }) || document.querySelector(
        '.jobs-apply-button--top-card, .jobs-apply-button, [data-control-name="jobdetail_send_application"]'
      );
      if (btn) { btn.click(); return true; }
      return false;
    });
    if (!clicked) {
      throw new ApplyError('Easy Apply button found but could not click', {
        portal: this.portal, retryable: true
      });
    }

    // Wait for the Easy Apply modal to open
    try {
      await page.waitForSelector(
        '.jobs-easy-apply-modal, [data-test-modal-id="easy-apply-modal"], .jobs-easy-apply-content',
        { timeout: 8000 }
      );
    } catch {
      console.warn('[linkedin] Easy Apply modal did not appear within 8s — proceeding anyway');
    }
    console.log('[linkedin] Easy Apply modal opened');
    await this.humanDelay(1000, 1500);

    // Process multi-step form — 30s total timeout
    let maxSteps = 8;
    const deadline = Date.now() + 30000;
    while (maxSteps-- > 0) {
      if (Date.now() > deadline) {
        console.warn('[linkedin] Multi-step form timeout reached');
        break;
      }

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

      await this.fillCurrentStep(page, queueItem);

      const advanced = await page.evaluate(() => {
        const btns = Array.from(document.querySelectorAll('button'));
        const nextBtn = btns.find(b => {
          const text = (b.textContent || '').trim().toLowerCase();
          return text.includes('next') || text.includes('continue') ||
                 text.includes('review') || text.includes('dalej');
        });
        if (nextBtn && !nextBtn.disabled) { nextBtn.click(); return true; }
        return false;
      });
      if (!advanced) {
        console.log('[linkedin] No Next button found — may be single step');
        break;
      }
      await this.humanDelay(1000, 2000);
    }
  }

  // ── External Apply flow (redirect to company ATS) ────────────
  async _handleExternalApply(page, queueItem, externalUrl) {
    console.log(`[linkedin] External apply — navigating to ${externalUrl}`);

    // Pre-fetch the external page via Firecrawl to map form fields
    const prefetch = await this.prefetchWithFirecrawl(externalUrl);
    if (prefetch.success) {
      queueItem._prefetchedFormFields = prefetch.formFields;
      console.log(`[linkedin] Firecrawl pre-fetch: ${prefetch.formFields.length} form fields found`);
    }

    await page.goto(externalUrl, { waitUntil: 'networkidle2', timeout: 25000 });
    await this.humanDelay(2000, 3000);
    await this.dismissCookies(page);

    // Use the base class AI-driven external form filler
    await this.fillExternalForm(page, queueItem);
    this._externalApplyUsed = true;
  }

  // ── Regular Apply button (clicks through to external or LinkedIn-hosted form) ──
  async _handleApplyButton(page, queueItem) {
    // Click the Apply button — may open new tab or redirect
    const preClickUrl = page.url();

    // Intercept new tab opens — capture the target URL instead
    let popupUrl = null;
    const popupHandler = target => { popupUrl = target.url(); };
    page.browser().on('targetcreated', popupHandler);

    await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      const btn = btns.find(b => {
        const text = (b.textContent || '').trim().toLowerCase();
        const label = (b.getAttribute('aria-label') || '').toLowerCase();
        return (text.includes('apply') || label.includes('apply')) &&
               !text.includes('easy') && !text.includes('save');
      });
      if (btn) btn.click();
    });

    await this.humanDelay(3000, 5000);
    page.browser().off('targetcreated', popupHandler);

    // Determine where we ended up
    const currentUrl = page.url();
    const targetUrl = popupUrl || (currentUrl !== preClickUrl ? currentUrl : null);

    if (targetUrl && this.isExternalRedirect(targetUrl, 'linkedin.com')) {
      // Redirected to external ATS
      console.log(`[linkedin] Apply button redirected to external: ${targetUrl}`);
      await this._handleExternalApply(page, queueItem, targetUrl);
      return;
    }

    if (popupUrl) {
      // New tab opened — navigate current page there (can't easily switch tabs)
      console.log(`[linkedin] Apply opened new tab: ${popupUrl}`);
      await this._handleExternalApply(page, queueItem, popupUrl);
      return;
    }

    // Still on LinkedIn — might be a LinkedIn-hosted form that isn't Easy Apply
    console.log('[linkedin] Apply button stayed on LinkedIn — attempting form fill');
    await this.fillExternalForm(page, queueItem);
    this._externalApplyUsed = true;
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
        const res = await fetch(`${APP_BASE_URL}/api/answer-question`, {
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
    // External forms handle their own submission via fillExternalForm
    if (this._externalApplyUsed) {
      console.log('[linkedin] External form — looking for submit button');
      await this.humanDelay(500, 1000);
      const submitted = await page.evaluate(() => {
        const btns = Array.from(document.querySelectorAll('button, input[type="submit"]'));
        const btn = btns.find(b => {
          const text = (b.textContent || b.value || '').trim().toLowerCase();
          return text.includes('submit') || text.includes('apply') || text.includes('send') ||
                 text.includes('wyślij') || text.includes('aplikuj');
        });
        if (btn && !btn.disabled) { btn.click(); return true; }
        return false;
      });
      if (!submitted) {
        await this.screenshotOnError(page, 'linkedin-external-no-submit');
        throw new ApplyError('Could not find submit button on external form', {
          portal: this.portal, retryable: false, requiresHuman: true
        });
      }
      await this.humanDelay(2000, 3000);
      return;
    }

    // Easy Apply submit
    console.log('[linkedin] Submitting Easy Apply...');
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
    const result = await page.evaluate(() => {
      const text = document.body?.innerText || '';
      // LinkedIn Easy Apply confirmation
      if (text.includes('Application submitted') || text.includes('Your application was sent') ||
          text.includes('Twoja aplikacja została wysłana')) {
        return 'submitted';
      }
      // Generic external form confirmations
      if (text.includes('Thank you') || text.includes('Dziękujemy') ||
          text.includes('successfully') || text.includes('received your application') ||
          text.includes('application has been') || text.includes('We have received')) {
        return 'submitted';
      }
      // Error messages
      const errors = document.querySelectorAll('.artdeco-inline-feedback--error, [role="alert"]');
      for (const err of errors) {
        const msg = err.textContent?.trim();
        if (msg) return `error: ${msg}`;
      }
      return 'unknown';
    });

    if (result.startsWith('error:')) {
      throw new ApplyError(`Form error: ${result}`, {
        portal: this.portal, retryable: false
      });
    }

    // Dismiss LinkedIn post-submit modal if present
    await page.evaluate(() => {
      const dismissBtn = document.querySelector('button[aria-label="Dismiss"], button[data-control-name="done_button"]');
      if (dismissBtn) dismissBtn.click();
    });

    console.log(`[linkedin] Application result: ${result}`);
    return result;
  }
}
