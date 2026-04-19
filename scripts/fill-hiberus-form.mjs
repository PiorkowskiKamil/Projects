#!/usr/bin/env node
// One-off: fill the HIBERUS traffit external form for the Back-end Developer role.
// Usage:
//   node scripts/fill-hiberus-form.mjs              # fills, screenshots, PAUSES before submit
//   node scripts/fill-hiberus-form.mjs --confirm    # fills + submits
//
// Reads profile.json + /tmp/hiberus-cl-opener.txt (cover letter opener).
// CV: data/cvs/pracuj.pl-back-end-developer-hiberus-poland-sp-ka-z-ogranicz-566.pdf

import puppeteer from 'puppeteer';
import { readFileSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join, resolve } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

const FORM_URL = 'https://hiberuspoland.traffit.com/public/form/a/827da41a9ed0b7cc4e863ec879fd446c7276395a';
const CV_PATH = resolve(ROOT, 'data/cvs/pracuj.pl-back-end-developer-hiberus-poland-sp-ka-z-ogranicz-566.pdf');
const CL_OPENER_PATH = '/tmp/hiberus-cl-opener.txt';
const SCREENSHOT_PATH = '/tmp/hiberus-form-filled.png';

const CONFIRM = process.argv.includes('--confirm');

function todayYMD() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${y}/${m}/${dd}`;
}

const profile = JSON.parse(readFileSync(join(ROOT, 'data', 'profile.json'), 'utf-8'));
const [firstName, ...rest] = profile.name.split(' ');
const lastName = rest.join(' ');
const phoneValue = profile.phone; // keep "+48 531 970 639" format

const aboutYourself = existsSync(CL_OPENER_PATH)
  ? readFileSync(CL_OPENER_PATH, 'utf-8').trim()
  : '';

if (!existsSync(CV_PATH)) {
  console.error(`[fatal] CV not found at ${CV_PATH}`);
  process.exit(1);
}
if (!aboutYourself) {
  console.warn(`[warn] No cover-letter opener found at ${CL_OPENER_PATH} — "about yourself" will be left blank`);
}

const STATE = { firstName, lastName, email: profile.email, phone: phoneValue, aboutYourself,
                availabilityDate: todayYMD().replace(/\//g, '/'),
                englishLevel: 'C2', b2bSalary: '18 000 PLN' };

console.log('[hiberus] starting puppeteer');
const browser = await puppeteer.launch({ headless: false, defaultViewport: null, args: ['--window-size=1400,1000'] });
const page = await browser.newPage();

try {
  console.log(`[hiberus] navigating to ${FORM_URL}`);
  await page.goto(FORM_URL, { waitUntil: 'networkidle2', timeout: 45000 });
  await new Promise(r => setTimeout(r, 2000));

  // --- Text inputs ---
  const typeInto = async (selector, value) => {
    await page.waitForSelector(selector, { visible: true, timeout: 10000 });
    await page.click(selector, { clickCount: 3 });
    await page.type(selector, value, { delay: 60 + Math.random() * 80 });
  };

  await typeInto('input[name="dynamic_form[properties][1046][3022]"]', STATE.firstName);
  await typeInto('input[name="dynamic_form[properties][1046][3023]"]', STATE.lastName);
  await typeInto('input[name="dynamic_form[properties][1046][3025]"]', STATE.email);
  // Phone: keep original "+48 ..." format — form takes free-text
  await typeInto('input[name="dynamic_form[properties][1046][3026]"]', STATE.phone);

  // Required text inputs in "Dodatkowe pytania" (additional questions)
  await typeInto('input[name="dynamic_form[properties][1047][3019]"]', STATE.availabilityDate);
  await typeInto('input[name="dynamic_form[properties][1047][3020]"]', STATE.englishLevel);

  // Textareas
  if (STATE.aboutYourself) {
    await page.click('textarea[name="dynamic_form[properties][1046][3027]"]');
    await page.type('textarea[name="dynamic_form[properties][1046][3027]"]', STATE.aboutYourself, { delay: 10 });
  }
  await page.click('textarea[name="dynamic_form[properties][1047][3021]"]');
  await page.type('textarea[name="dynamic_form[properties][1047][3021]"]', STATE.b2bSalary, { delay: 30 });

  // --- CV upload via file chooser (simulates a real user click) ---
  console.log('[hiberus] uploading CV from', CV_PATH);
  const cvSelector = 'input[type="file"][name="dynamic_form[properties][1046][3024]"]';
  await page.waitForSelector(cvSelector, { timeout: 10000 });
  try {
    const [fileChooser] = await Promise.all([
      page.waitForFileChooser({ timeout: 8000 }),
      page.click(cvSelector)
    ]);
    await fileChooser.accept([CV_PATH]);
    console.log('[hiberus] file chooser accepted CV');
  } catch (e) {
    console.warn('[hiberus] fileChooser flow failed:', e.message, '— falling back to direct uploadFile');
    const fileInput = await page.$(cvSelector);
    await fileInput.uploadFile(CV_PATH);
    await page.evaluate((sel) => {
      const el = document.querySelector(sel);
      if (el) {
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }, cvSelector);
  }
  await new Promise(r => setTimeout(r, 2500));
  // Verify
  const cvCheck = await page.evaluate((sel) => {
    const el = document.querySelector(sel);
    const files = el?.files ? Array.from(el.files).map(f => ({ name: f.name, size: f.size })) : [];
    const parent = el?.closest('.form-group, .form-field, .field-group, div');
    const display = parent?.innerText?.slice(0, 200);
    return { files, display };
  }, cvSelector);
  console.log('[hiberus] CV upload check:', JSON.stringify(cvCheck));
  if (!cvCheck.files.length) console.warn('[hiberus] WARNING: no file on the input after upload — upload may have failed');

  // --- Dropdowns via Selectize JS API (bypass click-scrape) ---
  // Wait for selectize to attach to each native select
  await page.waitForFunction(() => {
    const a = document.querySelector('#dynamic_form_properties_1046_3029');
    const b = document.querySelector('#dynamic_form_properties_1046_3028');
    return a && a.selectize && b && b.selectize && Object.keys(a.selectize.options).length > 0;
  }, { timeout: 10000 });

  // Selectize stores options keyed by value; the label field name varies.
  // Probe one option to find the real text field, then select by value.
  const probeSelectize = async (selectId) => {
    return await page.evaluate((id) => {
      const el = document.querySelector('#' + id);
      const sz = el && el.selectize;
      if (!sz) return { error: 'no selectize on ' + id };
      const values = Object.keys(sz.options);
      const sample = sz.options[values[0]] || {};
      const keys = Object.keys(sample);
      const labelField = sz.settings && sz.settings.labelField;
      const valueField = sz.settings && sz.settings.valueField;
      return {
        count: values.length,
        keys,
        sample,
        labelField,
        valueField,
        // dump up to 10 options as { value, ...rest }
        options: values.slice(0, 10).map(v => sz.options[v])
      };
    }, selectId);
  };

  const availProbe = await probeSelectize('dynamic_form_properties_1046_3029');
  console.log('[hiberus] availability probe:', JSON.stringify(availProbe, null, 2));
  const availAllOpts = await page.evaluate(() => {
    const sz = document.querySelector('#dynamic_form_properties_1046_3029').selectize;
    return Object.values(sz.options);
  });
  // Try common label fields in order
  const labelOf = (o) => o.text || o.name || o.label || o.title || (availProbe.labelField && o[availProbe.labelField]) || '';
  const pickAvail = availAllOpts.find(o => /natychmiast|od zaraz|immediate|now/i.test(labelOf(o))) || availAllOpts[0];
  if (pickAvail) {
    const pickVal = pickAvail.value || pickAvail[availProbe.valueField];
    console.log(`[hiberus] selecting availability: value=${pickVal} text="${labelOf(pickAvail)}"`);
    await page.evaluate((value) => {
      document.querySelector('#dynamic_form_properties_1046_3029').selectize.setValue(value);
    }, pickVal);
  } else {
    console.warn('[hiberus] no availability option found');
  }

  // Języki obce (multi-select) — same pattern
  const langProbe = await probeSelectize('dynamic_form_properties_1046_3028');
  console.log('[hiberus] language probe count:', langProbe.count, 'keys:', langProbe.keys, 'labelField:', langProbe.labelField);
  const langAllOpts = await page.evaluate(() => {
    const sz = document.querySelector('#dynamic_form_properties_1046_3028').selectize;
    return Object.values(sz.options);
  });
  const labelOfLang = (o) => o.text || o.name || o.label || o.title || (langProbe.labelField && o[langProbe.labelField]) || '';
  const pickLangs = langAllOpts.filter(o => /^\s*(polish|polski|english|angielski)\s*$/i.test(labelOfLang(o)));
  console.log('[hiberus] languages picking:', pickLangs.map(p => `${p.value || '?'}:${labelOfLang(p)}`));
  for (const p of pickLangs) {
    const val = p.value || p[langProbe.valueField];
    await page.evaluate((value) => {
      document.querySelector('#dynamic_form_properties_1046_3028').selectize.addItem(value, true);
    }, val);
  }
  await new Promise(r => setTimeout(r, 500));

  // --- Consent checkboxes ---
  console.log('[hiberus] checking consent boxes');
  await page.evaluate(() => {
    document.querySelectorAll('input[type="checkbox"][name^="dynamic_form[provisions]"]').forEach(cb => {
      if (!cb.checked) cb.click();
    });
  });
  await new Promise(r => setTimeout(r, 500));

  // Screenshot before submit
  await page.screenshot({ path: SCREENSHOT_PATH, fullPage: true });
  console.log(`[hiberus] screenshot saved to ${SCREENSHOT_PATH}`);

  if (!CONFIRM) {
    console.log('[hiberus] --- NOT SUBMITTING (pass --confirm to actually submit) ---');
    console.log('[hiberus] Browser will stay open for 60s for review. Ctrl+C to abort.');
    await new Promise(r => setTimeout(r, 60000));
  } else {
    console.log('[hiberus] --- CLICKING Wyślij ---');
    await page.click('#dynamic_form_submit');
    await new Promise(r => setTimeout(r, 5000));
    await page.screenshot({ path: '/tmp/hiberus-form-after-submit.png', fullPage: true });
    console.log('[hiberus] post-submit screenshot: /tmp/hiberus-form-after-submit.png');
    await new Promise(r => setTimeout(r, 3000));
  }
} catch (err) {
  console.error('[hiberus] error:', err.message);
  await page.screenshot({ path: '/tmp/hiberus-form-error.png', fullPage: true }).catch(() => {});
} finally {
  await browser.close();
}
