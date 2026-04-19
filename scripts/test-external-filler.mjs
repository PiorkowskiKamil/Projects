#!/usr/bin/env node
// Isolation test for appliers/external-filler.js against the known HIBERUS Traffit form.
// Fills but does NOT submit (autoSubmit=false). Produces a screenshot + JSON report.
//
// Usage: node scripts/test-external-filler.mjs

import { readFileSync, mkdirSync } from 'fs';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';
import puppeteer from 'puppeteer';
import { fillAndMaybeSubmit } from '../appliers/external-filler.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

const FORM_URL = 'https://hiberuspoland.traffit.com/public/form/a/827da41a9ed0b7cc4e863ec879fd446c7276395a';
const CV_PATH = resolve(ROOT, 'data', 'cvs', 'pracuj.pl-back-end-developer-hiberus-poland-sp-ka-z-ogranicz-566.pdf');

const profile = JSON.parse(readFileSync(resolve(ROOT, 'data', 'profile.json'), 'utf8'));
const coverLetterText = 'Dear Hiring Team,\n\n' +
  'I am writing to express strong interest in the Back-end Developer role at Hiberus Poland. My production experience building full-stack systems — particularly AI-tooled development workflows — matches your need directly.\n\n' +
  'Yours sincerely,\nKamil Piorkowski';

const job = {
  title: 'Back-end Developer',
  company: 'HIBERUS POLAND',
  salaryMin: 18000,
  salaryMax: 21000
};

const screenshotDir = resolve(ROOT, 'data', 'errors');
mkdirSync(screenshotDir, { recursive: true });

const browser = await puppeteer.launch({ headless: false, defaultViewport: null, args: ['--window-size=1400,1000'] });
const page = await browser.newPage();
try {
  console.log(`[test] navigating to ${FORM_URL}`);
  await page.goto(FORM_URL, { waitUntil: 'networkidle2', timeout: 45000 });

  const result = await fillAndMaybeSubmit({
    page, queueItem: { jobId: 'test-hiberus' }, profile, job,
    cvPdfPath: CV_PATH, coverLetterText,
    screenshotDir,
    autoSubmit: false   // ← KEY: fill only, don't actually submit
  });

  console.log('\n[test] RESULT:');
  console.log(JSON.stringify({
    status: result.status,
    fieldsFound: result.fieldsFound,
    filled: result.fieldsFilled?.map(f => `${f.kind}: "${f.label}"`),
    skipped: result.fieldsSkipped?.map(f => `${f.label} (${f.reason})`),
    requiredUnfilled: result.requiredUnfilled?.map(f => f.label),
    consent: `${result.consentTicked}/${result.consentTotal}`,
    screenshot: result.screenshot,
    externalUrl: result.externalUrl
  }, null, 2));

  console.log('\n[test] Browser stays open 30s for review. Ctrl+C to close.');
  await new Promise(r => setTimeout(r, 30000));
} finally {
  await browser.close();
}
