// scripts/cv-batch-test.js
// Run: node scripts/cv-batch-test.js [--count N] [--lang en|pl]
// Generates CVs for N jobs from data/mock-jobs.json, prints a score table,
// saves CVs to data/cv-batch-test/

import { readFileSync, mkdirSync, writeFileSync, existsSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import Anthropic from '@anthropic-ai/sdk';
import { runCVTeam } from '../agents/cv-team.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

// ── Args ──────────────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const countArg = args.indexOf('--count');
const rawCount = countArg !== -1 ? parseInt(args[countArg + 1], 10) : 5;
const COUNT = Number.isFinite(rawCount) && rawCount > 0 ? Math.min(rawCount, 20) : 5;
const langArg = args.indexOf('--lang');
const LANG = langArg !== -1 ? args[langArg + 1] : 'en';
const UPDATE_BASELINE = args.includes('--update-baseline');
const DELAY_MS = 1500; // inter-job delay to stay within Haiku rate limits
const MODEL = 'claude-haiku-4-5-20251001';

// ── Quality thresholds ────────────────────────────────────────────────────────
const OVERALL_THRESHOLD = 6.0;
const CATEGORY_THRESHOLDS = {
  relevanceOptimization: 5.5,
  contentQuality: 5.5,
  calibration: 6.0,
  atsCoverage: 5.5,
  ruleCompliance: 7.0,
};

// ── Baseline ──────────────────────────────────────────────────────────────────
const BASELINE_PATH = join(ROOT, 'data/cv-quality-baseline.json');
const baseline = existsSync(BASELINE_PATH)
  ? JSON.parse(readFileSync(BASELINE_PATH, 'utf-8'))
  : null;

// ── Profile fixture ───────────────────────────────────────────────────────────
const PROFILE = {
  name: 'Kamil Piorkowski',
  title: 'Software Developer',
  skills: [
    { name: 'Node.js', level: 'proficient' },
    { name: 'JavaScript', level: 'proficient' },
    { name: 'React Native', level: 'familiar' },
    { name: 'Python', level: 'familiar' },
    { name: 'Claude API', level: 'proficient' },
    { name: 'SQL', level: 'familiar' },
    { name: 'Linux', level: 'familiar' }
  ],
  experience: 'junior',
  preferredType: 'hybrid',
  summary: 'IT support specialist building AI-powered tools and full-stack apps. 2 real shipped projects.',
  workHistory: [
    {
      title: 'IT Helpdesk Specialist',
      company: '',
      from: '2022',
      to: 'Present',
      description: 'First and second line IT support, Active Directory, PowerShell scripting, troubleshooting hardware and software issues.'
    }
  ],
  education: [],
  projects: [
    {
      name: 'Open Mind Property (Booking-to-Clean)',
      techStack: 'React Native, Expo, Node.js, SQLite, MCP',
      description: 'Full-stack cleaning business management app with 46 properties, role-based auth, iCal booking sync, route optimisation, multi-language support.',
      link: ''
    },
    {
      name: 'AI Job Hunter',
      techStack: 'Node.js, Express, Cheerio, vanilla JS',
      description: 'Job aggregator scraping 7 Polish job boards with match scoring, deduplication, and AI-powered CV/cover letter generation using JSON file storage.',
      link: ''
    }
  ],
  certifications: [],
  languages: [
    { language: 'Polish', level: 'native' },
    { language: 'English', level: 'C2' }
  ]
};

// ── Setup ─────────────────────────────────────────────────────────────────────
const apiKey = process.env.ANTHROPIC_API_KEY;
if (!apiKey) {
  console.error('ERROR: ANTHROPIC_API_KEY not set');
  process.exit(1);
}
const anthropic = new Anthropic({ apiKey });

const allJobs = JSON.parse(readFileSync(join(ROOT, 'data/mock-jobs.json'), 'utf-8')).jobs;
const selected = allJobs.filter(j => !j.isDuplicate).slice(0, COUNT);

const outDir = join(ROOT, 'data/cv-batch-test');
mkdirSync(outDir, { recursive: true });

// ── Run ───────────────────────────────────────────────────────────────────────
const results = [];

console.log(`\nCV Batch Test — ${selected.length} jobs, lang=${LANG}, model=${MODEL}`);
console.log('─'.repeat(80));

for (let i = 0; i < selected.length; i++) {
  const job = selected[i];
  const label = `[${i + 1}/${selected.length}] ${job.title} @ ${job.company}`;
  process.stdout.write(`${label}\n  `);

  try {
    const result = await runCVTeam({
      anthropic,
      profile: PROFILE,
      job,
      language: LANG,
      maxIterations: 1,
      model: MODEL,
      onProgress: () => {}
    });

    const score = result.finalScore ?? 0;
    const scores = result.ratings[0]?.scores ?? {};
    const violations = result.ratings[0]?.structuredFixes?.rule_violations?.length ?? 0;
    const verdict = result.ratings[0]?.verdict ?? '';

    const line = [
      `score=${score.toFixed(1)}`,
      `rel=${scores.relevanceOptimization ?? '?'}`,
      `content=${scores.contentQuality ?? '?'}`,
      `cal=${scores.calibration ?? '?'}`,
      `ats=${scores.atsCoverage ?? '?'}`,
      `rules=${scores.ruleCompliance ?? '?'}`,
      `violations=${violations}`
    ].join('  ');

    console.log(line);
    console.log(`  "${verdict}"\n`);

    const safeName = (result.filenameSuggestion ?? `cv_${i + 1}.md`).replace(/[^\w\-\.]/g, '_');
    writeFileSync(join(outDir, safeName), result.cvText ?? '');

    results.push({ job: `${job.title} @ ${job.company}`, score, scores, violations });
  } catch (err) {
    console.log(`ERROR: ${err.message}\n`);
    results.push({ job: `${job.title} @ ${job.company}`, score: 0, scores: {}, violations: -1, error: err.message });
  }

  if (i < selected.length - 1) {
    await new Promise(r => setTimeout(r, DELAY_MS));
  }
}

// ── Summary ───────────────────────────────────────────────────────────────────
console.log('─'.repeat(80));
console.log('SUMMARY\n');

const scored = results.filter(r => !r.error);
const avgNum = scored.length
  ? scored.reduce((s, r) => s + r.score, 0) / scored.length
  : null;
const avg = avgNum !== null ? avgNum.toFixed(2) : 'N/A';
const failed = results.filter(r => r.score < OVERALL_THRESHOLD);

const baselineNote = baseline
  ? `baseline (${baseline.savedAt.slice(0, 10)}): ${baseline.overall.toFixed(2)}`
  : 'no baseline saved';

console.log(`Jobs run  : ${results.length}`);
console.log(`Errors    : ${results.length - scored.length}`);
console.log(`Avg score : ${avg}  (${baselineNote})`);
console.log(`Below ${OVERALL_THRESHOLD} : ${failed.length}`);

if (failed.length) {
  console.log(`\nFailed CVs (score < ${OVERALL_THRESHOLD}):`);
  failed.forEach(r => console.log(`  - ${r.job} → ${r.score.toFixed(1)}`));
}

const catKeys = ['relevanceOptimization', 'contentQuality', 'calibration', 'atsCoverage', 'ruleCompliance'];
const catAvgs = {};
if (scored.length) {
  console.log('\nCategory averages:');
  for (const key of catKeys) {
    const vals = scored.map(r => r.scores[key]).filter(v => typeof v === 'number');
    const catAvgNum = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
    catAvgs[key] = catAvgNum;
    const catAvg = catAvgNum !== null ? catAvgNum.toFixed(2) : 'N/A';
    const thresholdNote = `(min ${CATEGORY_THRESHOLDS[key].toFixed(1)})`;
    const regressNote =
      baseline?.categories?.[key] != null && catAvgNum !== null &&
      catAvgNum < baseline.categories[key] - 0.5
        ? ` ⚠ REGRESSION (was ${baseline.categories[key].toFixed(2)})`
        : '';
    console.log(`  ${key.padEnd(24)}: ${catAvg}  ${thresholdNote}${regressNote}`);
  }
}

const catFailures = catKeys.filter(key => {
  const val = catAvgs[key];
  return val !== null && val < CATEGORY_THRESHOLDS[key];
});

if (catFailures.length) {
  console.log('\nCategory threshold failures:');
  catFailures.forEach(key =>
    console.log(`  - ${key}: ${catAvgs[key].toFixed(2)} < min ${CATEGORY_THRESHOLDS[key].toFixed(1)}`)
  );
}

if (UPDATE_BASELINE && scored.length && avgNum !== null) {
  const baselineData = {
    savedAt: new Date().toISOString(),
    overall: avgNum,
    categories: Object.fromEntries(catKeys.map(k => [k, catAvgs[k]]))
  };
  writeFileSync(BASELINE_PATH, JSON.stringify(baselineData, null, 2));
  console.log(`\nBaseline saved → ${BASELINE_PATH}`);
}

console.log(`\nCVs saved to: data/cv-batch-test/`);
process.exit(failed.length > 0 || catFailures.length > 0 ? 1 : 0);
