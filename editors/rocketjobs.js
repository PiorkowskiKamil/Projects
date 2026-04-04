// RocketJobs profile editor — CV upload focused (sister company to JustJoin.it)
import { BaseProfileEditor, ProfileSyncError } from './base-editor.js';
import { RocketJobsApplier } from '../appliers/rocketjobs.js';

export class RocketJobsProfileEditor extends BaseProfileEditor {
  constructor(portal, credentials, browser) {
    super(portal, credentials, browser);
    this.profileUrl = 'https://rocketjobs.pl/account/profile';
  }

  async login(page) {
    const applier = new RocketJobsApplier(this.portal, this.credentials, this.browser);
    await applier.login(page);
  }

  async navigateToProfile(page) {
    console.log('[rocketjobs-editor] Navigating to profile...');
    await page.goto(this.profileUrl, { waitUntil: 'networkidle2', timeout: 20000 });
    await this.humanDelay(1000, 2000);
    await this.dismissCookies(page);
  }

  async navigateToResumeSection(page) {
    await this.navigateToProfile(page);
  }

  async pushField(page, field, value, fullProfile) {
    console.warn(`[rocketjobs-editor] Field push not supported: ${field}`);
    throw new ProfileSyncError(`RocketJobs does not support editing ${field}`, { portal: this.portal, field });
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
      console.log('[rocketjobs-editor] CV uploaded');
    } else {
      await page.evaluate(() => {
        const btns = Array.from(document.querySelectorAll('button, label'));
        const btn = btns.find(b => {
          const text = (b.textContent || '').toLowerCase();
          return text.includes('upload') || text.includes('cv') || text.includes('resume');
        });
        if (btn) btn.click();
      });
      await this.humanDelay(1000, 2000);
      const newInput = await page.$('input[type="file"]');
      if (newInput) {
        await newInput.uploadFile(pdfPath);
        await this.humanDelay(2000, 3000);
      } else {
        throw new ProfileSyncError('CV upload not found on RocketJobs', { portal: this.portal });
      }
    }
  }
}
