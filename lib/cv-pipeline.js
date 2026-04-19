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
