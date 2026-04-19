#!/usr/bin/env node
// Re-render an existing cover letter PDF through the updated coverLetterToHtml.
// Uses the text already on disk — NO Anthropic API call.
//
// Usage: node scripts/rerender-cl-local.mjs <jobId>

import { readFileSync, writeFileSync } from 'fs';
import { execFileSync } from 'child_process';
import { dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';
import { coverLetterToHtml } from '../lib/cv-templates.js';
import { launchForPdf, PDF_OPTIONS } from '../lib/browser.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

const jobId = process.argv[2];
if (!jobId) {
  console.error('Usage: node scripts/rerender-cl-local.mjs <jobId>');
  process.exit(1);
}

// Extract text from the existing CL PDF on disk
const oldCl = join(ROOT, 'data', 'cover-letters', `cl-${jobId}.pdf`);
const clText = execFileSync('pdftotext', ['-layout', oldCl, '-'], { encoding: 'utf8' });
// pdftotext -layout inserts the header (name, contact, date, recipient) into the output.
// Drop everything before "Dear" so only the body makes it into the new render.
const bodyStart = clText.search(/^\s*Dear\b/m);
const body = bodyStart >= 0 ? clText.slice(bodyStart) : clText;
console.log(`[rerender] extracted ${body.length} chars of CL body`);

// Load profile + job + config
const profile = JSON.parse(readFileSync(join(ROOT, 'data', 'profile.json'), 'utf8'));
const allJobs = JSON.parse(readFileSync(join(ROOT, 'data', 'jobs.json'), 'utf8'));
const job = (allJobs.jobs || []).find(j => j.id === jobId) || { title: '', company: '' };
let headline = profile.title;
try {
  const cfg = JSON.parse(readFileSync(join(ROOT, 'data', 'cv-configs', `${jobId}.json`), 'utf8'));
  headline = cfg.headline?.en || headline;
} catch { /* no config, fall back to profile title */ }
console.log(`[rerender] headline: "${headline}"`);

const html = coverLetterToHtml(body, profile, job, { headline });
const htmlOut = `/tmp/cl-${jobId}-rerendered.html`;
writeFileSync(htmlOut, html);

const { browser, page } = await launchForPdf();
try {
  await page.setContent(html, { waitUntil: 'networkidle0' });
  const pdf = await page.pdf(PDF_OPTIONS);
  const out = join(ROOT, 'data', 'cover-letters', `cl-${jobId}-v2.pdf`);
  writeFileSync(out, pdf);
  console.log(`[rerender] wrote ${out}`);
} finally {
  await browser.close();
}
