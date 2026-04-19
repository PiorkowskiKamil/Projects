// Single entry point for generating a PDF CV via the cv-template pipeline.
//
// Replaces the older runCVTeam + cvTextToHtml + headless-Chromium path.
// All callers (apply-one, generate-cv-refined, generateForQueuedItems, profile-sync)
// go through here so there is exactly one CV-rendering flow to maintain.

import { writeFileSync, mkdirSync, existsSync, copyFileSync, unlinkSync } from 'fs';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';
import { buildCvConfig } from './build-cv-config.js';

const execFileAsync = promisify(execFile);
const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const CVS_DIR = join(ROOT, 'data', 'cvs');
const CONFIGS_DIR = join(ROOT, 'data', 'cv-configs');

/**
 * Generate a tailored CV PDF for (profile, job, language).
 * Returns { cvPdfPath, cvConfigPath, cvConfig }.
 *
 * jobId is used to name the output files; pass a stable id (job.id or a slug)
 * so repeat renders overwrite the same file.
 */
export async function generateCv({ anthropic, profile, job, language = 'en', jobId }) {
  if (!anthropic) throw new Error('generateCv requires anthropic client');
  if (!jobId) throw new Error('generateCv requires jobId');

  mkdirSync(CVS_DIR, { recursive: true });
  mkdirSync(CONFIGS_DIR, { recursive: true });

  // 1. Haiku builds a cv-template config from profile + job
  const cvConfig = await buildCvConfig(anthropic, profile, job, language);
  const configPath = join(CONFIGS_DIR, `${jobId}.json`);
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
  const destPath = join(CVS_DIR, `${jobId}.pdf`);
  copyFileSync(tmpPdf, destPath);
  try { unlinkSync(tmpPdf); } catch {}

  return {
    cvPdfPath: `data/cvs/${jobId}.pdf`,
    cvConfigPath: configPath,
    cvConfig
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
