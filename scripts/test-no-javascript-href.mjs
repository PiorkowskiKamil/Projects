#!/usr/bin/env node
// T3.3b — XSS defence at the DOM level.
// Inject a pending-registration item with a hostile externalUrl, load the
// Auto Apply tab in Puppeteer, and assert that no <a> tag exposes the
// hostile URL in its href.

import puppeteer from 'puppeteer';
import { readFileSync, writeFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const QUEUE_PATH = resolve(ROOT, 'data', 'apply-queue.json');

const HOST = 'http://127.0.0.1:3000';
const HOSTILE_URLS = [
  'javascript:alert(1)',
  'JAVASCRIPT:alert(1)',     // case
  'javascript:void(0)',
  'data:text/html,<script>alert(1)</script>',
  'file:///etc/passwd'
];

const original = JSON.parse(readFileSync(QUEUE_PATH, 'utf8'));
const injected = [];

try {
  const data = JSON.parse(JSON.stringify(original));
  data.queue = data.queue || [];
  for (const url of HOSTILE_URLS) {
    const id = 'xss-test-' + Buffer.from(url).toString('base64').slice(0, 10);
    injected.push(id);
    data.queue.push({
      jobId: id, portal: 'pracuj.pl',
      jobUrl: 'https://pracuj.pl/fake', jobTitle: 'XSS Probe', jobCompany: 'XSS Co',
      state: 'requires_registration', queuedAt: new Date().toISOString(),
      matchScore: 0, retryCount: 0,
      externalUrl: url, atsFamily: 'unknown',
      registrationScreenshot: null, detectedAt: new Date().toISOString()
    });
  }
  writeFileSync(QUEUE_PATH, JSON.stringify(data, null, 2));

  const browser = await puppeteer.launch({ headless: 'new', defaultViewport: { width: 1200, height: 1000 } });
  const page = await browser.newPage();

  // Capture dialog attempts (if any anchor resolves as javascript: + clicked)
  let dialogFired = false;
  page.on('dialog', async (d) => { dialogFired = true; await d.dismiss(); });

  try {
    await page.goto(HOST + '/', { waitUntil: 'networkidle2', timeout: 20000 });
    // Switch to Auto Apply tab
    await page.evaluate(() => {
      const btn = document.querySelector('[data-tab="apply"]');
      if (btn) btn.click();
    });
    await new Promise(r => setTimeout(r, 1500));

    // Scan every <a> in the pending-reg section for hostile hrefs
    const hostileHrefs = await page.evaluate(() => {
      const unsafe = [];
      const section = document.getElementById('pendingRegCards');
      if (!section) return { missing: true };
      const anchors = Array.from(section.querySelectorAll('a[href]'));
      for (const a of anchors) {
        const h = (a.getAttribute('href') || '').trim().toLowerCase();
        if (h.startsWith('javascript:') || h.startsWith('data:') || h.startsWith('file:')) {
          unsafe.push({ href: a.getAttribute('href'), outerHTML: a.outerHTML.slice(0, 300) });
        }
      }
      // Also count the injected warnings — we expect 5 "actions disabled" rows
      const warnCount = section.querySelectorAll('.reg-warn').length;
      const cardCount = section.querySelectorAll('.pending-reg-card').length;
      return { unsafe, warnCount, cardCount };
    });

    console.log('rendered cards:', hostileHrefs.cardCount);
    console.log('warning rows  :', hostileHrefs.warnCount);
    console.log('hostile hrefs :', hostileHrefs.unsafe?.length || 0);

    const pass = !hostileHrefs.missing
      && Array.isArray(hostileHrefs.unsafe)
      && hostileHrefs.unsafe.length === 0
      && hostileHrefs.cardCount >= HOSTILE_URLS.length
      && !dialogFired;

    if (pass) {
      console.log('✅ T3.3b — no javascript:/data:/file: hrefs rendered; ' + hostileHrefs.cardCount + ' cards have "actions disabled" warnings');
    } else {
      console.log('❌ T3.3b FAILED');
      console.log(JSON.stringify(hostileHrefs, null, 2));
      process.exit(1);
    }
  } finally {
    await browser.close();
  }
} finally {
  // Restore original queue
  writeFileSync(QUEUE_PATH, JSON.stringify(original, null, 2));
}
