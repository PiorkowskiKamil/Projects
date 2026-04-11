// scripts/ui-test-harness.js
// Usage: node scripts/ui-test-harness.js <test-script-path>
// Test script must export: async function run(page) — throw to fail
// Output: JSON to stdout — { pass, error, screenshotPath, duration }
// Exit code: 0 = pass, 1 = fail, 2 = usage error

import puppeteer from 'puppeteer';
import { pathToFileURL } from 'url';
import { mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SCREENSHOTS_DIR = join(__dirname, '..', 'data', 'test-screenshots');

const [,, scriptPath] = process.argv;
if (!scriptPath) {
  console.error('Usage: node scripts/ui-test-harness.js <test-script-path>');
  process.exit(2);
}

const start = Date.now();
let browser;
try {
  const { run } = await import(pathToFileURL(scriptPath).href);
  browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu', '--disable-dev-shm-usage']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  await run(page);
  console.log(JSON.stringify({ pass: true, error: null, screenshotPath: null, duration: Date.now() - start }));
  process.exit(0);
} catch (err) {
  let screenshotPath = null;
  try {
    mkdirSync(SCREENSHOTS_DIR, { recursive: true });
    screenshotPath = join(SCREENSHOTS_DIR, `fail-${Date.now()}.png`);
    const pages = await browser?.pages();
    if (pages?.length) await pages[0].screenshot({ path: screenshotPath, fullPage: true });
  } catch {}
  console.log(JSON.stringify({ pass: false, error: err.message, screenshotPath, duration: Date.now() - start }));
  process.exit(1);
} finally {
  try { await browser?.close(); } catch {}
}
