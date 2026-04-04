// NoFluffJobs profile editor — push/pull skills, salary, preferences; CV upload
import { BaseProfileEditor, ProfileSyncError } from './base-editor.js';
import { NoFluffJobsApplier } from '../appliers/nofluffjobs.js';

export class NoFluffJobsProfileEditor extends BaseProfileEditor {
  constructor(portal, credentials, browser) {
    super(portal, credentials, browser);
    this.profileUrl = 'https://nofluffjobs.com/profile';
  }

  async login(page) {
    const applier = new NoFluffJobsApplier(this.portal, this.credentials, this.browser);
    await applier.login(page);
  }

  async navigateToProfile(page) {
    console.log('[nofluffjobs-editor] Navigating to profile...');
    await page.goto(this.profileUrl, { waitUntil: 'networkidle2', timeout: 20000 });
    await this.humanDelay(1000, 2000);
    await this.dismissCookies(page);
  }

  async navigateToResumeSection(page) {
    await this.navigateToProfile(page);
  }

  async pushField(page, field, value, fullProfile) {
    switch (field) {
      case 'skills': return this.pushSkills(page, value);
      default:
        console.warn(`[nofluffjobs-editor] Unsupported field: ${field}`);
    }
  }

  async pushSkills(page, skills) {
    if (!Array.isArray(skills) || !skills.length) return;

    // NoFluffJobs uses tag-based skill input
    for (const skill of skills.slice(0, 15)) {
      await page.evaluate((s) => {
        const inputs = document.querySelectorAll('input[type="text"]');
        const skillInput = Array.from(inputs).find(i => {
          const ph = (i.placeholder || '').toLowerCase();
          const label = i.closest('div')?.querySelector('label')?.textContent?.toLowerCase() || '';
          return ph.includes('skill') || ph.includes('technolog') || label.includes('skill');
        });
        if (skillInput) {
          skillInput.value = s;
          skillInput.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }, skill);
      await this.humanDelay(500, 1000);
      await page.keyboard.press('Enter');
      await this.humanDelay(300, 500);
    }

    // Save
    await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('button')).find(b =>
        (b.textContent || '').toLowerCase().includes('save') || (b.textContent || '').toLowerCase().includes('zapisz'));
      if (btn) btn.click();
    });
    await this.humanDelay(2000, 3000);
    console.log('[nofluffjobs-editor] Skills updated');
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
      console.log('[nofluffjobs-editor] CV uploaded');
    } else {
      await page.evaluate(() => {
        const btns = Array.from(document.querySelectorAll('button, label'));
        const btn = btns.find(b => {
          const text = (b.textContent || '').toLowerCase();
          return text.includes('upload') || text.includes('cv') || text.includes('prześlij');
        });
        if (btn) btn.click();
      });
      await this.humanDelay(1000, 2000);
      const newInput = await page.$('input[type="file"]');
      if (newInput) {
        await newInput.uploadFile(pdfPath);
        await this.humanDelay(2000, 3000);
      } else {
        throw new ProfileSyncError('CV upload input not found', { portal: this.portal });
      }
    }
  }
}
