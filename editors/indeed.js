// Indeed profile editor — push/pull/upload for Indeed resume
import { BaseProfileEditor, ProfileSyncError } from './base-editor.js';
import { IndeedApplier } from '../appliers/indeed.js';

export class IndeedProfileEditor extends BaseProfileEditor {
  constructor(portal, credentials, browser) {
    super(portal, credentials, browser);
    this.profileUrl = 'https://profile.indeed.com/';
    this.resumeUrl = 'https://www.indeed.com/resume';
  }

  async login(page) {
    const applier = new IndeedApplier(this.portal, this.credentials, this.browser);
    await applier.login(page);
  }

  async navigateToProfile(page) {
    console.log('[indeed-editor] Navigating to profile...');
    await page.goto(this.profileUrl, { waitUntil: 'networkidle2', timeout: 20000 });
    await this.humanDelay(1000, 2000);
    await this.dismissCookies(page);
  }

  async navigateToResumeSection(page) {
    console.log('[indeed-editor] Navigating to resume...');
    await page.goto(this.resumeUrl, { waitUntil: 'networkidle2', timeout: 20000 });
    await this.humanDelay(1000, 2000);
    await this.dismissCookies(page);
  }

  async pushField(page, field, value, fullProfile) {
    switch (field) {
      case 'summary': return this.pushSummary(page, value);
      case 'skills': return this.pushSkills(page, value);
      case 'workHistory': return this.pushWorkHistory(page, value);
      case 'education': return this.pushEducation(page, value);
      default:
        console.warn(`[indeed-editor] Unsupported field: ${field}`);
    }
  }

  async pushSummary(page, summary) {
    await page.goto(this.resumeUrl, { waitUntil: 'networkidle2', timeout: 15000 });
    await this.humanDelay(1000, 2000);

    // Click edit on summary section
    const editClicked = await page.evaluate(() => {
      const sections = document.querySelectorAll('[data-testid], section, .icl-Card');
      for (const section of sections) {
        const text = section.textContent?.toLowerCase() || '';
        if (text.includes('summary') || text.includes('objective')) {
          const editBtn = section.querySelector('button, a[href*="edit"]');
          if (editBtn) { editBtn.click(); return true; }
        }
      }
      return false;
    });

    if (!editClicked) throw new ProfileSyncError('Summary section not found on Indeed', { portal: this.portal, field: 'summary' });
    await this.humanDelay(1500, 2500);

    await page.evaluate((text) => {
      const textarea = document.querySelector('textarea');
      if (textarea) {
        textarea.value = text;
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }, summary);

    await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('button')).find(b =>
        (b.textContent || '').toLowerCase().includes('save'));
      if (btn) btn.click();
    });
    await this.humanDelay(2000, 3000);
  }

  async pushSkills(page, skills) {
    if (!Array.isArray(skills) || !skills.length) return;
    await page.goto(this.resumeUrl, { waitUntil: 'networkidle2', timeout: 15000 });
    await this.humanDelay(1000, 2000);

    // Find skills section edit button
    const editClicked = await page.evaluate(() => {
      const sections = document.querySelectorAll('[data-testid], section');
      for (const section of sections) {
        const text = section.textContent?.toLowerCase() || '';
        if (text.includes('skills')) {
          const editBtn = section.querySelector('button, a[href*="edit"]');
          if (editBtn) { editBtn.click(); return true; }
        }
      }
      return false;
    });

    if (!editClicked) {
      console.warn('[indeed-editor] Skills section not found, trying "Add skills" button');
      await page.evaluate(() => {
        const btns = Array.from(document.querySelectorAll('button, a'));
        const btn = btns.find(b => (b.textContent || '').toLowerCase().includes('add skill'));
        if (btn) btn.click();
      });
    }

    await this.humanDelay(1500, 2500);

    // Type skills into input
    for (const skill of skills.slice(0, 20)) {
      await page.evaluate((s) => {
        const input = document.querySelector('input[type="text"]');
        if (input) {
          input.value = s;
          input.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }, skill);
      await this.humanDelay(500, 1000);
      await page.keyboard.press('Enter');
      await this.humanDelay(300, 500);
    }

    await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('button')).find(b =>
        (b.textContent || '').toLowerCase().includes('save'));
      if (btn) btn.click();
    });
    await this.humanDelay(2000, 3000);
  }

  async pushWorkHistory(page, workHistory) {
    console.log('[indeed-editor] Work history push: complex form not yet automated');
    throw new ProfileSyncError('Work history push not yet automated for Indeed', {
      portal: this.portal, field: 'workHistory', requiresHuman: true
    });
  }

  async pushEducation(page, education) {
    console.log('[indeed-editor] Education push: complex form not yet automated');
    throw new ProfileSyncError('Education push not yet automated for Indeed', {
      portal: this.portal, field: 'education', requiresHuman: true
    });
  }

  async extractProfileData(page) {
    const rawText = await page.evaluate(() => document.body.innerText);
    return { _rawText: rawText.slice(0, 20000), _needsAIParsing: true };
  }

  async uploadResumeFile(page, pdfPath) {
    const fileInput = await page.$('input[type="file"]');
    if (fileInput) {
      await fileInput.uploadFile(pdfPath);
      await this.humanDelay(2000, 3000);
      console.log('[indeed-editor] Resume uploaded');
    } else {
      // Click upload button first
      await page.evaluate(() => {
        const btns = Array.from(document.querySelectorAll('button, label'));
        const btn = btns.find(b => (b.textContent || '').toLowerCase().includes('upload'));
        if (btn) btn.click();
      });
      await this.humanDelay(1000, 2000);
      const newInput = await page.$('input[type="file"]');
      if (newInput) {
        await newInput.uploadFile(pdfPath);
        await this.humanDelay(2000, 3000);
      } else {
        throw new ProfileSyncError('Could not find upload input on Indeed', { portal: this.portal });
      }
    }
  }
}
