// In-memory manager for "Pending registration" browser sessions.
//
// When Kamil hits [Open to register] on a job that requires sign-in/up, we
// launch a VISIBLE Puppeteer browser with a per-ATS user-data-dir, navigate
// to the external URL, and keep the handle alive. Kamil registers in that
// window; the session cookies land inside the user-data-dir on disk, so the
// filler can resume using the same browser profile without credential storage.
//
// V2 MIGRATION NOTES:
// - Per-ATS credentials vault: add a `credentials` parameter here that, when
//   present, triggers an auto-register flow before handing the browser to the
//   user. Keys like `register.${atsHost}` in credential-vault.js.
// - Gmail IMAP / Google API: after auto-register submits the form, poll the
//   user's Gmail for a confirm-link within ~5 min, open it in the same browser.
// - Orphan sweeper: a cron that closes browsers idle > 30 min. Trivial extension.

import { mkdirSync } from 'fs';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';
import { getPuppeteer } from './browser.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const EXT_PROFILES_ROOT = resolve(__dirname, '..', 'data', 'browser-profiles', 'ext');

// jobId → { browser, page, profileDir, externalUrl, openedAt, atsHost }
const sessions = new Map();

function hostFor(url) {
  try { return new URL(url).hostname.toLowerCase(); }
  catch { return 'unknown-host'; }
}

function safeProfileName(host) {
  return host.replace(/[^a-z0-9.-]/gi, '_');
}

/** Open a visible browser at externalUrl so Kamil can register/log in manually. */
export async function openForRegistration(jobId, externalUrl) {
  if (!jobId || !externalUrl) throw new Error('openForRegistration: jobId and externalUrl required');
  // If a session already exists for this job, reuse it rather than stacking browsers.
  if (sessions.has(jobId)) {
    const s = sessions.get(jobId);
    if (s.browser?.isConnected?.()) {
      try { await s.page.bringToFront(); } catch {}
      return { sessionId: jobId, profileDir: s.profileDir, url: s.page.url(), reused: true };
    }
    sessions.delete(jobId);
  }

  const host = hostFor(externalUrl);
  const profileDir = resolve(EXT_PROFILES_ROOT, safeProfileName(host));
  mkdirSync(profileDir, { recursive: true });

  const puppeteer = await getPuppeteer();
  const browser = await puppeteer.launch({
    headless: false,
    defaultViewport: null,
    userDataDir: profileDir,
    args: [
      '--window-size=1280,900',
      '--no-sandbox',
      '--disable-blink-features=AutomationControlled',
      '--lang=en-GB'
    ]
  });
  const pages = await browser.pages();
  const page = pages[0] || await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  try {
    await page.goto(externalUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
  } catch (e) {
    // Don't fail — user can navigate manually if goto times out on a slow page.
    console.warn(`[registration] goto ${externalUrl} warning: ${e.message}`);
  }

  sessions.set(jobId, {
    browser, page, profileDir,
    externalUrl, openedAt: Date.now(), atsHost: host
  });

  return { sessionId: jobId, profileDir, url: page.url(), reused: false };
}

/** Return the open browser/page for a given jobId, or null if not open. */
export function getSession(jobId) {
  const s = sessions.get(jobId);
  if (!s) return null;
  if (!s.browser?.isConnected?.()) {
    sessions.delete(jobId);
    return null;
  }
  return s;
}

/** Close and forget a registration session (on skip / resume completion / cancel). */
export async function closeSession(jobId) {
  const s = sessions.get(jobId);
  sessions.delete(jobId);
  if (!s) return false;
  try { await s.browser.close(); } catch {}
  return true;
}

export function listSessions() {
  const out = [];
  for (const [jobId, s] of sessions.entries()) {
    out.push({
      jobId,
      externalUrl: s.externalUrl,
      atsHost: s.atsHost,
      openedAt: s.openedAt,
      profileDir: s.profileDir,
      alive: !!s.browser?.isConnected?.()
    });
  }
  return out;
}
