#!/usr/bin/env node
// Test the new CV pipeline end-to-end: buildCvConfig → cv-template/generate.mjs → PDF.
// Does NOT apply or submit — just generates the artifact and opens it.
//
// Usage: node scripts/test-cv-generation.mjs <path-to-job.json>

import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync, unlinkSync } from 'fs';
import { execFile, execFileSync } from 'child_process';
import { promisify } from 'util';
import { fileURLToPath } from 'url';
import { dirname, join, resolve } from 'path';
import Anthropic from '@anthropic-ai/sdk';
import { buildCvConfig } from '../lib/build-cv-config.js';

const execFileAsync = promisify(execFile);
const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

const jobPath = process.argv[2] || '/tmp/test-job.json';
if (!existsSync(jobPath)) {
  console.error(`Job file not found at ${jobPath}`);
  process.exit(1);
}

const job = JSON.parse(readFileSync(jobPath, 'utf8'));
const profile = JSON.parse(readFileSync(join(ROOT, 'data', 'profile.json'), 'utf8'));
const language = 'en';

if (!process.env.ANTHROPIC_API_KEY) {
  console.error('ANTHROPIC_API_KEY env var not set. Export it before running this script.');
  process.exit(1);
}

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

console.log('\n━━━ Step 1: buildCvConfig (Haiku) ━━━');
console.log(`  Job:     ${job.title} @ ${job.company}`);
console.log(`  JobId:   ${job.id}`);
console.log(`  Profile: ${profile.name} (${profile.experience})`);
const t0 = Date.now();
const config = await buildCvConfig(anthropic, profile, job, language);
console.log(`  ✓ config built in ${Date.now() - t0}ms`);
console.log(`  roleType:   ${config.roleType}`);
console.log(`  roles:      ${config.roles.join(', ')}`);
console.log(`  projects:   ${config.projects.join(', ')}`);
console.log(`  jdKeywords: ${config.jdKeywords.slice(0, 10).join(', ')}${config.jdKeywords.length > 10 ? '…' : ''}`);
console.log(`  headline:   ${config.headline.en}`);
console.log(`  summary[0]: ${(config.summary.en[0] || '').slice(0, 120)}…`);

const configsDir = join(ROOT, 'data', 'cv-configs');
mkdirSync(configsDir, { recursive: true });
const configPath = join(configsDir, `${job.id}.json`);
writeFileSync(configPath, JSON.stringify(config, null, 2));
console.log(`  config written: ${configPath}`);

console.log('\n━━━ Step 2: cv-template/generate.mjs ━━━');
const t1 = Date.now();
try {
  const { stdout } = await execFileAsync('node', [
    join(ROOT, 'cv-template', 'generate.mjs'),
    '--config', configPath,
    '--lang', language
  ], { cwd: ROOT, env: { ...process.env, CV_NO_OPEN: '1' }, maxBuffer: 10 * 1024 * 1024 });
  console.log(stdout.split('\n').slice(-8).join('\n'));
  console.log(`  ✓ generated in ${Date.now() - t1}ms`);
} catch (e) {
  console.error('  ✗ FAILED:', e.stderr?.toString() || e.message);
  process.exit(1);
}

const jobSlug = String(config.job).replace(/\s+/g, '_');
const tmpPdf = `/tmp/Kamil_Piorkowski_${jobSlug}_${language.toUpperCase()}.pdf`;
const cvsDir = join(ROOT, 'data', 'cvs');
mkdirSync(cvsDir, { recursive: true });
const destPdf = join(cvsDir, `${job.id}.pdf`);
copyFileSync(tmpPdf, destPdf);
console.log(`  PDF: ${destPdf}`);

console.log('\n━━━ Opening in Preview ━━━');
execFileSync('open', [destPdf]);
