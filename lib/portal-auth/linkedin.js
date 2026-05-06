// LinkedIn login function — Section 2 of credential vault rebuild.
//
// LinkedIn is the highest-friction portal: aggressive bot detection,
// frequent /checkpoint redirects (email/SMS verification), and recurring
// captcha challenges. Any of those map to LoginError(captcha) so the
// orchestrator parks the job for human review.
import { LoginError, humanType, captureLoginEvidence } from './_helpers.js';
import { log } from '../logger.js';

const FEED_URL = 'https://www.linkedin.com/feed/';
const LOGIN_URL = 'https://www.linkedin.com/login';
const NAV_TIMEOUT = 30000;
const FORM_TIMEOUT = 15000;
const POST_SUBMIT_TIMEOUT = 25000;

const EMAIL_SELECTORS = ['#username', 'input[name="session_key"]', 'input[autocomplete="username"]'];
const PASSWORD_SELECTORS = ['#password', 'input[name="session_password"]', 'input[type="password"]'];
const SUBMIT_SELECTORS = ['button[type="submit"]', 'button[data-litms-control-urn*="login-submit"]'];

async function findFirstSelector(page, candidates, timeout = FORM_TIMEOUT) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    for (const sel of candidates) {
      const el = await page.$(sel).catch(() => null);
      if (el) return sel;
    }
    await new Promise(r => setTimeout(r, 200));
  }
  return null;
}

// LinkedIn checkpoint = email pin / SMS pin / app verification. Treat as
// captcha-class: we cannot solve it programmatically.
async function isCheckpoint(page) {
  try {
    const url = page.url().toLowerCase();
    if (url.includes('/checkpoint/') || url.includes('/uas/consumer-email') ||
        url.includes('/captcha') || url.includes('/authwall')) return true;
    return await page.evaluate(() => {
      const text = document.body?.innerText?.toLowerCase() || '';
      return text.includes('verification code') || text.includes('quick verification') ||
             text.includes("let's do a quick security check") ||
             text.includes('we want to make sure');
    });
  } catch {
    return false;
  }
}

async function isLoggedInOnFeed(page) {
  try {
    const url = page.url().toLowerCase();
    if (url.includes('/login') || url.includes('/checkpoint') || url.includes('/uas/')) return false;
    return await page.evaluate(() => {
      if (document.querySelector('.global-nav__me') ||
          document.querySelector('[data-control-name="nav.settings_and_privacy"]') ||
          document.querySelector('button[data-control-name="identity_welcome_message"]')) return true;
      const text = document.body?.innerText?.toLowerCase() || '';
      return text.includes('start a post') || text.includes('home') && text.includes('my network');
    });
  } catch {
    return false;
  }
}

async function detectPostSubmitState(page) {
  try {
    const url = page.url().toLowerCase();
    if (!url.includes('/login') && !url.includes('/uas/')) {
      return { state: 'ok' };
    }
    const errMsg = await page.evaluate(() => {
      const errEls = [
        document.querySelector('#error-for-username'),
        document.querySelector('#error-for-password'),
        document.querySelector('.alert.error'),
        document.querySelector('[role="alert"]')
      ].filter(Boolean);
      for (const el of errEls) {
        const t = (el.innerText || '').toLowerCase();
        if (t.includes('wrong') || t.includes('incorrect') || t.includes('please') ||
            t.includes('couldn') || t.includes('match')) return t.slice(0, 200);
      }
      return null;
    });
    if (errMsg) return { state: 'invalid', message: errMsg };
    return { state: 'pending' };
  } catch {
    return { state: 'pending' };
  }
}

export async function loginLinkedin(page, creds) {
  if (!creds || !creds.username || !creds.password) {
    throw new LoginError('linkedin login called without credentials', { code: 'invalid_credentials' });
  }

  try {
    await page.goto(FEED_URL, { waitUntil: 'domcontentloaded', timeout: NAV_TIMEOUT });
  } catch (err) {
    log.warn('[portal-auth/linkedin] feed navigation failed:', err.message);
  }
  if (await isLoggedInOnFeed(page)) {
    log.info('[portal-auth/linkedin] already logged in — skipping form');
    return { status: 'already', evidence: null };
  }

  try {
    await page.goto(LOGIN_URL, { waitUntil: 'domcontentloaded', timeout: NAV_TIMEOUT });
  } catch (err) {
    const evidence = await captureLoginEvidence(page, 'linkedin', 'nav-failed');
    throw new LoginError(`linkedin login navigation failed: ${err.message}`, {
      code: 'unknown',
      requires_human_review: true,
      screenshot: evidence.screenshot,
      domDump: evidence.html
    });
  }

  if (await isCheckpoint(page)) {
    const evidence = await captureLoginEvidence(page, 'linkedin', 'checkpoint-pre-submit');
    throw new LoginError('LinkedIn checkpoint blocking login', {
      code: 'captcha',
      requires_human_review: true,
      screenshot: evidence.screenshot,
      domDump: evidence.html
    });
  }

  const emailSel = await findFirstSelector(page, EMAIL_SELECTORS);
  const pwSel = await findFirstSelector(page, PASSWORD_SELECTORS);
  const submitSel = await findFirstSelector(page, SUBMIT_SELECTORS);
  if (!emailSel || !pwSel || !submitSel) {
    const evidence = await captureLoginEvidence(page, 'linkedin', 'form-not-found');
    throw new LoginError('linkedin login form selectors not found', {
      code: 'unknown',
      requires_human_review: true,
      screenshot: evidence.screenshot,
      domDump: evidence.html
    });
  }

  await page.click(emailSel);
  await humanType(page, emailSel, creds.username);
  await page.click(pwSel);
  await humanType(page, pwSel, creds.password);
  await page.click(submitSel);

  const deadline = Date.now() + POST_SUBMIT_TIMEOUT;
  while (Date.now() < deadline) {
    if (await isCheckpoint(page)) {
      const evidence = await captureLoginEvidence(page, 'linkedin', 'checkpoint-after-submit');
      throw new LoginError('LinkedIn checkpoint after submit', {
        code: 'mfa',
        requires_human_review: true,
        screenshot: evidence.screenshot,
        domDump: evidence.html
      });
    }
    const result = await detectPostSubmitState(page);
    if (result.state === 'ok') {
      const evidence = await captureLoginEvidence(page, 'linkedin', 'success');
      return { status: 'ok', evidence: evidence.screenshot };
    }
    if (result.state === 'invalid') {
      const evidence = await captureLoginEvidence(page, 'linkedin', 'invalid-credentials');
      throw new LoginError(`linkedin invalid credentials: ${result.message}`, {
        code: 'invalid_credentials',
        requires_human_review: false,
        screenshot: evidence.screenshot,
        domDump: evidence.html
      });
    }
    await new Promise(r => setTimeout(r, 500));
  }

  const evidence = await captureLoginEvidence(page, 'linkedin', 'post-submit-timeout');
  throw new LoginError('linkedin login post-submit state unresolved within timeout', {
    code: 'unknown',
    requires_human_review: true,
    screenshot: evidence.screenshot,
    domDump: evidence.html
  });
}
