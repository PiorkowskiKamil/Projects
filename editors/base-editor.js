// BaseProfileEditor — shared interface and utilities for portal profile editors.
// Reuses Puppeteer interaction utilities from BaseBrowserAutomation.
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { BaseBrowserAutomation } from '../appliers/base-browser.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

export class ProfileSyncError extends Error {
  constructor(message, details = {}) {
    super(message);
    this.name = 'ProfileSyncError';
    this.portal = details.portal || 'unknown';
    this.field = details.field || null;
    this.operation = details.operation || 'unknown'; // 'push', 'pull', 'upload'
    this.screenshot = details.screenshot || null;
    this.retryable = details.retryable ?? false;
    this.requiresHuman = details.requiresHuman ?? false;
    this.errorType = details.errorType || 'unknown';
  }
}

export class BaseProfileEditor extends BaseBrowserAutomation {
  constructor(portal, credentials, browser) {
    super(portal, credentials, browser);
  }

  /**
   * Profile editors allow images (e.g. profile photos) — only block font and media.
   */
  blockedResourceTypes() {
    return ['font', 'media'];
  }

  /**
   * Push local profile data to portal. Returns per-field results.
   */
  async pushProfile(profile, fields) {
    const page = await this.browser.newPage();
    const results = { fieldsUpdated: [], fieldsFailed: [] };
    try {
      await this.setupPage(page);
      await this.login(page);
      await this.navigateToProfile(page);
      await this.dismissCookies(page);

      for (const field of fields) {
        try {
          const value = this.getProfileValue(profile, field);
          if (value === undefined || value === null) continue;

          await this.pushField(page, field, value, profile);
          results.fieldsUpdated.push(field);
          console.log(`[${this.portal}] Pushed: ${field}`);
          await this.humanDelay(1000, 2000);
        } catch (err) {
          const screenshot = await this.captureError(page, `sync-${this.portal}-${field}`);
          results.fieldsFailed.push({ field, error: err.message, screenshot });
          console.warn(`[${this.portal}] Failed to push ${field}: ${err.message}`);
        }
      }

      return { success: results.fieldsFailed.length === 0, ...results };
    } catch (err) {
      throw new ProfileSyncError(err.message, {
        portal: this.portal, operation: 'push', retryable: true
      });
    } finally {
      await page.close().catch(() => {});
    }
  }

  /**
   * Pull profile data from portal. Returns extracted profile object.
   */
  async pullProfile() {
    const page = await this.browser.newPage();
    try {
      await this.setupPage(page);
      await this.login(page);
      await this.navigateToProfile(page);
      await this.dismissCookies(page);
      await this.humanDelay(1000, 2000);
      await this.scrollPage(page, 5);

      const profileData = await this.extractProfileData(page);
      console.log(`[${this.portal}] Pulled profile: ${Object.keys(profileData).length} fields`);
      return { success: true, profile: profileData, source: this.portal };
    } catch (err) {
      throw new ProfileSyncError(err.message, {
        portal: this.portal, operation: 'pull', retryable: true
      });
    } finally {
      await page.close().catch(() => {});
    }
  }

  /**
   * Upload CV PDF to portal's resume/CV section.
   */
  async uploadCV(pdfPath) {
    const page = await this.browser.newPage();
    try {
      await this.setupPage(page);
      await this.login(page);
      await this.navigateToResumeSection(page);
      await this.dismissCookies(page);
      await this.humanDelay(1000, 2000);

      await this.uploadResumeFile(page, pdfPath);
      console.log(`[${this.portal}] CV uploaded successfully`);
      return { success: true, portal: this.portal };
    } catch (err) {
      const screenshot = await this.captureError(page, `sync-${this.portal}-cv-upload`);
      throw new ProfileSyncError(err.message, {
        portal: this.portal, operation: 'upload', screenshot, retryable: true
      });
    } finally {
      await page.close().catch(() => {});
    }
  }

  // ── Utility: get profile value by field name ────────────────

  getProfileValue(profile, field) {
    return profile[field];
  }

  // ── Defensive field writing ─────────────────────────────────

  /**
   * Read current value, skip if it already matches, otherwise clear-and-type then save.
   * Returns 'skipped' or 'updated'.
   */
  async safeWriteField(page, readSelector, writeSelector, value, saveAction) {
    const current = await page.evaluate(sel => {
      const el = document.querySelector(sel);
      return el?.value || el?.textContent?.trim() || '';
    }, readSelector);

    if (current === value) {
      console.log(`[${this.portal}] Field already matches, skipping`);
      return 'skipped';
    }

    await this.clearAndType(page, writeSelector, value);
    await this.humanDelay(500, 1000);

    if (saveAction) await saveAction();
    await this.humanDelay(1000, 2000);

    return 'updated';
  }

  // ── Abstract methods — must be overridden by subclasses ────

  async login(page) {
    throw new Error(`${this.portal}: login() not implemented`);
  }

  async navigateToProfile(page) {
    throw new Error(`${this.portal}: navigateToProfile() not implemented`);
  }

  async navigateToResumeSection(page) {
    throw new Error(`${this.portal}: navigateToResumeSection() not implemented`);
  }

  async pushField(page, field, value, fullProfile) {
    throw new Error(`${this.portal}: pushField(${field}) not implemented`);
  }

  async extractProfileData(page) {
    throw new Error(`${this.portal}: extractProfileData() not implemented`);
  }

  async uploadResumeFile(page, pdfPath) {
    throw new Error(`${this.portal}: uploadResumeFile() not implemented`);
  }
}
