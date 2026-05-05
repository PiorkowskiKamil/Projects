#!/usr/bin/env node
/**
 * CV Pre-Flight Quality Gate
 *
 * Usage (CLI):
 *   node cv-template/preflight.mjs --config <path> --pdf <path> [--job-id <id>] [--strict] [--json]
 *
 * Exit codes:
 *   0 = pass (no issues)
 *   1 = fail (≥1 hard issue) — or warn when --strict
 *   2 = warn (warnings only, no hard issues)
 *
 * Programmatic:
 *   import { runPreflight } from './preflight.mjs';
 *   const result = await runPreflight({ configPath, pdfPath, jobContext });
 */

import { readFileSync, statSync, existsSync } from 'fs';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { resolve, basename, dirname } from 'path';
import { fileURLToPath } from 'url';

const execFileAsync = promisify(execFile);

const __dirname = dirname(fileURLToPath(import.meta.url));
const VAULT_ROOT = resolve(__dirname, '..', '..', 'Rag Setup', 'vault', 'wiki');
const BULLET_POOL_PATH = resolve(VAULT_ROOT, 'kamil-bullet-pool.json');
const PDFINFO_BIN = '/opt/homebrew/bin/pdfinfo';
const PDFTOTEXT_BIN = '/opt/homebrew/bin/pdftotext';

// ── Forbidden phrases for CV pre-flight ───────────────────────────────────────
const FORBIDDEN_PHRASES = [
  'production-grade', 'production-quality', 'production-ready',
  'architected', 'founding engineer', 'end-to-end ownership',
  'agentic', 'cloud-deployed', 'cloud-hosted'
];

// ── Tier check helpers ────────────────────────────────────────────────────────

function makeCheck(tier, rule, level, passed, detail) {
  return { tier, rule, level, passed, ...(detail !== undefined ? { detail } : {}) };
}

// ── Tier 1 — Config integrity ─────────────────────────────────────────────────

function tier1Checks(configPath) {
  const checks = [];
  let config = null;

  if (!configPath) {
    // No config available — skip all Tier 1 checks
    return { checks, config: null };
  }

  // config.parses
  try {
    config = JSON.parse(readFileSync(configPath, 'utf8'));
    checks.push(makeCheck(1, 'config.parses', 'hard', true));
  } catch (err) {
    checks.push(makeCheck(1, 'config.parses', 'hard', false, `JSON parse error: ${err.message}`));
    return { checks, config: null };
  }

  // config.required_fields
  const REQUIRED = ['job', 'roleType', 'roles', 'projects', 'headline', 'summary', 'skills', 'jdKeywords'];
  const missing = REQUIRED.filter(f => !(f in config));
  if (missing.length === 0) {
    checks.push(makeCheck(1, 'config.required_fields', 'hard', true));
  } else {
    checks.push(makeCheck(1, 'config.required_fields', 'hard', false, `Missing fields: ${missing.join(', ')}`));
  }

  // config.bullet_ids_exist — validate against pool
  let pool = null;
  try {
    pool = JSON.parse(readFileSync(BULLET_POOL_PATH, 'utf8'));
  } catch (err) {
    checks.push(makeCheck(1, 'config.bullet_ids_exist', 'hard', false, `Cannot read bullet pool: ${err.message}`));
  }

  if (pool) {
    // Build sets of valid IDs from pool (roles use string id, projects use string id)
    const validRoleIds = new Set(pool.roles.map(r => r.id));
    const validProjectIds = new Set(pool.projects.map(p => p.id));

    const badRoles = (config.roles || []).filter(id => !validRoleIds.has(id));
    const badProjects = (config.projects || []).filter(id => !validProjectIds.has(id));
    const allBad = [...badRoles.map(id => `role:"${id}"`), ...badProjects.map(id => `project:"${id}"`)];

    if (allBad.length === 0) {
      checks.push(makeCheck(1, 'config.bullet_ids_exist', 'hard', true));
    } else {
      checks.push(makeCheck(1, 'config.bullet_ids_exist', 'hard', false, `IDs not found in pool: ${allBad.join(', ')}`));
    }
  }

  // config.summary_two_lines
  if (config.summary && typeof config.summary === 'object') {
    const langs = Object.keys(config.summary);
    const badLangs = langs.filter(lang => !Array.isArray(config.summary[lang]) || config.summary[lang].length !== 2);
    if (badLangs.length === 0) {
      checks.push(makeCheck(1, 'config.summary_two_lines', 'hard', true));
    } else {
      checks.push(makeCheck(1, 'config.summary_two_lines', 'hard', false,
        `Summary for lang(s) [${badLangs.join(', ')}] is not an array of length 2`));
    }
  } else {
    checks.push(makeCheck(1, 'config.summary_two_lines', 'hard', false, 'summary field is missing or not an object'));
  }

  // config.summary_line_length (≤40 words per line)
  if (config.summary && typeof config.summary === 'object') {
    const violations = [];
    for (const [lang, lines] of Object.entries(config.summary)) {
      if (!Array.isArray(lines)) continue;
      lines.forEach((line, idx) => {
        const wordCount = String(line).split(/\s+/).filter(Boolean).length;
        if (wordCount > 40) {
          violations.push(`${lang}[${idx}]: ${wordCount} words (max 40)`);
        }
      });
    }
    if (violations.length === 0) {
      checks.push(makeCheck(1, 'config.summary_line_length', 'hard', true));
    } else {
      checks.push(makeCheck(1, 'config.summary_line_length', 'hard', false, violations.join('; ')));
    }
  } else {
    checks.push(makeCheck(1, 'config.summary_line_length', 'hard', false, 'summary field is missing or not an object'));
  }

  // config.skills_shape — check 'en' group (default; lang unknown at this point)
  if (config.skills && typeof config.skills === 'object') {
    const skillLang = config.skills.en ? 'en' : Object.keys(config.skills)[0];
    const skillsForLang = config.skills[skillLang];
    if (!skillsForLang || typeof skillsForLang !== 'object') {
      checks.push(makeCheck(1, 'config.skills_shape', 'hard', false, `skills.${skillLang} is missing or not an object`));
    } else {
      const groups = Object.keys(skillsForLang);
      if (groups.length < 2) {
        checks.push(makeCheck(1, 'config.skills_shape', 'hard', false, `skills.${skillLang} has only ${groups.length} group(s) — need ≥2`));
      } else {
        const emptyGroups = groups.filter(g => !Array.isArray(skillsForLang[g]) || skillsForLang[g].length === 0);
        if (emptyGroups.length > 0) {
          checks.push(makeCheck(1, 'config.skills_shape', 'hard', false, `Empty skill group(s): ${emptyGroups.join(', ')}`));
        } else {
          checks.push(makeCheck(1, 'config.skills_shape', 'hard', true));
        }
      }
    }
  } else {
    checks.push(makeCheck(1, 'config.skills_shape', 'hard', false, 'skills field is missing or not an object'));
  }

  // config.jd_keywords_count (warn if < 5)
  const kwCount = Array.isArray(config.jdKeywords) ? config.jdKeywords.length : 0;
  if (kwCount >= 5) {
    checks.push(makeCheck(1, 'config.jd_keywords_count', 'warn', true));
  } else {
    checks.push(makeCheck(1, 'config.jd_keywords_count', 'warn', false, `jdKeywords has ${kwCount} entries (min 5)`));
  }

  // config.role_type_valid
  const VALID_ROLE_TYPES = new Set(['engineering', 'support']);
  if (VALID_ROLE_TYPES.has(config.roleType)) {
    checks.push(makeCheck(1, 'config.role_type_valid', 'hard', true));
  } else {
    checks.push(makeCheck(1, 'config.role_type_valid', 'hard', false, `roleType "${config.roleType}" is not one of: engineering, support`));
  }

  return { checks, config };
}

// ── Tier 2 — PDF structural ───────────────────────────────────────────────────

async function tier2Checks(pdfPath) {
  const checks = [];

  // pdf.opens — pdfinfo exits 0
  try {
    await execFileAsync(PDFINFO_BIN, [pdfPath]);
    checks.push(makeCheck(2, 'pdf.opens', 'hard', true));
  } catch (err) {
    checks.push(makeCheck(2, 'pdf.opens', 'hard', false, `pdfinfo failed: ${err.message}`));
    // Can't do remaining checks
    checks.push(makeCheck(2, 'pdf.file_size', 'hard', false, 'skipped — PDF did not open'));
    checks.push(makeCheck(2, 'pdf.page_count', 'hard', false, 'skipped — PDF did not open'));
    checks.push(makeCheck(2, 'pdf.page_one_filled', 'hard', false, 'skipped — PDF did not open'));
    return { checks, pageCount: 0 };
  }

  // pdf.file_size ≥ 30 KB
  try {
    const stat = statSync(pdfPath);
    const sizeKb = stat.size / 1024;
    if (sizeKb >= 30) {
      checks.push(makeCheck(2, 'pdf.file_size', 'hard', true, `${sizeKb.toFixed(1)} KB`));
    } else {
      checks.push(makeCheck(2, 'pdf.file_size', 'hard', false, `${sizeKb.toFixed(1)} KB (min 30 KB)`));
    }
  } catch (err) {
    checks.push(makeCheck(2, 'pdf.file_size', 'hard', false, `stat failed: ${err.message}`));
  }

  // pdf.page_count ≤ 2 — parse from pdfinfo output
  let pageCount = 0;
  try {
    const { stdout } = await execFileAsync(PDFINFO_BIN, [pdfPath]);
    const match = stdout.match(/^Pages:\s*(\d+)/m);
    pageCount = match ? parseInt(match[1], 10) : 0;
    if (pageCount > 0 && pageCount <= 2) {
      checks.push(makeCheck(2, 'pdf.page_count', 'hard', true, `${pageCount} page(s)`));
    } else if (pageCount === 0) {
      checks.push(makeCheck(2, 'pdf.page_count', 'hard', false, 'Could not determine page count from pdfinfo'));
    } else {
      checks.push(makeCheck(2, 'pdf.page_count', 'hard', false, `${pageCount} pages (max 2)`));
    }
  } catch (err) {
    checks.push(makeCheck(2, 'pdf.page_count', 'hard', false, `pdfinfo parse failed: ${err.message}`));
  }

  // pdf.page_one_filled — page 1 text ≥ 800 chars
  // Check if pdftotext is available
  if (!existsSync(PDFTOTEXT_BIN)) {
    checks.push(makeCheck(2, 'pdf.page_one_filled', 'hard', false, `pdftotext not found at ${PDFTOTEXT_BIN}`));
    return { checks, pageCount };
  }

  try {
    const p1Args = pageCount > 1
      ? ['-f', '1', '-l', '1', '-layout', pdfPath, '-']
      : ['-layout', pdfPath, '-'];
    const { stdout: p1Text } = await execFileAsync(PDFTOTEXT_BIN, p1Args);
    if (p1Text.length >= 800) {
      checks.push(makeCheck(2, 'pdf.page_one_filled', 'hard', true, `${p1Text.length} chars on page 1`));
    } else {
      checks.push(makeCheck(2, 'pdf.page_one_filled', 'hard', false,
        `Page 1 has only ${p1Text.length} chars (min 800) — possible empty-page-1 layout bug`));
    }
  } catch (err) {
    checks.push(makeCheck(2, 'pdf.page_one_filled', 'hard', false, `pdftotext failed: ${err.message}`));
  }

  return { checks, pageCount };
}

// ── Tier 3 — Content rules ────────────────────────────────────────────────────

async function tier3Checks(pdfPath) {
  const checks = [];
  let fullText = '';

  if (!existsSync(PDFTOTEXT_BIN)) {
    const errMsg = `pdftotext not found at ${PDFTOTEXT_BIN}`;
    for (const rule of ['content.forbidden_phrases', 'content.relevance_assertions', 'content.placeholders', 'content.language_consistency', 'content.contact_info']) {
      checks.push(makeCheck(3, rule, rule === 'content.language_consistency' ? 'warn' : 'hard', false, errMsg));
    }
    return { checks, fullText };
  }

  try {
    const { stdout } = await execFileAsync(PDFTOTEXT_BIN, ['-layout', pdfPath, '-']);
    fullText = stdout;
  } catch (err) {
    const errMsg = `pdftotext failed: ${err.message}`;
    for (const rule of ['content.forbidden_phrases', 'content.relevance_assertions', 'content.placeholders', 'content.language_consistency', 'content.contact_info']) {
      checks.push(makeCheck(3, rule, rule === 'content.language_consistency' ? 'warn' : 'hard', false, errMsg));
    }
    return { checks, fullText };
  }

  const lines = fullText.split('\n');

  // content.forbidden_phrases
  const forbiddenHits = [];
  const lowerFull = fullText.toLowerCase();
  lines.forEach((line, idx) => {
    const lowerLine = line.toLowerCase();
    for (const phrase of FORBIDDEN_PHRASES) {
      if (lowerLine.includes(phrase)) {
        forbiddenHits.push(`line ${idx + 1}: "${phrase}"`);
      }
    }
  });
  if (forbiddenHits.length === 0) {
    checks.push(makeCheck(3, 'content.forbidden_phrases', 'hard', true));
  } else {
    checks.push(makeCheck(3, 'content.forbidden_phrases', 'hard', false, forbiddenHits.join('; ')));
  }

  // content.relevance_assertions
  const RELEVANCE_PATTERNS = [
    /directly relevant/i,
    /particularly suited to/i,
    /uniquely positioned/i,
    /perfect (fit|match)/i,
    /hands-on experience directly applicable/i,
  ];
  const relevanceHits = [];
  lines.forEach((line, idx) => {
    for (const re of RELEVANCE_PATTERNS) {
      if (re.test(line)) {
        relevanceHits.push(`line ${idx + 1}: "${line.trim().slice(0, 80)}"`);
      }
    }
  });
  if (relevanceHits.length === 0) {
    checks.push(makeCheck(3, 'content.relevance_assertions', 'hard', true));
  } else {
    checks.push(makeCheck(3, 'content.relevance_assertions', 'hard', false, relevanceHits.join('; ')));
  }

  // content.placeholders
  const PLACEHOLDER_PATTERNS = [
    /\[(Degree|Education details|University|TODO|Placeholder|Your Name|Company Name)\]/i,
    /\{\{[^}]+\}\}/,
    /\$\{[^}]+\}/,
  ];
  const placeholderHits = [];
  lines.forEach((line, idx) => {
    for (const re of PLACEHOLDER_PATTERNS) {
      if (re.test(line)) {
        placeholderHits.push(`line ${idx + 1}: "${line.trim().slice(0, 80)}"`);
      }
    }
  });
  if (placeholderHits.length === 0) {
    checks.push(makeCheck(3, 'content.placeholders', 'hard', true));
  } else {
    checks.push(makeCheck(3, 'content.placeholders', 'hard', false, placeholderHits.join('; ')));
  }

  // content.language_consistency (EN rendering: PL diacritics outside SKILLS section)
  // Find the SKILLS section boundary in the pdftotext output
  const skillsHeadingIdx = lines.findIndex(l => /^\s*(SKILLS|UMIEJ[ĘE]TNO[SŚ][CĆ]I)\s*$/i.test(l.trim()));
  let nextHeadingAfterSkills = lines.length;
  if (skillsHeadingIdx !== -1) {
    for (let i = skillsHeadingIdx + 1; i < lines.length; i++) {
      // A heading is an ALL-CAPS line with 2+ chars
      if (/^[A-Z\u00C0-\u017E]{2,}[\sA-Z\u00C0-\u017E]*$/.test(lines[i].trim()) && lines[i].trim().length > 1) {
        nextHeadingAfterSkills = i;
        break;
      }
    }
  }

  // Build main content text: everything EXCEPT lines between SKILLS heading and next heading
  const mainLines = lines.filter((_, idx) => {
    if (skillsHeadingIdx === -1) return true;
    return idx < skillsHeadingIdx || idx >= nextHeadingAfterSkills;
  });
  const mainContent = mainLines.join('\n');
  const plDiacritics = (mainContent.match(/[ąęśćłżźńóĄĘŚĆŁŻŹŃÓ]/g) || []).length;
  if (plDiacritics <= 3) {
    checks.push(makeCheck(3, 'content.language_consistency', 'warn', true));
  } else {
    checks.push(makeCheck(3, 'content.language_consistency', 'warn', false,
      `${plDiacritics} PL-diacritic chars in main content (threshold: 3) — possible language mixing`));
  }

  // content.contact_info
  const emailMatches = fullText.match(/[\w.+-]+@[\w-]+\.[\w.-]+/g) || [];
  // Phone regex: must start with + or a digit, no more than 2 consecutive spaces/dashes,
  // and have at least 7 digits total (filters layout-mode artifacts like "46-   A")
  const rawPhoneMatches = fullText.match(/\+?\d[\d\s-]{7,20}/g) || [];
  const phoneMatches = rawPhoneMatches.filter(m => {
    // Must have at least 7 digit characters
    const digits = m.replace(/\D/g, '');
    // Must not have runs of 3+ spaces (layout artifact)
    return digits.length >= 7 && !/\s{3,}/.test(m);
  });
  const redactedMatches = /XXXXXX|REDACTED/i.test(fullText);

  const contactIssues = [];
  if (emailMatches.length === 0) {
    contactIssues.push('no email address found');
  } else if (emailMatches.length > 1) {
    contactIssues.push(`${emailMatches.length} email addresses found (expected 1): ${emailMatches.join(', ')}`);
  }
  if (phoneMatches.length > 1) {
    contactIssues.push(`${phoneMatches.length} phone numbers found (expected ≤1)`);
  }
  if (redactedMatches) {
    contactIssues.push('redacted placeholder (XXXXXX or REDACTED) found in CV');
  }

  if (contactIssues.length === 0) {
    checks.push(makeCheck(3, 'content.contact_info', 'hard', true));
  } else {
    checks.push(makeCheck(3, 'content.contact_info', 'hard', false, contactIssues.join('; ')));
  }

  return { checks, fullText };
}

// ── Tier 4 — Job fit ──────────────────────────────────────────────────────────

function tier4Checks(config, fullText, jobContext) {
  const checks = [];

  if (!jobContext) return checks;

  // fit.keyword_overlap
  const keywords = config.jdKeywords || [];
  if (keywords.length > 0) {
    const lowerText = fullText.toLowerCase();
    const matched = keywords.filter(kw => lowerText.includes(kw.toLowerCase()));
    const ratio = matched.length / keywords.length;
    if (ratio >= 0.4) {
      checks.push(makeCheck(4, 'fit.keyword_overlap', 'warn', true,
        `${matched.length}/${keywords.length} keywords matched (${Math.round(ratio * 100)}%)`));
    } else {
      const missing = keywords.filter(kw => !lowerText.includes(kw.toLowerCase()));
      checks.push(makeCheck(4, 'fit.keyword_overlap', 'warn', false,
        `Only ${matched.length}/${keywords.length} keywords matched (${Math.round(ratio * 100)}% < 40%). Missing: ${missing.join(', ')}`));
    }
  }

  // fit.no_company_verbatim
  if (jobContext.company) {
    const companyInCv = fullText.toLowerCase().includes(jobContext.company.toLowerCase());
    if (!companyInCv) {
      checks.push(makeCheck(4, 'fit.no_company_verbatim', 'warn', true));
    } else {
      checks.push(makeCheck(4, 'fit.no_company_verbatim', 'warn', false,
        `Company name "${jobContext.company}" appears verbatim in CV — check for copy-paste leak`));
    }
  }

  return checks;
}

// ── Main runPreflight ─────────────────────────────────────────────────────────

export async function runPreflight({ configPath, pdfPath, jobContext } = {}) {
  const allChecks = [];

  // Tier 1
  const { checks: t1, config } = tier1Checks(configPath);
  allChecks.push(...t1);

  // Tier 2
  const { checks: t2, pageCount } = await tier2Checks(pdfPath);
  allChecks.push(...t2);

  // Tier 3
  const { checks: t3, fullText } = await tier3Checks(pdfPath);
  allChecks.push(...t3);

  // Tier 4
  if (jobContext && config) {
    const t4 = tier4Checks(config, fullText, jobContext);
    allChecks.push(...t4);
  }

  // Collect failed checks
  const issues = allChecks.filter(c => !c.passed);
  const hardFails = issues.filter(i => i.level === 'hard');
  const warnFails = issues.filter(i => i.level === 'warn');

  let status;
  if (hardFails.length > 0) {
    status = 'fail';
  } else if (warnFails.length > 0) {
    status = 'warn';
  } else {
    status = 'pass';
  }

  return { status, checks: allChecks, issues };
}

// ── CLI entry point ───────────────────────────────────────────────────────────

async function main() {
  const args = process.argv.slice(2);

  const configPath = args[args.indexOf('--config') + 1];
  const pdfPath = args[args.indexOf('--pdf') + 1];
  const jobIdIdx = args.indexOf('--job-id');
  const jobId = jobIdIdx !== -1 ? args[jobIdIdx + 1] : null;
  const strict = args.includes('--strict');
  const jsonMode = args.includes('--json');

  if (!configPath || !pdfPath) {
    console.error('Usage: node cv-template/preflight.mjs --config <path> --pdf <path> [--job-id <id>] [--strict] [--json]');
    process.exit(1);
  }

  const absConfig = resolve(process.cwd(), configPath);
  const absPdf = resolve(process.cwd(), pdfPath);

  const jobContext = jobId ? { id: jobId } : null;
  const result = await runPreflight({ configPath: absConfig, pdfPath: absPdf, jobContext });

  if (jsonMode) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    printReport(result, absConfig, absPdf);
  }

  const hardCount = result.issues.filter(i => i.level === 'hard').length;
  const warnCount = result.issues.filter(i => i.level === 'warn').length;

  if (hardCount > 0) {
    process.exit(1);
  } else if (warnCount > 0 && strict) {
    process.exit(1);
  } else if (warnCount > 0) {
    process.exit(2);
  } else {
    process.exit(0);
  }
}

function printReport(result, configPath, pdfPath) {
  const configName = basename(configPath);

  // Get PDF info for header
  let sizeKb = '?';
  let pageCount = '?';
  try {
    const stat = statSync(pdfPath);
    sizeKb = (stat.size / 1024).toFixed(1);
  } catch {}

  const pageCntCheck = result.checks.find(c => c.rule === 'pdf.page_count');
  if (pageCntCheck?.detail) {
    const m = pageCntCheck.detail.match(/(\d+)/);
    if (m) pageCount = m[1];
  }

  console.log(`\nCV Pre-Flight — ${configName}`);
  console.log(`  PDF: ${basename(pdfPath)}   (${sizeKb} KB, ${pageCount} pages)`);
  console.log('');

  const tierNames = {
    1: 'Config integrity',
    2: 'PDF structural',
    3: 'Content rules',
    4: 'Job fit',
  };

  const hasT4 = result.checks.some(c => c.tier === 4);

  for (const tier of [1, 2, 3, 4]) {
    const tierChecks = result.checks.filter(c => c.tier === tier);
    if (tier === 4 && tierChecks.length === 0) {
      console.log(`  Tier 4 — Job fit (skipped: no jobContext)`);
      continue;
    }
    if (tierChecks.length === 0) continue;
    console.log(`  Tier ${tier} — ${tierNames[tier]}`);
    for (const check of tierChecks) {
      const marker = check.passed ? '✓' : (check.level === 'hard' ? '✗' : '⚠');
      const detail = (!check.passed && check.detail) ? `  —  ${check.detail}` : '';
      console.log(`    ${marker} ${check.rule}${detail}`);
    }
    console.log('');
  }

  const hardCount = result.issues.filter(i => i.level === 'hard').length;
  const warnCount = result.issues.filter(i => i.level === 'warn').length;

  let summaryLine;
  if (result.status === 'fail') {
    summaryLine = `FAIL — ${hardCount} hard issue${hardCount !== 1 ? 's' : ''}${warnCount > 0 ? `, ${warnCount} warning${warnCount !== 1 ? 's' : ''}` : ''}`;
  } else if (result.status === 'warn') {
    summaryLine = `WARN — ${warnCount} warning${warnCount !== 1 ? 's' : ''}`;
  } else {
    summaryLine = 'PASS — all checks clear';
  }

  console.log(`  Summary: ${summaryLine}`);
}

// Only run main() when executed directly
if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  main();
}
