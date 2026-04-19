#!/usr/bin/env node
// Verifies external-filler's registration-wall detector on a local mock page.
// No network, no API call — fast, deterministic.

import puppeteer from 'puppeteer';
import { fillAndMaybeSubmit } from '../appliers/external-filler.js';
import { mkdirSync } from 'fs';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const screenshotDir = resolve(ROOT, 'data', 'errors');
mkdirSync(screenshotDir, { recursive: true });

const MOCK = 'file:///tmp/mock-signin-wall.html';

const browser = await puppeteer.launch({ headless: 'new', defaultViewport: { width: 1200, height: 800 } });
const page = await browser.newPage();
try {
  await page.goto(MOCK, { waitUntil: 'domcontentloaded' });
  const result = await fillAndMaybeSubmit({
    page,
    queueItem: { jobId: 'mock' },
    profile: { name: 'Test User', email: 't@example.com', phone: '123' },
    job: { title: 'Test', company: 'MockCorp', salaryMin: 18000 },
    cvPdfPath: null,
    coverLetterText: 'Dear Hiring Team, hello. Yours sincerely, Test User',
    screenshotDir,
    autoSubmit: false
  });
  console.log('status:', result.status);
  console.log('atsFamily:', result.atsFamily);
  console.log('evidence:', result.evidence);
  console.log('externalUrl:', result.externalUrl);
  console.log('screenshot:', result.screenshot);
  if (result.status !== 'requires_registration') {
    console.error('FAIL — detector did not fire');
    process.exit(1);
  }
  console.log('PASS — detector fired with expected status');
} finally {
  await browser.close();
}
