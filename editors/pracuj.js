// Pracuj.pl profile editor — primarily CV upload + basic preferences
import { BaseProfileEditor, ProfileSyncError } from './base-editor.js';
import { PracujApplier } from '../appliers/pracuj.js';

export class PracujProfileEditor extends BaseProfileEditor {
  constructor(portal, credentials, browser) {
    super(portal, credentials, browser);
    this.profileUrl = 'https://profil.pracuj.pl/';
  }

  async login(page) {
    const applier = new PracujApplier(this.portal, this.credentials, this.browser);
    await applier.login(page);
  }

  async navigateToProfile(page) {
    console.log('[pracuj-editor] Navigating to profile...');
    await page.goto(this.profileUrl, { waitUntil: 'networkidle2', timeout: 25000 });
    // Handle Cloudflare
    const title = await page.title();
    if (title.includes('Just a moment')) {
      for (let i = 0; i < 15; i++) {
        await this.humanDelay(1000, 1000);
        const newTitle = await page.title();
        if (!newTitle.includes('Just a moment')) break;
      }
    }
    await this.humanDelay(1000, 2000);
    await this.dismissCookies(page);
  }

  async navigateToResumeSection(page) {
    await this.navigateToProfile(page);
    // Look for CV/resume section link
    await page.evaluate(() => {
      const links = Array.from(document.querySelectorAll('a, button'));
      const cvLink = links.find(l => {
        const text = (l.textContent || '').toLowerCase();
        return text.includes('cv') || text.includes('resume') || text.includes('dokumenty');
      });
      if (cvLink) cvLink.click();
    });
    await this.humanDelay(1500, 2500);
  }

  async pushField(page, field, value, fullProfile) {
    // Pracuj.pl has limited editable fields
    console.warn(`[pracuj-editor] Field push not supported: ${field}`);
    throw new ProfileSyncError(`Pracuj.pl does not support editing ${field}`, { portal: this.portal, field });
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
      console.log('[pracuj-editor] CV uploaded');
    } else {
      // Try clicking upload button
      await page.evaluate(() => {
        const btns = Array.from(document.querySelectorAll('button, label, a'));
        const btn = btns.find(b => {
          const text = (b.textContent || '').toLowerCase();
          return text.includes('dodaj cv') || text.includes('prześlij') || text.includes('upload');
        });
        if (btn) btn.click();
      });
      await this.humanDelay(1500, 2500);
      const newInput = await page.$('input[type="file"]');
      if (newInput) {
        await newInput.uploadFile(pdfPath);
        await this.humanDelay(2000, 3000);
      } else {
        throw new ProfileSyncError('CV upload not found on Pracuj.pl', { portal: this.portal });
      }
    }
  }
}
