#!/usr/bin/env node
// Re-render a CL PDF from a patched text file + existing config. No API calls.
// Usage: node scripts/rerender-cl-from-text.mjs <jobId> <body-text-path>

import { readFileSync, writeFileSync } from 'fs';
import { dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';
import { coverLetterToHtml } from '../lib/cv-templates.js';
import { launchForPdf, PDF_OPTIONS } from '../lib/browser.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

const jobId = process.argv[2];
const textPath = process.argv[3];
if (!jobId || !textPath) {
  console.error('Usage: node rerender-cl-from-text.mjs <jobId> <body-text-path>');
  process.exit(1);
}

const body = readFileSync(textPath, 'utf8');
const profile = JSON.parse(readFileSync(join(ROOT, 'data', 'profile.json'), 'utf8'));
const allJobs = JSON.parse(readFileSync(join(ROOT, 'data', 'jobs.json'), 'utf8'));
const job = (allJobs.jobs || []).find(j => j.id === jobId) || { title: '', company: '' };
let headline = profile.title;
try {
  const cfg = JSON.parse(readFileSync(join(ROOT, 'data', 'cv-configs', `${jobId}.json`), 'utf8'));
  headline = cfg.headline?.en || headline;
} catch {}

const html = coverLetterToHtml(body, profile, job, { headline });
const { browser, page } = await launchForPdf();
try {
  await page.setContent(html, { waitUntil: 'networkidle0' });
  const pdf = await page.pdf(PDF_OPTIONS);
  const out = join(ROOT, 'data', 'cover-letters', `cl-${jobId}-v3.pdf`);
  writeFileSync(out, pdf);
  console.log(`wrote ${out}`);
} finally {
  await browser.close();
}
