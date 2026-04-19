#!/usr/bin/env node
// Negative test: a real application form with a "Sign in" header link
// (Lever/Smartrecruiters style) must NOT trigger the registration-wall
// detector. Prior to fix #9 this would false-fire.

import puppeteer from 'puppeteer';
import { fillAndMaybeSubmit } from '../appliers/external-filler.js';
import { mkdirSync } from 'fs';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const screenshotDir = resolve(ROOT, 'data', 'errors');
mkdirSync(screenshotDir, { recursive: true });

const MOCK = 'file:///tmp/mock-lever-like.html';

const browser = await puppeteer.launch({ headless: 'new', defaultViewport: { width: 1200, height: 800 } });
const page = await browser.newPage();
try {
  await page.goto(MOCK, { waitUntil: 'domcontentloaded' });
  const result = await fillAndMaybeSubmit({
    page,
    queueItem: { jobId: 'mock-neg' },
    profile: { name: 'Test User', email: 't@example.com', phone: '123' },
    job: { title: 'Senior Engineer', company: 'MockLever', salaryMin: 18000 },
    cvPdfPath: null,
    coverLetterText: 'Dear Hiring Team, hello. Yours sincerely, Test User',
    screenshotDir,
    autoSubmit: false
  });
  console.log('status:', result.status);
  console.log('fieldsFound:', result.fieldsFound);
  if (result.status === 'requires_registration') {
    console.error('FAIL — detector false-fired on a real application form with a Sign-in nav link');
    console.error('evidence:', result.evidence);
    process.exit(1);
  }
  console.log('PASS — detector correctly did NOT fire (real form present)');
} finally {
  await browser.close();
}
