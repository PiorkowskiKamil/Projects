// justjoin.it login function — Section 2 of credential vault rebuild.
//
// justjoin.it is an Angular SPA. Login form lives at /login. After
// successful auth the SPA routes to /account/profile (or /jobs).
import { LoginError, humanType, captureLoginEvidence } from './_helpers.js';
import { log } from '../logger.js';

const PROFILE_URL = 'https://justjoin.it/account/profile';
const LOGIN_URL = 'https://justjoin.it/login';
const NAV_TIMEOUT = 30000;
const FORM_TIMEOUT = 15000;
const POST_SUBMIT_TIMEOUT = 20000;

const EMAIL_SELECTORS = ['input[type="email"]', 'input[name="email"]', '#email'];
const PASSWORD_SELECTORS = ['input[type="password"]', 'input[name="password"]', '#password'];
const SUBMIT_SELECTORS = ['button[type="submit"]', 'button[data-test="login-submit"]'];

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

async function isCloudflareInterstitial(page) {
  try {
    const title = await page.title();
    if (title.includes('Just a moment') || title.toLowerCase().includes('checking')) return true;
    return await page.evaluate(() => {
      const text = document.body?.innerText?.toLowerCase() || '';
      return text.includes('checking your browser') ||
             (text.includes('cloudflare') && text.includes('verify'));
    });
  } catch {
    return false;
  }
}

async function isLoggedInOnProfile(page) {
  try {
    const url = page.url().toLowerCase();
    if (url.includes('/login') || url.includes('/sign-in')) return false;
    return await page.evaluate(() => {
      if (document.querySelector('[data-test="user-menu"]') ||
          document.querySelector('[data-test="logout"]') ||
          document.querySelector('a[href*="/logout"]')) return true;
      const text = document.body?.innerText?.toLowerCase() || '';
      return text.includes('logout') || text.includes('wyloguj') || text.includes('moje konto');
    });
  } catch {
    return false;
  }
}

async function detectPostSubmitState(page) {
  try {
    const url = page.url().toLowerCase();
    if (!url.includes('/login') && !url.includes('/sign-in')) {
      return { state: 'ok' };
    }
    const errMsg = await page.evaluate(() => {
      const text = document.body?.innerText?.toLowerCase() || '';
      const patterns = [
        'invalid email or password',
        'incorrect password',
        'wrong credentials',
        'nieprawidłowy email lub hasło',
        'nieprawidłowe dane logowania',
        'błędne hasło'
      ];
      return patterns.find(p => text.includes(p)) || null;
    });
    if (errMsg) return { state: 'invalid', message: errMsg };
    return { state: 'pending' };
  } catch {
    return { state: 'pending' };
  }
}

export async function loginJustjoin(page, creds) {
  if (!creds || !creds.username || !creds.password) {
    throw new LoginError('justjoin login called without credentials', { code: 'invalid_credentials' });
  }

  try {
    await page.goto(PROFILE_URL, { waitUntil: 'domcontentloaded', timeout: NAV_TIMEOUT });
  } catch (err) {
    log.warn('[portal-auth/justjoin] profile navigation failed:', err.message);
  }
  if (await isLoggedInOnProfile(page)) {
    log.info('[portal-auth/justjoin] already logged in — skipping form');
    return { status: 'already', evidence: null };
  }

  try {
    await page.goto(LOGIN_URL, { waitUntil: 'domcontentloaded', timeout: NAV_TIMEOUT });
  } catch (err) {
    const evidence = await captureLoginEvidence(page, 'justjoin', 'nav-failed');
    throw new LoginError(`justjoin login navigation failed: ${err.message}`, {
      code: 'unknown',
      requires_human_review: true,
      screenshot: evidence.screenshot,
      domDump: evidence.html
    });
  }

  if (await isCloudflareInterstitial(page)) {
    const evidence = await captureLoginEvidence(page, 'justjoin', 'cloudflare-interstitial');
    throw new LoginError('Cloudflare interstitial blocking justjoin login', {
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
    const evidence = await captureLoginEvidence(page, 'justjoin', 'form-not-found');
    throw new LoginError('justjoin login form selectors not found', {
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
    if (await isCloudflareInterstitial(page)) {
      const evidence = await captureLoginEvidence(page, 'justjoin', 'cloudflare-after-submit');
      throw new LoginError('Cloudflare challenge after submit', {
        code: 'captcha',
        requires_human_review: true,
        screenshot: evidence.screenshot,
        domDump: evidence.html
      });
    }
    const result = await detectPostSubmitState(page);
    if (result.state === 'ok') {
      const evidence = await captureLoginEvidence(page, 'justjoin', 'success');
      return { status: 'ok', evidence: evidence.screenshot };
    }
    if (result.state === 'invalid') {
      const evidence = await captureLoginEvidence(page, 'justjoin', 'invalid-credentials');
      throw new LoginError(`justjoin invalid credentials: ${result.message}`, {
        code: 'invalid_credentials',
        requires_human_review: false,
        screenshot: evidence.screenshot,
        domDump: evidence.html
      });
    }
    await new Promise(r => setTimeout(r, 500));
  }

  const evidence = await captureLoginEvidence(page, 'justjoin', 'post-submit-timeout');
  throw new LoginError('justjoin login post-submit state unresolved within timeout', {
    code: 'unknown',
    requires_human_review: true,
    screenshot: evidence.screenshot,
    domDump: evidence.html
  });
}
