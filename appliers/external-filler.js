// Generic external-form filler. When pracuj / indeed / etc. redirect the
// Puppeteer page to an employer-hosted ATS (Traffit, Workable, Greenhouse,
// Lever, etc.), this module scans the form, classifies each field by its
// visible label, fills it with candidate data, ticks consent checkboxes,
// and optionally submits.
//
// v1 covers: text/email/tel/url inputs, textarea, file input, selectize
// single/multi dropdowns, native <select>, consent checkboxes.
// Bails (returns status !== submitted) on CAPTCHA, multi-step, or any
// required field we couldn't confidently fill.

// ── Field classifier ─────────────────────────────────────────────────────
// Order matters: more specific patterns first.
const FIELD_MAP = [
  { re: /(linked.?in)/i,                                               kind: 'linkedin' },
  { re: /(github)/i,                                                   kind: 'github' },
  { re: /(first.?name|given.?name|imi[eęę])/i,                         kind: 'first_name' },
  { re: /(last.?name|family.?name|surname|nazwisko)/i,                 kind: 'last_name' },
  // Reject labels that contain "Company Name" / "User Name" / "Firm Name" (the
  // "Name" token belongs to the preceding noun, not to a person-name field).
  // Uses a negative lookbehind to guard the `(^|\s)name` path.
  { re: /\bfull.?name\b|\byour.?name\b|(?<!\b(?:company|firm|user)\s+)(^|\s)name\b(?!.*(?:company|firm|user))/i, kind: 'full_name' },
  { re: /(e[-\s]?mail)/i,                                              kind: 'email' },
  { re: /(phone|telefon|numer.*(kom|tel)|mobile|gsm)/i,                kind: 'phone' },
  { re: /(cv|resume|curriculum.?vitae)/i,                              kind: 'cv_file',       type: 'file' },
  { re: /(cover.?letter|list.?motywacyjn)/i,                           kind: 'cover_letter',  type: 'textarea' },
  { re: /(about.?you|tell.?us|powied.*o.?sobie|wi[eę]cej.?o.?sobie)/i, kind: 'about_me',      type: 'textarea' },
  { re: /(salary|wynagrodz|oczekiwani[a-z]*\s*finansow|expected.?earn|compensation)/i, kind: 'salary' },
  { re: /(availability|dost[eę]pnoś|start.?date|kiedy.?mo[zż]esz|earliest.?start|when\s+can\s+you\s+start)/i, kind: 'availability' },
  { re: /(english|angielsk)/i,                                         kind: 'english_level' },
  { re: /(polish|polsk)/i,                                             kind: 'polish_level' },
  { re: /(languages|j[eę]zyk)/i,                                       kind: 'languages_multi' },
  { re: /(city|miasto)/i,                                              kind: 'city' },
  { re: /(country|kraj|nationality|narodowoś)/i,                       kind: 'country' },
  { re: /(location|lokaliz)/i,                                         kind: 'location' },
  { re: /(years.?of|lat.*do[sś]wiadcz|experience.?year)/i,             kind: 'years_experience' },
  { re: /(portfolio|website|strona|personal.?site)/i,                  kind: 'portfolio' },
];

const CONSENT_RE = /(consent|zgoda|zgadzam|wyrażam|rodo|przetwarzani.?danych|polityka.?prywatno|privacy|terms)/i;
const SUBMIT_RE = /^(wy[sś]lij|send|submit|aplikuj|apply|z[lł]o[zż].?aplikacj|zatwierd[zź])$/i;

// ── Pre-computed question defaults (Pattern B) ──────────────────────────
// Static answers that don't depend on profile/job are loaded from
// `data/question-defaults.json`. Lets Kamil edit common answers without
// touching code. Derived values (name/email/phone/salary/about_me/...) stay
// computed from profile + job context, see valueFor() below.
import { readFileSync as _readQD } from 'fs';
import { dirname as _dirnameQD, resolve as _resolveQD } from 'path';
import { fileURLToPath as _fileURLToPathQD } from 'url';
import { getAnswer as _answerCacheGet, cacheAnswer as _answerCacheSet, recordHit as _answerCacheHit } from '../lib/answer-cache.js';
let _questionDefaults = null;
function loadQuestionDefaults() {
  try {
    const p = _resolveQD(_dirnameQD(_fileURLToPathQD(import.meta.url)), '..', 'data', 'question-defaults.json');
    const raw = JSON.parse(_readQD(p, 'utf8'));
    const clean = { ...raw };
    delete clean._meta;
    return clean;
  } catch {
    // Fall back to the same literals we had hardcoded before Pattern B.
    return {
      english_level: 'C2', polish_level: 'Native',
      city: 'Warsaw', country: 'Poland', location: 'Warsaw, Poland',
      years_experience: '2', linkedin: '', github: '', portfolio: ''
    };
  }
}
function getQuestionDefaults() {
  // Re-read on each fill cycle so edits take effect without restarting the server.
  _questionDefaults = loadQuestionDefaults();
  return _questionDefaults;
}

// ── ATS family fingerprinting ───────────────────────────────────────────
// Used for (a) telemetry in the pending-registration queue and
// (b) V2 auto-registration (per-family credential handling, email-link parsing).
export function guessAtsFamily(url, html) {
  const u = (url || '').toLowerCase();
  const h = (html || '').toLowerCase().slice(0, 50000);
  if (u.includes('.workday.com') || h.includes('workday'))            return 'workday';
  if (u.includes('greenhouse.io') || h.includes('greenhouse'))        return 'greenhouse';
  if (u.includes('lever.co') || h.includes('lever.co'))               return 'lever';
  if (u.includes('smartrecruiters.com') || h.includes('smartrecruiters')) return 'smartrecruiters';
  if (u.includes('.traffit.com') || h.includes('traffit'))            return 'traffit';
  if (u.includes('workable.com') || h.includes('workable'))           return 'workable';
  if (u.includes('bamboohr.com') || h.includes('bamboohr'))           return 'bamboohr';
  if (u.includes('ashbyhq.com') || h.includes('ashbyhq'))             return 'ashby';
  if (u.includes('careers.google.com'))                               return 'google-careers';
  if (u.includes('jobs.microsoft.com'))                               return 'microsoft-careers';
  if (u.includes('icims.com'))                                        return 'icims';
  if (u.includes('taleo.net'))                                        return 'taleo';
  if (u.includes('successfactors.eu') || u.includes('successfactors.com')) return 'successfactors';
  return 'unknown';
}

// ── Registration-wall detector ──────────────────────────────────────────
// Some ATS hide the application form behind a sign-in / sign-up requirement.
// Detect this early so we don't waste time scanning fields that aren't there.
// Returns { required: boolean, evidence: string } so callers can log clearly.
async function detectRegistrationWall(page) {
  return await page.evaluate(() => {
    const text = (document.body?.innerText || '').toLowerCase();
    const ctaTexts = Array.from(document.querySelectorAll('button, a, [role="button"]'))
      .map(b => ((b.innerText || b.textContent || '') + '').trim().toLowerCase())
      .filter(t => t && t.length < 60);

    // Explicit sign-up / sign-in CTAs that employers show when forcing registration.
    const SIGN_UP_RE = /^(create (an? )?account|sign ?up|register|zarejestruj|utw[óo]rz konto|zak[lł][oó][zż].?konto|załó[zż] konto)$/i;
    const SIGN_IN_RE = /^(sign ?in|log ?in|zaloguj|login)( here| now)?$/i;
    const hasSignUpCta = ctaTexts.some(t => SIGN_UP_RE.test(t));
    const hasSignInCta = ctaTexts.some(t => SIGN_IN_RE.test(t));

    // "Must be logged in" style copy.
    const BLOCKER_TEXT_RE = /(please (sign|log)[- ]?in|must be (signed|logged)[- ]?in|you need an account|need to (create|register) an account|sign in to (apply|continue)|zaloguj si[eę] aby|wymagane.?logowani|utw[óo]rz konto aby|musisz si[eę] zalogowa)/i;
    const hasBlockerText = BLOCKER_TEXT_RE.test(text);

    // Count fillable fields in the active viewport. If a real application form
    // is rendered, we expect ≥ 3 inputs (name + email + something). A pure
    // sign-in gate usually has only email + password.
    const allInputs = Array.from(document.querySelectorAll('input:not([type=hidden]):not([type=submit]):not([type=button])'));
    const visibleFillable = allInputs.filter(el => el.offsetParent !== null && el.type !== 'checkbox' && el.type !== 'radio');
    const fillableCount = visibleFillable.length + document.querySelectorAll('textarea:not([hidden])').length;

    // Password field is a strong signal — real application forms almost never have one.
    const hasPasswordField = visibleFillable.some(el => el.type === 'password');

    const evidenceParts = [];
    if (hasSignUpCta)  evidenceParts.push('signup-cta');
    if (hasSignInCta)  evidenceParts.push('signin-cta');
    if (hasBlockerText) evidenceParts.push('blocker-text');
    if (hasPasswordField) evidenceParts.push('password-field');
    evidenceParts.push(`fillable=${fillableCount}`);

    // Calibrated trigger logic (fix for validator finding #9):
    // - A visible password input is, by itself, a strong signal — apply forms
    //   almost never have one. This catches pure sign-in gates cleanly.
    // - Explicit blocker copy ("please sign in to apply") combined with a thin
    //   form (< 4 fillable inputs) catches gates that don't expose a password.
    // - Sign-in/up NAV CTAs alone are too weak — they appear on every site's
    //   header and would false-fire on Lever/Smartrecruiters forms whose
    //   application fields are inlined with a "Sign in" header link.
    // - Workday: outer page has 0 fillable (form is in a cross-origin iframe
    //   that we can't introspect). Without password + blocker text, we let the
    //   filler proceed and fail downstream with a clearer error, rather than
    //   falsely marking every Workday job as registration-required.
    const required = hasPasswordField || (hasBlockerText && fillableCount < 4);
    return { required, evidence: evidenceParts.join(','), fillableCount };
  });
}

// ── DOM scanner (runs in page context) ───────────────────────────────────
function browserSide_scanFieldsSource() {
  const out = [];
  const nodes = document.querySelectorAll('input, textarea, select');
  let idx = 0;
  for (const el of nodes) {
    const type = (el.type || el.tagName || '').toLowerCase();
    if (type === 'hidden' || type === 'submit' || type === 'button' || type === 'reset' || type === 'image') continue;
    // Skip Selectize's internal proxy text-inputs — they're widget plumbing, not real form fields.
    // Native <select> elements hidden behind a Selectize widget are STILL valid fillable targets
    // and must be kept (even if offsetParent is null because Selectize hid them via CSS).
    // Selectize's internal text proxy (id ends in "-selectized", class "selectize-input") is widget
    // plumbing. The NATIVE <select> also gets class "selectized" but is the real fillable target.
    if (el.tagName !== 'SELECT') {
      if (el.id && el.id.endsWith('-selectized')) continue;
      if (el.classList && el.classList.contains('selectize-input')) continue;
    }
    const isHiddenSelectize = el.tagName === 'SELECT' && (el.classList?.contains('selectized') || !!el.selectize);
    if (!el.offsetParent && type !== 'file' && type !== 'checkbox' && type !== 'radio' && !isHiddenSelectize) continue;

    // find label: for=id, parent <label>, aria-label, aria-labelledby, placeholder, preceding text
    let label = '';
    if (el.id) {
      const lab = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (lab) label = lab.innerText;
      // Selectize-backed selects: the visible label often binds to the "-selectized" proxy, not the native select.
      if (!label && el.tagName === 'SELECT') {
        const proxy = document.querySelector(`label[for="${CSS.escape(el.id + '-selectized')}"]`);
        if (proxy) label = proxy.innerText;
      }
    }
    if (!label) {
      const parent = el.closest('label');
      if (parent) label = parent.innerText;
    }
    if (!label && el.getAttribute('aria-labelledby')) {
      const lab = document.getElementById(el.getAttribute('aria-labelledby'));
      if (lab) label = lab.innerText;
    }
    if (!label && el.getAttribute('aria-label')) label = el.getAttribute('aria-label');
    if (!label && el.placeholder) label = el.placeholder;
    if (!label && el.name) label = el.name.replace(/[-_\[\]]/g, ' ');

    // nearest preceding text (fallback for unlabeled fields)
    if (!label) {
      let p = el.parentElement;
      for (let k = 0; k < 4 && p; k++) {
        const t = (p.innerText || '').trim().split('\n')[0];
        if (t && t.length < 120) { label = t; break; }
        p = p.parentElement;
      }
    }

    const required = el.required || el.getAttribute('aria-required') === 'true' ||
                     (label && label.includes('*'));
    const stableSel = el.id ? `#${CSS.escape(el.id)}` :
                      el.name ? `${el.tagName.toLowerCase()}[name="${el.name.replace(/"/g,'\\"')}"]` :
                                null;
    if (!stableSel) continue;

    out.push({
      idx: idx++,
      tag: el.tagName.toLowerCase(),
      type,
      selector: stableSel,
      name: el.name || '',
      id: el.id || '',
      label: (label || '').trim().slice(0, 200),
      required,
      multiple: el.multiple || false
    });
  }
  return out;
}

async function scanFields(page) {
  return await page.evaluate(browserSide_scanFieldsSource);
}

// Pattern A: when FIELD_MAP doesn't match, the cache lookup happens inside
// the main fill loop (not here) so we can thread the cached answer through
// fillText/fillTextarea directly rather than forcing it back into a kind.
//
// Pattern D: classifyField now returns {kind, confidence} so the orchestrator
// can pause for human review on low-confidence required fields. Confidence:
//   1.0 — FIELD_MAP regex hit exactly
//   0.8 — cv_file via label match (or file input, which is unambiguous)
//   0.7 — cv_file via "first file input" fallback on unknown label
//   null kind always → confidence 0 (unclassified)
function classifyField(field) {
  const label = field.label || '';
  // File input always maps to CV if the label is CV-ish OR there's no better match
  if (field.type === 'file') {
    if (/(photo|zdj[eę]cie|avatar|logo)/i.test(label)) return { kind: null, confidence: 0 };
    const highConfidenceCv = /(cv|resume|curriculum|życiorys|załącz|attach)/i.test(label);
    return { kind: 'cv_file', confidence: highConfidenceCv ? 1.0 : 0.7 };
  }
  if (field.type === 'checkbox' || field.type === 'radio') {
    if (CONSENT_RE.test(label)) return { kind: 'consent_checkbox', confidence: 1.0 };
    return { kind: null, confidence: 0 }; // unknown checkboxes — don't tick
  }
  // Pre-filter for the full_name ambiguity (team audit #9):
  // "Company Name" / "User Name" / "Firm Name" contain "name" but describe the
  // preceding noun, not a person. Skip the full_name entry in FIELD_MAP for
  // those labels so they fall through to null or to a more specific kind.
  const nameBelongsElsewhere = /\b(company|firm|user|account)\s+name\b/i.test(label);
  for (const m of FIELD_MAP) {
    if (m.type && m.type !== field.tag && m.type !== field.type) continue;
    if (nameBelongsElsewhere && m.kind === 'full_name') continue;
    if (m.re.test(label)) return { kind: m.kind, confidence: 1.0 };
  }
  return { kind: null, confidence: 0 };
}

// ── Fillers ──────────────────────────────────────────────────────────────
function todayYMD(sep = '/') {
  const d = new Date();
  return `${d.getFullYear()}${sep}${String(d.getMonth()+1).padStart(2,'0')}${sep}${String(d.getDate()).padStart(2,'0')}`;
}

function firstNameLastName(profile) {
  const parts = String(profile?.name || '').split(/\s+/).filter(Boolean);
  return { first: parts[0] || '', last: parts.slice(1).join(' ') || '' };
}

function coverLetterOpener(clText) {
  if (!clText) return '';
  const stripped = String(clText).replace(/^\s*Dear[^,\n]+,?\s*/i, '').trim();
  return stripped.split(/\n\s*\n/)[0].trim();
}

async function fillText(page, selector, value) {
  try {
    await page.waitForSelector(selector, { visible: true, timeout: 3000 });
    await page.click(selector, { clickCount: 3 });
    await page.type(selector, String(value), { delay: 25 });
    return true;
  } catch { return false; }
}

async function fillTextarea(page, selector, value) {
  try {
    await page.waitForSelector(selector, { visible: true, timeout: 3000 });
    await page.click(selector);
    await page.type(selector, String(value), { delay: 8 });
    return true;
  } catch { return false; }
}

async function fillFile(page, selector, path) {
  try {
    const el = await page.$(selector);
    if (!el) return false;
    await el.uploadFile(path);
    await page.evaluate((sel) => {
      const e = document.querySelector(sel);
      if (e) { e.dispatchEvent(new Event('input', {bubbles:true})); e.dispatchEvent(new Event('change', {bubbles:true})); }
    }, selector);
    return true;
  } catch { return false; }
}

// Pick dropdown option by candidate regexes (priority). Returns picked value or null.
async function pickSelectOption(page, selector, candidates, { multi = false, all = false } = {}) {
  // Wait for options to populate (selectize loads via XHR; native <select> may be SSR)
  await page.waitForFunction((sel) => {
    const el = document.querySelector(sel);
    if (!el) return false;
    if (el.selectize) return Object.keys(el.selectize.options).length > 0;
    if (el.tagName === 'SELECT') return el.querySelectorAll('option[value]:not([value=""])').length > 0;
    return true;
  }, { timeout: 6000 }, selector).catch(() => {});
  return await page.evaluate(({ selector, candidates, multi, all }) => {
    const el = document.querySelector(selector);
    if (!el) return null;
    const regexes = candidates.map(c => new RegExp(c, 'i'));
    let options = [];
    const labelOf = (o) => {
      const lf = el.selectize?.settings?.labelField;
      return String(
        (lf && o[lf]) ?? o.label ?? o.text ?? o.title ?? o.name ?? o.value ?? ''
      );
    };
    const valueOf = (o) => {
      const vf = el.selectize?.settings?.valueField;
      return String((vf && o[vf]) ?? o.value ?? o.id ?? '');
    };
    if (el.selectize) {
      options = Object.values(el.selectize.options).map(o => ({ value: valueOf(o), text: labelOf(o) }));
    } else if (el.tagName === 'SELECT') {
      options = Array.from(el.querySelectorAll('option'))
        .filter(o => o.value)
        .map(o => ({ value: o.value, text: (o.textContent || '').trim() }));
    } else {
      return null;
    }
    if (options.length === 0) return { ok: false, reason: 'no options loaded' };

    const matches = [];
    for (const re of regexes) {
      for (const o of options) {
        if (re.test(o.text) && !matches.some(m => m.value === o.value)) matches.push(o);
      }
      if (matches.length > 0 && !all) break;
    }
    if (matches.length === 0) return { ok: false, reason: 'no match', sample: options.slice(0, 5).map(o => o.text) };
    const picks = (multi || all) ? matches : [matches[0]];

    if (el.selectize) {
      // Match the call signature we've proven works on this Traffit form:
      // setValue(value) with default silent=false, no clear, no refresh.
      if (multi || all) picks.forEach(p => el.selectize.addItem(p.value));
      else el.selectize.setValue(picks[0].value);
      // Verify via selectize's own getValue (native .selectedOptions can be stale)
      const raw = el.selectize.getValue();
      const selVals = Array.isArray(raw) ? raw.map(String) : [String(raw)];
      const expected = picks.map(p => String(p.value));
      const ok = expected.some(v => selVals.includes(v));
      return { ok, picked: picks.map(p => p.text), selVals };
    }
    // Plain native select
    if (multi) {
      const values = new Set(picks.map(p => p.value));
      Array.from(el.options).forEach(o => o.selected = values.has(o.value));
    } else {
      el.value = picks[0].value;
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    const nativeVals = Array.from(el.selectedOptions || []).map(o => o.value);
    const expected = picks.map(p => p.value);
    return { ok: expected.some(v => nativeVals.includes(v)), picked: picks.map(p => p.text), nativeVals };
  }, { selector, candidates: candidates.map(c => c.source || c), multi, all });
}

async function tickCheckbox(page, selector) {
  try {
    const checked = await page.evaluate((sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      if (!el.checked) el.click();
      return el.checked;
    }, selector);
    return !!checked;
  } catch { return false; }
}

async function clickSubmit(page) {
  return await page.evaluate((patternSrc) => {
    const re = new RegExp(patternSrc, 'i');
    const btns = Array.from(document.querySelectorAll('button, input[type="submit"], a[role="button"]'));
    const btn = btns.find(b => {
      if (b.disabled) return false;
      const text = ((b.innerText || b.value || '') + '').trim();
      return re.test(text);
    });
    if (!btn) return false;
    btn.click();
    return true;
  }, SUBMIT_RE.source);
}

async function detectConfirmation(page) {
  return await page.evaluate(() => {
    const text = (document.body?.innerText || '').toLowerCase();
    return /pomyślnie przesłan|zosta[lł].? wysłan|aplikacja została|dzi[eę]kujemy|application.?(received|submitted|sent)|thank you|wysłano/i.test(text);
  });
}

// ── Orchestrator ─────────────────────────────────────────────────────────
export async function fillAndMaybeSubmit({
  page,
  queueItem,
  profile,
  job,
  cvPdfPath,
  coverLetterText,
  screenshotDir,
  autoSubmit = true
}) {
  const { first, last } = firstNameLastName(profile);
  const salaryLowerBound = String(job?.salaryMin || profile?.minSalary || 18000);
  const aboutMe = coverLetterOpener(coverLetterText);

  const staticDefaults = getQuestionDefaults();
  const valueFor = (kind) => ({
    // Derived from profile + current job:
    first_name: first,
    last_name: last,
    full_name: profile?.name || '',
    email: profile?.email || '',
    phone: profile?.phone || '',
    cover_letter: coverLetterText || '',
    about_me: aboutMe,
    salary: salaryLowerBound,
    availability: todayYMD('/'),
    // Loaded from data/question-defaults.json (Pattern B), overridable without code changes:
    ...staticDefaults
  }[kind]);

  const report = { fieldsFound: 0, fieldsFilled: [], fieldsSkipped: [], requiredUnfilled: [], consentTicked: 0, consentTotal: 0 };

  // Stability wait
  await page.waitForSelector('input, textarea, select, button', { timeout: 12000 }).catch(() => {});
  await new Promise(r => setTimeout(r, 1500));

  // Registration-wall gate: bail cleanly, with artifacts, before wasting time on fields.
  // Produces data the UI needs to show the job in "Pending registration" — URL, ATS family,
  // screenshot, and an HTML snapshot for future DOM debugging (per CLAUDE.md rule).
  const reg = await detectRegistrationWall(page).catch(() => ({ required: false, evidence: 'detector-error' }));
  if (reg.required) {
    const stamp = Date.now();
    const screenshotPath = `${screenshotDir}/requires-registration-${stamp}.png`;
    const htmlPath = `${screenshotDir}/requires-registration-${stamp}.html`;
    try { await page.screenshot({ path: screenshotPath, fullPage: true }); } catch {}
    try {
      const fs = await import('fs');
      const html = await page.content();
      // Keep only a bounded slice so the file isn't multi-MB per registration attempt.
      fs.writeFileSync(htmlPath, html.slice(0, 200_000));
    } catch {}
    const externalUrl = page.url();
    // NOTE (V2): when auto-registration lands, branch here by atsFamily and invoke
    // an ATS-specific register() routine with vault credentials + Gmail IMAP for
    // email-link confirmation. Keeping this as a single bail point keeps that door open.
    const fullHtml = await page.content().catch(() => '');
    return {
      status: 'requires_registration',
      externalUrl,
      atsFamily: guessAtsFamily(externalUrl, fullHtml),
      evidence: reg.evidence,
      screenshot: screenshotPath,
      htmlSnapshot: htmlPath,
      ...report
    };
  }

  const fields = await scanFields(page);
  report.fieldsFound = fields.length;

  for (const f of fields) {
    // Checkboxes / radios are handled entirely by the consent loop below.
    // Classifying them as 'consent_checkbox' here and then falling through to
    // fillText would bogusly mark them as "fill failed" + requiredUnfilled.
    if (f.type === 'checkbox' || f.type === 'radio') continue;

    const { kind, confidence } = classifyField(f);
    if (!kind) {
      // Pattern A: before giving up, check the answer-cache for a prior answer
      // to this question. Cached hits fill text / textarea fields directly.
      // Dropdowns intentionally skip the cache — the value would need to match
      // a real <option>, and we can't know from a cached string alone.
      if (f.tag !== 'select') {
        const cached = _answerCacheGet(f.label);
        if (cached?.answer) {
          const filled = (f.tag === 'textarea')
            ? await fillTextarea(page, f.selector, cached.answer)
            : await fillText(page, f.selector, cached.answer);
          if (filled) {
            _answerCacheHit(f.label);
            // Cache hits are lower confidence than exact FIELD_MAP matches.
            const cacheConfidence = cached.matchType === 'exact' ? 0.9 : 0.6;
            report.fieldsFilled.push({ label: f.label, kind: `cache:${cached.matchType}`, confidence: cacheConfidence });
            if (f.required && cacheConfidence < 0.7) {
              report.lowConfidenceRequired = (report.lowConfidenceRequired || 0) + 1;
            }
            continue;
          }
        }
      }
      if (f.required) report.requiredUnfilled.push({ label: f.label, selector: f.selector });
      report.fieldsSkipped.push({ label: f.label, selector: f.selector, reason: 'no match' });
      continue;
    }

    let ok = false;
    // File input
    if (kind === 'cv_file') {
      ok = await fillFile(page, f.selector, cvPdfPath);
    }
    // Native select / selectize dropdown — special handling for a few kinds
    else if (f.tag === 'select') {
      let picked;
      if (kind === 'availability') {
        picked = await pickSelectOption(page, f.selector, [/natychmiast/, /od zaraz/, /immediate/, /now/]);
      } else if (kind === 'english_level') {
        picked = await pickSelectOption(page, f.selector, [/^C2$/, /fluent/, /native/, /proficient/, /advanced/]);
      } else if (kind === 'polish_level') {
        picked = await pickSelectOption(page, f.selector, [/native/, /^C2$/, /fluent/]);
      } else if (kind === 'languages_multi') {
        picked = await pickSelectOption(page, f.selector, [/^polski$/, /^polish$/, /^angielski$/, /^english$/], { multi: true, all: true });
      } else if (kind === 'country') {
        picked = await pickSelectOption(page, f.selector, [/^poland$/, /^polska$/]);
      } else {
        const val = valueFor(kind);
        if (val) {
          picked = await pickSelectOption(page, f.selector, [new RegExp(`^${val}$`, 'i'), new RegExp(val, 'i')]);
        }
      }
      ok = !!(picked && picked.ok);
      // Attach dropdown-specific diagnostic so the main skip reporter can surface it
      if (!ok && picked && picked.reason) f._dropdownReason = picked.reason;
    }
    // Text / textarea
    else {
      const val = valueFor(kind);
      if (val != null) {
        ok = (f.tag === 'textarea') ? await fillTextarea(page, f.selector, val)
                                    : await fillText(page, f.selector, val);
      }
    }

    if (ok) {
      report.fieldsFilled.push({ label: f.label, kind, confidence });
      if (f.required && confidence < 0.7) {
        report.lowConfidenceRequired = (report.lowConfidenceRequired || 0) + 1;
      }
      // Pattern A: record profile/job-derived fills into the answer-cache so
      // novel labels on other ATSes that ask the same thing can hit the cache.
      // Only cache deterministic, reusable answers (skip derived values like
      // cover_letter, about_me — those are job-specific).
      const REUSABLE = new Set(['english_level', 'polish_level', 'country', 'city', 'location', 'years_experience', 'linkedin', 'github', 'portfolio']);
      if (REUSABLE.has(kind) && f.tag !== 'select') {
        const val = (kind === 'english_level' && 'C2')
          || (kind === 'polish_level' && 'Native')
          || valueFor(kind);
        if (val) _answerCacheSet(f.label, val, 'filler');
      }
    } else {
      const reason = f._dropdownReason ? `dropdown: ${f._dropdownReason}` : 'fill failed';
      report.fieldsSkipped.push({ label: f.label, selector: f.selector, reason, kind });
      if (f.required) report.requiredUnfilled.push({ label: f.label, selector: f.selector, kind });
    }
  }

  // Tick required consent checkboxes
  for (const f of fields) {
    if (f.type !== 'checkbox') continue;
    const isConsent = CONSENT_RE.test(f.label || '');
    if (!isConsent && !f.required) continue;
    report.consentTotal++;
    const ok = await tickCheckbox(page, f.selector);
    if (ok) report.consentTicked++;
  }

  // CAPTCHA detect
  const hasCaptcha = await page.evaluate(() => {
    return !!document.querySelector('iframe[src*="recaptcha"], iframe[src*="captcha"], .g-recaptcha, .h-captcha, [id*=captcha i]');
  });
  if (hasCaptcha) {
    const path = `${screenshotDir}/captcha-${Date.now()}.png`;
    await page.screenshot({ path, fullPage: true }).catch(() => {});
    return { status: 'captcha_bail', externalUrl: page.url(), screenshot: path, ...report };
  }

  // Pre-submit screenshot
  const stamp = Date.now();
  const prePath = `${screenshotDir}/external-prefilled-${stamp}.png`;
  await page.screenshot({ path: prePath, fullPage: true }).catch(() => {});

  if (report.requiredUnfilled.length > 0) {
    return { status: 'partial_fill', externalUrl: page.url(), screenshot: prePath, ...report };
  }
  // Pattern D: pause-for-human-review when any required field was filled with
  // low confidence (cache substring-match, or an ambiguous label match).
  // Better to surface for Kamil than auto-submit a guess.
  if ((report.lowConfidenceRequired || 0) > 0) {
    return {
      status: 'requires_human_review',
      externalUrl: page.url(),
      screenshot: prePath,
      reason: `${report.lowConfidenceRequired} required field(s) filled with low confidence — verify before submit`,
      ...report
    };
  }
  if (!autoSubmit) {
    return { status: 'filled_awaiting_review', externalUrl: page.url(), screenshot: prePath, ...report };
  }

  // Submit
  const submitted = await clickSubmit(page);
  if (!submitted) {
    return { status: 'no_submit_button', externalUrl: page.url(), screenshot: prePath, ...report };
  }

  await new Promise(r => setTimeout(r, 4500));
  const postPath = `${screenshotDir}/external-submitted-${stamp}.png`;
  await page.screenshot({ path: postPath, fullPage: true }).catch(() => {});
  const confirmed = await detectConfirmation(page);
  return {
    status: confirmed ? 'submitted' : 'submitted_no_confirmation',
    externalUrl: page.url(),
    screenshot: postPath,
    ...report
  };
}
