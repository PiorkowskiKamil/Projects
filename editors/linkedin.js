// LinkedIn profile editor — push/pull/upload for LinkedIn profiles
import { BaseProfileEditor, ProfileSyncError } from './base-editor.js';
import { LinkedInApplier } from '../appliers/linkedin.js';

export class LinkedInProfileEditor extends BaseProfileEditor {
  constructor(portal, credentials, browser) {
    super(portal, credentials, browser);
    this.profileUrl = 'https://www.linkedin.com/in/me/';
    this.resumeUrl = 'https://www.linkedin.com/jobs/application-settings/';
  }

  async login(page) {
    const applier = new LinkedInApplier(this.portal, this.credentials, this.browser);
    // Temporarily give the applier our page's browser
    applier.browser = this.browser;
    await applier.login(page);
  }

  async navigateToProfile(page) {
    console.log('[linkedin-editor] Navigating to profile...');
    await page.goto(this.profileUrl, { waitUntil: 'networkidle2', timeout: 20000 });
    await this.humanDelay(1500, 2500);
    await this.dismissCookies(page);
  }

  async navigateToResumeSection(page) {
    console.log('[linkedin-editor] Navigating to application settings...');
    await page.goto(this.resumeUrl, { waitUntil: 'networkidle2', timeout: 20000 });
    await this.humanDelay(1000, 2000);
    await this.dismissCookies(page);
  }

  // ── Push individual fields ──────────────────────────────────

  async pushField(page, field, value, fullProfile) {
    switch (field) {
      case 'title': return this.pushTitle(page, value);
      case 'summary': return this.pushSummary(page, value);
      case 'skills': return this.pushSkills(page, value);
      case 'workHistory': return this.pushWorkHistory(page, value);
      case 'education': return this.pushEducation(page, value);
      case 'certifications': return this.pushCertifications(page, value);
      case 'languages': return this.pushLanguages(page, value);
      default:
        console.warn(`[linkedin-editor] Unknown field: ${field}`);
    }
  }

  async pushTitle(page, title) {
    // Click the pencil icon on the intro section to open edit modal
    await page.goto(this.profileUrl, { waitUntil: 'networkidle2', timeout: 15000 });
    await this.humanDelay(1000, 2000);

    const editClicked = await page.evaluate(() => {
      // Find the intro edit button (pencil icon)
      const btns = Array.from(document.querySelectorAll('button'));
      const editBtn = btns.find(b => {
        const label = b.getAttribute('aria-label') || '';
        return label.includes('intro') || label.includes('Edit intro');
      });
      if (editBtn) { editBtn.click(); return true; }
      // Fallback: look for pencil SVG in intro section
      const pencils = document.querySelectorAll('.pv-top-card button, .artdeco-card button');
      if (pencils.length) { pencils[0].click(); return true; }
      return false;
    });

    if (!editClicked) {
      throw new ProfileSyncError('Could not find intro edit button', { portal: this.portal, field: 'title' });
    }

    await this.humanDelay(1500, 2500);

    // Find and update the headline field in the modal
    await page.evaluate((newTitle) => {
      const inputs = Array.from(document.querySelectorAll('input[type="text"]'));
      const headlineInput = inputs.find(i => {
        const label = i.closest('div')?.querySelector('label')?.textContent?.toLowerCase() || '';
        return label.includes('headline') || label.includes('title') || i.id?.includes('headline');
      });
      if (headlineInput) {
        headlineInput.value = newTitle;
        headlineInput.dispatchEvent(new Event('input', { bubbles: true }));
        headlineInput.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }, title);

    await this.humanDelay(500, 1000);

    // Click Save
    await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      const saveBtn = btns.find(b => (b.textContent || '').trim().toLowerCase() === 'save');
      if (saveBtn) saveBtn.click();
    });

    await this.humanDelay(2000, 3000);
    console.log('[linkedin-editor] Title updated');
  }

  async pushSummary(page, summary) {
    await page.goto(this.profileUrl, { waitUntil: 'networkidle2', timeout: 15000 });
    await this.humanDelay(1000, 2000);

    // Scroll to About section and click edit
    const editClicked = await page.evaluate(() => {
      const sections = document.querySelectorAll('section');
      for (const section of sections) {
        const heading = section.querySelector('h2, div[id*="about"]');
        if (heading && (heading.textContent?.toLowerCase().includes('about') || heading.id?.includes('about'))) {
          const editBtn = section.querySelector('button[aria-label*="Edit"]') || section.querySelector('button');
          if (editBtn) { editBtn.click(); return true; }
        }
      }
      return false;
    });

    if (!editClicked) {
      throw new ProfileSyncError('Could not find About edit button', { portal: this.portal, field: 'summary' });
    }

    await this.humanDelay(1500, 2500);

    // Update the summary textarea
    await page.evaluate((newSummary) => {
      const textareas = Array.from(document.querySelectorAll('textarea'));
      const summaryField = textareas.find(t => {
        const label = t.closest('div')?.querySelector('label')?.textContent?.toLowerCase() || '';
        return label.includes('about') || label.includes('summary') || t.name?.includes('summary');
      }) || textareas[0]; // fallback to first textarea in modal
      if (summaryField) {
        summaryField.value = newSummary;
        summaryField.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }, summary);

    await this.humanDelay(500, 1000);
    await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      const saveBtn = btns.find(b => (b.textContent || '').trim().toLowerCase() === 'save');
      if (saveBtn) saveBtn.click();
    });

    await this.humanDelay(2000, 3000);
    console.log('[linkedin-editor] Summary updated');
  }

  async pushSkills(page, skills) {
    if (!Array.isArray(skills) || !skills.length) return;

    // Navigate to skills section
    await page.goto('https://www.linkedin.com/in/me/details/skills/', { waitUntil: 'networkidle2', timeout: 15000 });
    await this.humanDelay(1000, 2000);

    // Get existing skills
    const existingSkills = await page.evaluate(() => {
      const items = document.querySelectorAll('.artdeco-list__item, [data-field="skill_card_skill_topic"]');
      return Array.from(items).map(el => el.textContent?.trim().toLowerCase()).filter(Boolean);
    });

    // Add missing skills
    const missingSkills = skills.filter(s => !existingSkills.includes(s.toLowerCase()));
    for (const skill of missingSkills.slice(0, 10)) { // max 10 at a time
      try {
        // Click "Add a skill" button
        const addClicked = await page.evaluate(() => {
          const btns = Array.from(document.querySelectorAll('button'));
          const addBtn = btns.find(b => {
            const text = (b.textContent || '').toLowerCase();
            return text.includes('add a skill') || text.includes('add skill');
          });
          if (addBtn) { addBtn.click(); return true; }
          return false;
        });

        if (!addClicked) break;
        await this.humanDelay(1500, 2500);

        // Type skill name in the search input
        await page.evaluate((skillName) => {
          const inputs = document.querySelectorAll('input[type="text"]');
          const skillInput = Array.from(inputs).find(i => {
            const ph = (i.placeholder || '').toLowerCase();
            return ph.includes('skill') || ph.includes('search');
          }) || inputs[0];
          if (skillInput) {
            skillInput.value = skillName;
            skillInput.dispatchEvent(new Event('input', { bubbles: true }));
          }
        }, skill);

        await this.humanDelay(1000, 2000);

        // Select first suggestion or save
        await page.evaluate(() => {
          const suggestion = document.querySelector('.basic-typeahead__selectable, [role="option"]');
          if (suggestion) suggestion.click();
          else {
            const saveBtn = Array.from(document.querySelectorAll('button')).find(b =>
              (b.textContent || '').toLowerCase().includes('save') || (b.textContent || '').toLowerCase().includes('add'));
            if (saveBtn) saveBtn.click();
          }
        });

        await this.humanDelay(1500, 2500);
        console.log(`[linkedin-editor] Added skill: ${skill}`);
      } catch (err) {
        console.warn(`[linkedin-editor] Failed to add skill "${skill}": ${err.message}`);
      }
    }
  }

  async pushWorkHistory(page, workHistory) {
    if (!Array.isArray(workHistory) || !workHistory.length) return;
    // Work history editing on LinkedIn requires complex modal interactions
    // For now, log and report as not supported in automated mode
    console.log('[linkedin-editor] Work history push: complex modal editing not yet automated');
    throw new ProfileSyncError('Work history push requires manual editing on LinkedIn', {
      portal: this.portal, field: 'workHistory', requiresHuman: true
    });
  }

  async pushEducation(page, education) {
    if (!Array.isArray(education) || !education.length) return;
    console.log('[linkedin-editor] Education push: complex modal editing not yet automated');
    throw new ProfileSyncError('Education push requires manual editing on LinkedIn', {
      portal: this.portal, field: 'education', requiresHuman: true
    });
  }

  async pushCertifications(page, certifications) {
    if (!Array.isArray(certifications) || !certifications.length) return;
    console.log('[linkedin-editor] Certifications push: complex modal editing not yet automated');
    throw new ProfileSyncError('Certifications push requires manual editing on LinkedIn', {
      portal: this.portal, field: 'certifications', requiresHuman: true
    });
  }

  async pushLanguages(page, languages) {
    if (!Array.isArray(languages) || !languages.length) return;
    console.log('[linkedin-editor] Languages push: complex modal editing not yet automated');
    throw new ProfileSyncError('Languages push requires manual editing on LinkedIn', {
      portal: this.portal, field: 'languages', requiresHuman: true
    });
  }

  // ── Pull profile data ──────────────────────────────────────

  async extractProfileData(page) {
    // Scrape the authenticated profile page (much richer than public)
    const rawText = await page.evaluate(() => document.body.innerText);
    // Return raw text — server.js will parse it via Claude's PROFILE_EXTRACTION_PROMPT
    return { _rawText: rawText.slice(0, 20000), _needsAIParsing: true };
  }

  // ── Upload CV/Resume ────────────────────────────────────────

  async uploadResumeFile(page, pdfPath) {
    // LinkedIn stores resumes in "Application Settings"
    const fileInput = await page.$('input[type="file"]');
    if (fileInput) {
      await fileInput.uploadFile(pdfPath);
      console.log('[linkedin-editor] Resume uploaded');
      await this.humanDelay(2000, 3000);

      // Verify upload
      const uploaded = await page.evaluate(() => {
        const text = document.body?.innerText || '';
        return text.includes('.pdf') || text.includes('resume') || text.includes('uploaded');
      });
      if (!uploaded) {
        throw new ProfileSyncError('Resume upload verification failed', { portal: this.portal });
      }
    } else {
      // Try clicking "Upload resume" button first
      const uploadClicked = await page.evaluate(() => {
        const btns = Array.from(document.querySelectorAll('button, label'));
        const btn = btns.find(b => {
          const text = (b.textContent || '').toLowerCase();
          return text.includes('upload') && (text.includes('resume') || text.includes('cv'));
        });
        if (btn) { btn.click(); return true; }
        return false;
      });

      if (uploadClicked) {
        await this.humanDelay(1000, 2000);
        const newInput = await page.$('input[type="file"]');
        if (newInput) {
          await newInput.uploadFile(pdfPath);
          await this.humanDelay(2000, 3000);
        }
      } else {
        throw new ProfileSyncError('Could not find resume upload input', { portal: this.portal });
      }
    }
  }
}
