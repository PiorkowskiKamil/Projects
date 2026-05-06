// Pracuj.pl login function — Section 2 of credential vault rebuild.
//
// Flow:
//   1. Navigate to the profile area URL. If the page shows a logged-in marker
//      (logout link, profile content), short-circuit with status:'already'.
//   2. Otherwise navigate to the login form. If a Cloudflare interstitial
//      appears, capture evidence and throw LoginError(captcha).
//   3. humanType email + password (50-150ms keystrokes), click submit.
//   4. Race: success (profile redirect), captcha (post-submit), or invalid-
//      credentials error message. Capture evidence on every failure.
//
// Assumptions about the DOM are kept minimal — selectors used here come from
// pracuj's current login form (verified against appliers/pracuj.js loginUrl
// = https://login.pracuj.pl/). When pracuj changes the form structure, this
// file is the single point to update.
import { LoginError, humanType, captureLoginEvidence } from './_helpers.js';
import { log } from '../logger.js';

const PROFILE_URL = 'https://www.pracuj.pl/profil';
const LOGIN_URL = 'https://login.pracuj.pl/';
const NAV_TIMEOUT = 30000;
const FORM_TIMEOUT = 15000;
const POST_SUBMIT_TIMEOUT = 20000;

// Selector candidates. Pracuj has shifted between markup variants over the
// years; we try each until one matches.
const EMAIL_SELECTORS = ['input[name="email"]', 'input[type="email"]', '#email'];
const PASSWORD_SELECTORS = ['input[name="password"]', 'input[type="password"]', '#password'];
const SUBMIT_SELECTORS = ['button[type="submit"]', 'button[data-test="login-submit"]', 'input[type="submit"]'];

// Find the first selector in `candidates` that exists on `page` within `timeout` ms.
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

// Cloudflare interstitial detection: pracuj.pl is known to gate logins behind
// "Just a moment..." / "Checking your browser" pages. If detected, we treat it
// as a captcha-class failure (requires human review).
async function isCloudflareInterstitial(page) {
  try {
    const title = await page.title();
    if (title.includes('Just a moment') || title.includes('Checking') ||
        title.toLowerCase().includes('chwila')) {
      return true;
    }
    return await page.evaluate(() => {
      const text = document.body?.innerText?.toLowerCase() || '';
      return text.includes('checking your browser') ||
             text.includes('cloudflare') && text.includes('verify');
    });
  } catch {
    return false;
  }
}

// Logged-in marker on pracuj profile area. Fires only when:
//   - the URL still resolves under a logged-in path (does NOT redirect to login)
//   - AND a logout link / profile widget is present
async function isLoggedInOnProfile(page) {
  try {
    const url = page.url().toLowerCase();
    if (url.includes('login.pracuj.pl') || url.includes('/logowanie')) return false;
    return await page.evaluate(() => {
      const text = document.body?.innerText?.toLowerCase() || '';
      if (text.includes('wyloguj') || text.includes('log out')) return true;
      // Profile-page-specific markers
      if (document.querySelector('[data-test="profile-menu"]') ||
          document.querySelector('[data-test="user-menu"]') ||
          document.querySelector('a[href*="/wyloguj"]')) return true;
      return false;
    });
  } catch {
    return false;
  }
}

// Detect either: success (URL no longer on login host AND profile marker visible)
// or invalid-credentials error message rendered into the page.
async function detectPostSubmitState(page) {
  try {
    const url = page.url().toLowerCase();
    if (!url.includes('login.pracuj.pl') && !url.includes('/logowanie')) {
      return { state: 'ok' };
    }
    const errMsg = await page.evaluate(() => {
      const text = document.body?.innerText?.toLowerCase() || '';
      // Polish + English variants pracuj has shipped historically.
      const patterns = [
        'nieprawidłowy adres e-mail lub hasło',
        'nieprawidłowe hasło',
        'błędne dane logowania',
        'invalid email or password',
        'incorrect password',
        'wrong credentials'
      ];
      return patterns.find(p => text.includes(p)) || null;
    });
    if (errMsg) return { state: 'invalid', message: errMsg };
    return { state: 'pending' };
  } catch {
    return { state: 'pending' };
  }
}

export async function loginPracuj(page, creds) {
  if (!creds || !creds.username || !creds.password) {
    throw new LoginError('pracuj login called without credentials', { code: 'invalid_credentials' });
  }

  // 1. Already-logged-in short-circuit.
  try {
    await page.goto(PROFILE_URL, { waitUntil: 'domcontentloaded', timeout: NAV_TIMEOUT });
  } catch (err) {
    log.warn('[portal-auth/pracuj] profile navigation failed:', err.message);
  }
  if (await isLoggedInOnProfile(page)) {
    log.info('[portal-auth/pracuj] already logged in — skipping form');
    return { status: 'already', evidence: null };
  }

  // 2. Navigate to login form.
  try {
    await page.goto(LOGIN_URL, { waitUntil: 'domcontentloaded', timeout: NAV_TIMEOUT });
  } catch (err) {
    const evidence = await captureLoginEvidence(page, 'pracuj', 'nav-failed');
    throw new LoginError(`pracuj login navigation failed: ${err.message}`, {
      code: 'unknown',
      requires_human_review: true,
      screenshot: evidence.screenshot,
      domDump: evidence.html
    });
  }

  // 3. Cloudflare interstitial check.
  if (await isCloudflareInterstitial(page)) {
    const evidence = await captureLoginEvidence(page, 'pracuj', 'cloudflare-interstitial');
    throw new LoginError('Cloudflare interstitial blocking pracuj login', {
      code: 'captcha',
      requires_human_review: true,
      screenshot: evidence.screenshot,
      domDump: evidence.html
    });
  }

  // 4. Fill the form.
  const emailSel = await findFirstSelector(page, EMAIL_SELECTORS);
  const pwSel = await findFirstSelector(page, PASSWORD_SELECTORS);
  const submitSel = await findFirstSelector(page, SUBMIT_SELECTORS);
  if (!emailSel || !pwSel || !submitSel) {
    const evidence = await captureLoginEvidence(page, 'pracuj', 'form-not-found');
    throw new LoginError('pracuj login form selectors not found', {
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

  // 5. Race success / captcha / invalid-credentials. Poll detectPostSubmitState
  //    on a tight loop until one terminal state appears or we time out.
  const deadline = Date.now() + POST_SUBMIT_TIMEOUT;
  while (Date.now() < deadline) {
    if (await isCloudflareInterstitial(page)) {
      const evidence = await captureLoginEvidence(page, 'pracuj', 'cloudflare-after-submit');
      throw new LoginError('Cloudflare challenge after submit', {
        code: 'captcha',
        requires_human_review: true,
        screenshot: evidence.screenshot,
        domDump: evidence.html
      });
    }
    const result = await detectPostSubmitState(page);
    if (result.state === 'ok') {
      const evidence = await captureLoginEvidence(page, 'pracuj', 'success');
      return { status: 'ok', evidence: evidence.screenshot };
    }
    if (result.state === 'invalid') {
      const evidence = await captureLoginEvidence(page, 'pracuj', 'invalid-credentials');
      throw new LoginError(`pracuj invalid credentials: ${result.message}`, {
        code: 'invalid_credentials',
        requires_human_review: false,
        screenshot: evidence.screenshot,
        domDump: evidence.html
      });
    }
    await new Promise(r => setTimeout(r, 500));
  }

  // 6. Timed out without a terminal signal — treat as unknown failure.
  const evidence = await captureLoginEvidence(page, 'pracuj', 'post-submit-timeout');
  throw new LoginError('pracuj login post-submit state unresolved within timeout', {
    code: 'unknown',
    requires_human_review: true,
    screenshot: evidence.screenshot,
    domDump: evidence.html
  });
}
