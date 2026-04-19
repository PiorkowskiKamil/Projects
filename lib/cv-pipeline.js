// Single entry point for generating a PDF CV via the cv-template pipeline.
//
// Replaces the older runCVTeam + cvTextToHtml + headless-Chromium path.
// All callers (apply-one, generate-cv-refined, generateForQueuedItems, profile-sync)
// go through here so there is exactly one CV-rendering flow to maintain.

import { writeFileSync, mkdirSync, existsSync, copyFileSync, unlinkSync, readFileSync, statSync } from 'fs';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { createHash } from 'crypto';
import { dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';
import { buildCvConfig } from './build-cv-config.js';

const execFileAsync = promisify(execFile);
const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const CVS_DIR = join(ROOT, 'data', 'cvs');
const CONFIGS_DIR = join(ROOT, 'data', 'cv-configs');

// CV+CL cache TTL — protects against stale artifacts if either profile or
// job description changes between runs but jobId stays identical.
const CV_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

/** Deterministic hash of the profile fields that actually affect CV output. */
function profileHash(profile) {
  const canonical = JSON.stringify({
    name: profile?.name || '',
    email: profile?.email || '',
    phone: profile?.phone || '',
    title: profile?.title || '',
    experience: profile?.experience || '',
    summary: profile?.summary || '',
    skills: (profile?.skills || []).map(s => typeof s === 'string' ? s : (s?.name || '')).sort(),
    workHistory: (profile?.workHistory || []).map(w => `${w?.title}@${w?.company}:${w?.from}-${w?.to}`),
    projects: (profile?.projects || []).map(p => p?.name || ''),
    languages: (profile?.languages || []).map(l => `${l?.language}:${l?.level}`)
  });
  return createHash('sha256').update(canonical).digest('hex').slice(0, 16);
}

/**
 * Pattern C (research #3): detect technologies / tools mentioned in the
 * generated CV config that don't appear in profile.skills. Returns an array
 * of suspected fabrications (strings). Empty array = clean.
 *
 * Heuristic: extract words that look like technologies from
 * cvConfig.skills + cvConfig.headline + cvConfig.summary, normalize, and
 * check if each appears in the profile's declared skill set. Common English
 * prose words are filtered out to avoid false positives.
 */
function detectFabrications(cvConfig, profile) {
  const declared = new Set(
    (profile?.skills || [])
      .map(s => (typeof s === 'string' ? s : s?.name || '').toLowerCase().trim())
      .filter(Boolean)
  );
  if (declared.size === 0) return [];

  // Collect candidate tech tokens from the CV config text surfaces.
  const texts = [];
  if (cvConfig?.headline?.en) texts.push(cvConfig.headline.en);
  if (cvConfig?.headline?.pl) texts.push(cvConfig.headline.pl);
  for (const lang of ['en', 'pl']) {
    const summary = cvConfig?.summary?.[lang];
    if (Array.isArray(summary)) for (const s of summary) texts.push(s);
    const skills = cvConfig?.skills?.[lang];
    if (skills && typeof skills === 'object') {
      for (const group of Object.values(skills)) {
        if (Array.isArray(group)) for (const item of group) texts.push(item);
      }
    }
  }
  const PROSE_STOPWORDS = new Set([
    'i', 'the', 'a', 'an', 'and', 'or', 'of', 'in', 'on', 'for', 'with', 'to', 'at',
    'my', 'work', 'experience', 'skills', 'projects', 'role', 'team', 'production',
    'build', 'built', 'building', 'using', 'via', 'through', 'across', 'from',
    'year', 'years', 'month', 'months', 'day', 'days', 'full', 'stack', 'stacked',
    'junior', 'senior', 'mid', 'lead', 'engineer', 'developer', 'specialist',
    'polish', 'english', 'native', 'fluent', 'c1', 'c2', 'b1', 'b2',
    'warsaw', 'poland', 'remote', 'hybrid', 'onsite',
    'i\'m', 'i\'ve', 'am', 'is', 'are', 'was', 'were', 'been', 'being', 'be',
    'this', 'that', 'these', 'those', 'have', 'has', 'had', 'do', 'does', 'did',
    'will', 'would', 'should', 'could', 'can', 'may', 'might', 'must',
    'summary', 'headline', 'title', 'description', 'name'
  ]);
  const candidates = new Set();
  for (const t of texts) {
    // Split on whitespace + common punctuation. Keep tokens that contain at
    // least one letter and either look like a proper noun (starts uppercase)
    // or contain `/` or `.js` / `.ai` / `.sh` suffixes — heuristic for techs.
    const tokens = String(t).split(/[\s,;()\[\]{}<>"'|—–-]+/);
    for (const raw of tokens) {
      const token = raw.trim();
      if (!token) continue;
      if (token.length < 2) continue;
      const lower = token.toLowerCase();
      if (PROSE_STOPWORDS.has(lower)) continue;
      if (/^\d+$/.test(token)) continue; // pure numbers
      const looksLikeTech =
        /^[A-Z][a-zA-Z0-9+.#]*$/.test(token) // CamelCase / "React" / "Node.js"
        || /\.(js|ai|sh|md|ts|py|rs|go)$/i.test(token)
        || /^[A-Z]{2,}$/.test(token)          // all-caps acronyms
        || /[/#+]/.test(token);               // C#, C++, CI/CD
      if (!looksLikeTech) continue;
      candidates.add(lower);
    }
  }

  // A candidate is "declared" if it (or a normalized variant) appears in the
  // profile's skills set. We normalize by: exact match, removing spaces,
  // removing punctuation. Allow substring matches ≥ 4 chars to handle
  // "Node.js" in CV vs. "Node" in profile.skills.
  const fabrications = [];
  for (const cand of candidates) {
    const norm = cand.replace(/\s+/g, '').replace(/[.+#]/g, '');
    let found = false;
    for (const decl of declared) {
      const dnorm = decl.replace(/\s+/g, '').replace(/[.+#]/g, '');
      if (cand === decl || norm === dnorm) { found = true; break; }
      if (cand.length >= 4 && (decl.includes(cand) || cand.includes(decl))) { found = true; break; }
      if (norm.length >= 4 && (dnorm.includes(norm) || norm.includes(dnorm))) { found = true; break; }
    }
    if (!found) fabrications.push(cand);
  }
  return fabrications;
}

/** Short hash of the job-level signals that affect CV+CL output. */
function jobHash(job) {
  const canonical = JSON.stringify({
    title: job?.title || '',
    company: job?.company || '',
    skills: (job?.skills || []).map(s => typeof s === 'string' ? s : (s?.name || '')).sort(),
    description: (job?.description || '').slice(0, 8000)
  });
  return createHash('sha256').update(canonical).digest('hex').slice(0, 16);
}

/**
 * Generate a tailored CV PDF for (profile, job, language).
 * Returns { cvPdfPath, cvConfigPath, cvConfig }.
 *
 * jobId is used to name the output files; pass a stable id (job.id or a slug)
 * so repeat renders overwrite the same file.
 */
export async function generateCv({ anthropic, profile, job, language = 'en', jobId, forceRegenerate = false }) {
  if (!anthropic) throw new Error('generateCv requires anthropic client');
  if (!jobId) throw new Error('generateCv requires jobId');

  mkdirSync(CVS_DIR, { recursive: true });
  mkdirSync(CONFIGS_DIR, { recursive: true });

  const cachePath = join(CONFIGS_DIR, `${jobId}.cache.json`);
  const configPath = join(CONFIGS_DIR, `${jobId}.json`);
  const destPath = join(CVS_DIR, `${jobId}.pdf`);

  // Cache short-circuit (team audit #10): if we already generated a CV for this
  // jobId, the profile hash + job hash match, and the PDF still exists and is
  // fresh — return without calling Haiku. Saves ~$0.07 per retry after
  // transient failures (session expiry, network blip, Cloudflare bounce).
  const pHash = profileHash(profile);
  const jHash = jobHash(job);
  if (!forceRegenerate && existsSync(cachePath) && existsSync(destPath) && existsSync(configPath)) {
    try {
      const meta = JSON.parse(readFileSync(cachePath, 'utf8'));
      const pdfAge = Date.now() - statSync(destPath).mtimeMs;
      if (meta.profileHash === pHash && meta.jobHash === jHash
          && meta.language === language && pdfAge < CV_CACHE_TTL_MS) {
        console.log(`[cv-pipeline] cache hit for ${jobId} (age=${Math.round(pdfAge / 1000)}s) — skipping Haiku regen`);
        const cvConfig = JSON.parse(readFileSync(configPath, 'utf8'));
        return { cvPdfPath: `data/cvs/${jobId}.pdf`, cvConfigPath: configPath, cvConfig, cached: true };
      }
    } catch (e) {
      console.warn(`[cv-pipeline] cache read failed for ${jobId}, regenerating:`, e.message);
    }
  }

  // 1. Haiku builds a cv-template config from profile + job
  const cvConfig = await buildCvConfig(anthropic, profile, job, language);

  // Pattern C: anti-fabrication check — scan the config for technology names
  // that Haiku inserted but the candidate doesn't actually have in
  // profile.skills. V1 is advisory (warn + log), not blocking. Upgrade to
  // "reject and retry" only if observed fabrication rate is non-trivial.
  try {
    const fabrications = detectFabrications(cvConfig, profile);
    if (fabrications.length > 0) {
      console.warn(
        `[cv-pipeline] anti-fabrication warning for ${jobId}: ` +
        `${fabrications.length} skill(s) mentioned in CV not in profile.skills: ${fabrications.join(', ')}`
      );
    }
  } catch (e) {
    // Non-fatal.
    console.warn('[cv-pipeline] anti-fabrication check failed:', e.message);
  }

  writeFileSync(configPath, JSON.stringify(cvConfig, null, 2));

  // 2. Invoke the cv-template renderer (scores bullets, injects into template, runs preflight)
  const generateScript = join(ROOT, 'cv-template', 'generate.mjs');
  await execFileAsync('node', [generateScript, '--config', configPath, '--lang', language], {
    cwd: ROOT,
    env: { ...process.env, CV_NO_OPEN: '1' },
    maxBuffer: 10 * 1024 * 1024
  });

  // 3. Move the produced PDF into data/cvs/
  const jobSlug = String(cvConfig.job).replace(/\s+/g, '_');
  const tmpPdf = `/tmp/Kamil_Piorkowski_${jobSlug}_${language.toUpperCase()}.pdf`;
  if (!existsSync(tmpPdf)) throw new Error(`Expected CV PDF not found at ${tmpPdf}`);
  copyFileSync(tmpPdf, destPath);
  try { unlinkSync(tmpPdf); } catch {}

  // Write cache metadata for future retries to short-circuit.
  try {
    writeFileSync(cachePath, JSON.stringify({
      profileHash: pHash,
      jobHash: jHash,
      language,
      generatedAt: new Date().toISOString(),
      cvPdf: `data/cvs/${jobId}.pdf`
    }, null, 2));
  } catch (e) {
    console.warn(`[cv-pipeline] cache write failed for ${jobId}:`, e.message);
  }

  return {
    cvPdfPath: `data/cvs/${jobId}.pdf`,
    cvConfigPath: configPath,
    cvConfig,
    cached: false
  };
}

/** For flows that want a master / generic CV (no specific job). */
export async function generateMasterCv({ anthropic, profile, language = 'en' }) {
  const genericJob = {
    title: 'Junior Full-stack Developer',
    company: 'Master CV',
    description: 'General-purpose CV for outbound profile sync. No specific JD.',
    skills: (profile?.skills || []).slice(0, 20).map(s => typeof s === 'string' ? s : s.name).filter(Boolean)
  };
  const jobId = `master-cv-${Date.now()}`;
  return generateCv({ anthropic, profile, job: genericJob, language, jobId });
}
