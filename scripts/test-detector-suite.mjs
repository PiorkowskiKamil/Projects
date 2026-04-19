#!/usr/bin/env node
// Tier 1 — registration-wall detector test suite.
//
// Covers:
//   T1.1 positive: hand-crafted sign-in wall with password → MUST fire
//   T1.2 negative: Lever-like real form + sign-in nav link → MUST NOT fire
//   T1.3 Workday-iframe simulation (0 fillable, sign-in CTA, no blocker) → MUST NOT fire
//   T1.4 Create-account CTA alone (no password, no blocker) → MUST NOT fire
//   T1.5 Blocker text + 2 fields, no password → MUST fire
//   T1.6 guessAtsFamily URL matrix
//   T1.0a Real Greenhouse listing (static HTML) → MUST NOT fire
//   T1.0b Real Workday sign-in page (live Puppeteer navigation) → informational

import puppeteer from 'puppeteer';
import { mkdirSync } from 'fs';
import { dirname, resolve } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { fillAndMaybeSubmit, guessAtsFamily } from '../appliers/external-filler.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const screenshotDir = resolve(ROOT, 'data', 'errors');
mkdirSync(screenshotDir, { recursive: true });

async function runDetector(page) {
  return await fillAndMaybeSubmit({
    page,
    queueItem: { jobId: 'test-suite' },
    profile: { name: 'Test User', email: 't@example.com', phone: '123' },
    job: { title: 'Test', company: 'Test Co', salaryMin: 18000 },
    cvPdfPath: null,
    coverLetterText: 'Dear Hiring Team, hello. Yours sincerely, Test User',
    screenshotDir,
    autoSubmit: false
  });
}

const cases = [
  { id: 'T1.1',  file: '/tmp/mock-signin-wall.html',        mustFire: true,  reason: 'existing positive (password + blocker)' },
  { id: 'T1.2',  file: '/tmp/mock-lever-like.html',         mustFire: false, reason: 'Lever-like real form with sign-in nav link' },
  { id: 'T1.3',  file: '/tmp/mock-workday-iframe.html',     mustFire: false, reason: 'Workday iframe: 0 fillable, sign-in CTA, no blocker' },
  { id: 'T1.4',  file: '/tmp/mock-create-account-cta.html', mustFire: false, reason: 'Create-account CTA alone' },
  { id: 'T1.5',  file: '/tmp/mock-blocker-thin-form.html',  mustFire: true,  reason: 'Blocker text + 2 fields, no password' },
  { id: 'T1.0a', file: '/tmp/real-ats-greenhouse.html',     mustFire: false, reason: 'Real Greenhouse listing (Stripe) — break tautology' }
];

const browser = await puppeteer.launch({ headless: 'new', defaultViewport: { width: 1200, height: 800 } });
let pass = 0, fail = 0;
const failures = [];

for (const c of cases) {
  const page = await browser.newPage();
  try {
    const url = pathToFileURL(c.file).href;
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15000 });
    const result = await runDetector(page);
    const fired = result.status === 'requires_registration';
    const ok = fired === c.mustFire;
    const icon = ok ? '✅' : '❌';
    console.log(`${icon} ${c.id} — ${c.reason}`);
    console.log(`       fired=${fired}, expected=${c.mustFire}, evidence=${result.evidence || '(not present)'}, fieldsFound=${result.fieldsFound || 0}`);
    if (ok) pass++; else {
      fail++;
      failures.push({ id: c.id, expected: c.mustFire, got: fired, evidence: result.evidence });
    }
  } catch (e) {
    fail++;
    failures.push({ id: c.id, error: e.message });
    console.log(`❌ ${c.id} — error: ${e.message}`);
  } finally {
    await page.close();
  }
}

// T1.0b — real Workday, live navigation (informational)
try {
  const page = await browser.newPage();
  await page.goto('https://workday.wd5.myworkdayjobs.com/Workday', { waitUntil: 'networkidle2', timeout: 25000 });
  const result = await runDetector(page);
  const fired = result.status === 'requires_registration';
  console.log(`ℹ️  T1.0b — Live Workday: fired=${fired}, evidence=${result.evidence || '(n/a)'}, fieldsFound=${result.fieldsFound || 0}`);
  await page.close();
} catch (e) {
  console.log(`ℹ️  T1.0b — live Workday skipped (${e.message.slice(0, 80)})`);
}

await browser.close();

// T1.6 — guessAtsFamily URL matrix
console.log('\n--- T1.6 guessAtsFamily matrix ---');
const matrix = [
  ['https://abc.workday.com/careers/job/123', 'workday'],
  ['https://boards.greenhouse.io/stripe', 'greenhouse'],
  ['https://jobs.lever.co/github', 'lever'],
  ['https://jobs.smartrecruiters.com/foo', 'smartrecruiters'],
  ['https://foo.traffit.com/public/form/a/xyz', 'traffit'],
  ['https://apply.workable.com/company/j/abc', 'workable'],
  ['https://boards.bamboohr.com/abc', 'bamboohr'],
  ['https://jobs.ashbyhq.com/abc', 'ashby'],
  ['https://careers.google.com/jobs/results/', 'google-careers'],
  ['https://random-company.com/careers/apply', 'unknown']
];
let atsPass = 0, atsFail = 0;
for (const [url, expected] of matrix) {
  const actual = guessAtsFamily(url, '');
  const ok = actual === expected;
  console.log(`  ${ok ? '✅' : '❌'} ${url.padEnd(55)} → ${actual} ${ok ? '' : `(expected ${expected})`}`);
  if (ok) atsPass++; else atsFail++;
}

console.log(`\n=== Tier 1 summary: detector ${pass}/${pass+fail} passed, ATS ${atsPass}/${atsPass+atsFail} passed ===`);
if (fail > 0 || atsFail > 0) {
  console.log('Failures:', JSON.stringify(failures, null, 2));
  process.exit(1);
}
