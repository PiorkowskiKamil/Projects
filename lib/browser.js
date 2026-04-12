// Shared Puppeteer helpers — stealth setup, common launch configs
import puppeteerExtra from 'puppeteer-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';

let stealthRegistered = false;

export function getPuppeteer() {
  if (!stealthRegistered) {
    puppeteerExtra.use(StealthPlugin());
    stealthRegistered = true;
  }
  return puppeteerExtra;
}

export const DEFAULT_ARGS = ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu', '--disable-dev-shm-usage'];
export const DEFAULT_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export const PDF_OPTIONS = {
  format: 'A4',
  margin: { top: '1.2cm', bottom: '1.2cm', left: '0cm', right: '0cm' },
  printBackground: true
};

/**
 * Launch a headless browser for PDF generation or HTML rendering.
 * Returns { browser, page } — caller must close the browser.
 */
export async function launchForPdf() {
  const pup = getPuppeteer();
  const browser = await pup.launch({
    headless: 'new',
    args: DEFAULT_ARGS
  });
  const page = await browser.newPage();
  return { browser, page };
}

/**
 * Launch a headless browser with stealth user-agent and optional cookies.
 * Used for scraping profile pages (LinkedIn, etc.).
 */
export async function launchForScraping({ cookies, viewport } = {}) {
  const pup = getPuppeteer();
  const browser = await pup.launch({
    headless: 'new',
    args: DEFAULT_ARGS
  });
  const page = await browser.newPage();
  await page.setViewport(viewport || { width: 1024, height: 768 });
  await page.setUserAgent(DEFAULT_USER_AGENT);
  if (cookies?.length) {
    try { await page.setCookie(...cookies); } catch {}
  }
  return { browser, page };
}

/**
 * Launch a visible browser for manual login sessions.
 * @param {string} profileDir - Path to persistent browser profile
 */
export async function launchForLogin(profileDir) {
  const pup = getPuppeteer();
  const browser = await pup.launch({
    headless: false,
    userDataDir: profileDir,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu',
           '--window-size=1280,900', '--window-position=100,100']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  await page.setUserAgent(DEFAULT_USER_AGENT);
  return { browser, page };
}

/**
 * Launch a headless browser with a persistent profile and optional cookies.
 * Used for auto-apply sessions where session cookies persist.
 */
export async function launchWithProfile(profileDir, { cookies } = {}) {
  const pup = getPuppeteer();
  const browser = await pup.launch({
    headless: 'new',
    userDataDir: profileDir,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu']
  });
  const page = await browser.newPage();
  await page.setUserAgent(DEFAULT_USER_AGENT);
  if (cookies?.length) {
    try { await page.setCookie(...cookies); } catch {}
  }
  return { browser, page };
}
