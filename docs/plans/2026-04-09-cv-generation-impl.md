# CV Generation v4 Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Push CV batch average above 6.40/10 by extending the validator, hardening the generator prompt, and building a batch test script.

**Architecture:** Three independent changes — (1) extend `agents/validator.js` with new forbidden phrases and a `collaborated with` pattern rule, (2) add a `<persistent_violations>` block to `CV_Generation.md` with concrete BAD→GOOD pairs, (3) build `scripts/cv-batch-test.js` that runs `runCVTeam` across N jobs and prints a score table. Test Engineer owns new validator tests. Backend Engineer reviews the batch script for safety.

**Tech Stack:** Node.js ESM, Jest with `--experimental-vm-modules`, Anthropic SDK (`runCVTeam`), plain JSON file I/O.

---

## Task 1: Extend validator.js — new forbidden phrases
**Owner: Main session**

**Files:**
- Modify: `agents/validator.js:3-6` (FORBIDDEN_PHRASES array)

**Step 1: Read current FORBIDDEN_PHRASES**

Open `agents/validator.js`. Current list:
```js
const FORBIDDEN_PHRASES = [
  'production-grade', 'production-quality', 'architected',
  'founding engineer', 'end-to-end ownership', 'agentic'
];
```

**Step 2: Add missing phrases**

Replace that array with:
```js
const FORBIDDEN_PHRASES = [
  'production-grade', 'production-quality', 'production-ready',
  'architected', 'founding engineer', 'end-to-end ownership',
  'agentic', 'cloud-deployed', 'cloud-hosted'
];
```

**Step 3: Commit**
```bash
git add agents/validator.js
git commit -m "fix: add production-ready, cloud-deployed, cloud-hosted to validator forbidden phrases"
```

---

## Task 2: Extend validator.js — collaborated with rule
**Owner: Main session**

**Files:**
- Modify: `agents/validator.js` (add new rule block after markdown leak check)

**Step 1: Add the rule after the markdown leak check (around line 93)**

Insert this block:
```js
// Solo-developer collaboration inflation
if (/collaborated with\b/i.test(trimmed)) {
  violations.push({
    rule: 'collaboration_inflation',
    location: `Line ${i + 1}: "${trimmed.slice(0, 60)}"`,
    detail: 'Claims team collaboration — verify candidate was not a solo developer',
    fix: 'Replace with solo-accurate phrasing: "Built [feature] as sole developer" or remove claim.'
  });
}
```

**Step 2: Commit**
```bash
git add agents/validator.js
git commit -m "fix: add collaboration_inflation rule to validator for solo-dev checks"
```

---

## Task 3: Write failing tests for new validator rules
**Owner: Test Engineer**

**Files:**
- Modify: `tests/cv-team-validator.test.js`

**Step 1: Open the test file and read existing tests for context**

File is at `tests/cv-team-validator.test.js`. It imports `validateCV` from `../agents/validator.js`.

**Step 2: Add tests at the end of the file**

```js
test('detects production-ready as forbidden phrase', () => {
  const cv = CLEAN_CV.replace('Built a feature pipeline', 'Built a production-ready feature pipeline');
  const r = validateCV(cv);
  expect(r.violations.some(v => v.rule === 'forbidden_phrase' && v.detail.includes('production-ready'))).toBe(true);
});

test('detects cloud-deployed as forbidden phrase', () => {
  const cv = CLEAN_CV.replace('Built a feature pipeline', 'Built and cloud-deployed a feature pipeline');
  const r = validateCV(cv);
  expect(r.violations.some(v => v.rule === 'forbidden_phrase')).toBe(true);
});

test('detects collaboration_inflation for collaborated with', () => {
  const cv = CLEAN_CV.replace('- Built a feature pipeline reducing latency by 40%.',
    '- Collaborated with backend teams to reduce latency by 40%.');
  const r = validateCV(cv);
  expect(r.violations.some(v => v.rule === 'collaboration_inflation')).toBe(true);
});

test('does not flag legitimate team phrasing', () => {
  const cv = CLEAN_CV.replace('- Built a feature pipeline reducing latency by 40%.',
    '- Built a feature pipeline reducing latency by 40% as sole developer.');
  const r = validateCV(cv);
  expect(r.violations.some(v => v.rule === 'collaboration_inflation')).toBe(false);
});
```

**Step 3: Run tests to verify they fail first**
```bash
npm test -- --testPathPattern="cv-team-validator" 2>&1
```
Expected: 4 new tests fail (rules not yet implemented in order — Tasks 1 and 2 must be done first, or run after).

**Step 4: Run tests again after Tasks 1 and 2 are complete**
```bash
npm test -- --testPathPattern="cv-team-validator" 2>&1
```
Expected: ALL tests pass including the 4 new ones.

**Step 5: Commit**
```bash
git add tests/cv-team-validator.test.js
git commit -m "test: add validator tests for production-ready, cloud-deployed, collaboration_inflation"
```

---

## Task 4: Add persistent_violations block to CV_Generation.md
**Owner: Main session**

**Files:**
- Modify: `CV_Generation.md` (insert before `<final_checks>` block)

**Step 1: Find insertion point**

The `<final_checks>` block starts at line 328. Insert the new block immediately before it.

**Step 2: Insert the block**

```xml
<persistent_violations>
These violations have appeared in multiple generated batches. Do NOT produce them. Examples:

1. production-grade / production-ready in summary:
BAD: "Built a production-ready job aggregator scraping 7 job boards."
GOOD: "Built a job aggregator scraping 7 Polish job boards with deduplication and AI-tailored CV generation."
Never use production-grade, production-ready, or production-quality. Describe what the system does instead.

2. CI/CD in Core Skills without any CI/CD project bullet:
BAD: listing "CI/CD" or "GitHub Actions" in skills when no project bullet mentions pipelines, deployment automation, or CI configuration.
GOOD: Either omit CI/CD from skills entirely, or mark as EXCLUDED with reason "No CI/CD pipeline evidence in project or work bullets."
If a skill has no backing project or work bullet, it does not belong in the skills section.

3. Team collaboration claims on solo projects:
BAD: "Collaborated with backend teams to integrate the API."
GOOD: "Built and integrated the API as sole developer."
If the candidate built the project alone, never use "collaborated with [team]". Use solo-accurate verbs: Built, Shipped, Implemented, Integrated.

4. SQL storage for AI Job Hunter:
AI Job Hunter uses JSON file storage (data/jobs.json), NOT a SQL database. Never list SQL as a technology for this project. If SQL appears in skills, it must be backed by the Open Mind Property project (SQLite) only.
</persistent_violations>

```

**Step 3: Commit**
```bash
git add CV_Generation.md
git commit -m "fix: add persistent_violations block to CV generation prompt"
```

---

## Task 5: Build batch test script
**Owner: Main session**

**Files:**
- Create: `scripts/cv-batch-test.js`

**Step 1: Create the scripts directory**
```bash
mkdir -p scripts
```

**Step 2: Write the script**

```js
// scripts/cv-batch-test.js
// Run: node scripts/cv-batch-test.js [--count N] [--lang en|pl]
// Generates CVs for N jobs from data/mock-jobs.json, prints a score table,
// saves CVs to data/cv-batch-test/

import { readFileSync, mkdirSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import Anthropic from '@anthropic-ai/sdk';
import { runCVTeam } from '../agents/cv-team.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

// ── Args ─────────────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const countArg = args.indexOf('--count');
const COUNT = countArg !== -1 ? parseInt(args[countArg + 1], 10) : 5;
const langArg = args.indexOf('--lang');
const LANG = langArg !== -1 ? args[langArg + 1] : 'en';
const MODEL = 'claude-haiku-4-5-20251001'; // Use Haiku for batch — cheaper

// ── Profile fixture (mirrors DEFAULT_PROFILE in app.js) ──────────────────────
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

const jobs = JSON.parse(readFileSync(join(ROOT, 'data/mock-jobs.json'), 'utf-8')).jobs;
const selected = jobs.filter(j => !j.isDuplicate).slice(0, COUNT);

const outDir = join(ROOT, 'data/cv-batch-test');
mkdirSync(outDir, { recursive: true });

// ── Run ───────────────────────────────────────────────────────────────────────
const results = [];

console.log(`\nCV Batch Test — ${COUNT} jobs, lang=${LANG}, model=${MODEL}`);
console.log('─'.repeat(80));

for (let i = 0; i < selected.length; i++) {
  const job = selected[i];
  const label = `[${i + 1}/${selected.length}] ${job.title} @ ${job.company}`;
  process.stdout.write(`${label} ... `);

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

    const score = result.finalScore;
    const scores = result.ratings[0]?.scores ?? {};
    const violations = result.ratings[0]?.structuredFixes?.rule_violations?.length ?? 0;

    console.log(`score=${score.toFixed(1)} rel=${scores.relevanceOptimization ?? '?'} content=${scores.contentQuality ?? '?'} cal=${scores.calibration ?? '?'} ats=${scores.atsCoverage ?? '?'} rules=${scores.ruleCompliance ?? '?'} violations=${violations}`);

    // Save CV
    const filename = result.filenameSuggestion?.replace(/[^a-zA-Z0-9_\-\.]/g, '_') ?? `cv_${i + 1}.md`;
    writeFileSync(join(outDir, filename), result.cvText ?? '');

    results.push({ job: `${job.title} @ ${job.company}`, score, scores, violations });
  } catch (err) {
    console.log(`ERROR: ${err.message}`);
    results.push({ job: `${job.title} @ ${job.company}`, score: 0, scores: {}, violations: -1, error: err.message });
  }
}

// ── Summary ───────────────────────────────────────────────────────────────────
console.log('\n' + '─'.repeat(80));
console.log('SUMMARY');
console.log('─'.repeat(80));

const scored = results.filter(r => !r.error);
const avg = scored.length ? (scored.reduce((s, r) => s + r.score, 0) / scored.length).toFixed(2) : 'N/A';
const failed = results.filter(r => r.score < 6.0);

console.log(`Jobs run:    ${results.length}`);
console.log(`Avg score:   ${avg}`);
console.log(`Below 6.0:   ${failed.length}`);

if (failed.length) {
  console.log('\nFailed CVs (score < 6.0):');
  failed.forEach(r => console.log(`  - ${r.job} → ${r.score.toFixed(1)}`));
}

console.log(`\nCVs saved to: data/cv-batch-test/`);

process.exit(failed.length > 0 ? 1 : 0);
```

**Step 3: Commit**
```bash
git add scripts/cv-batch-test.js
git commit -m "feat: add cv-batch-test.js script for automated batch scoring"
```

---

## Task 6: Backend Engineer reviews batch script
**Owner: Backend Engineer**

Review `scripts/cv-batch-test.js` for:
1. Rate limiting — sequential calls are fine, but verify no burst on error retry
2. Cost guardrails — confirm Haiku model is used, not Sonnet
3. Error handling — does one failing job abort the rest? (It should not)
4. File write safety — does it handle `filenameSuggestion` being null?

Report any issues. If none, approve and close.

---

## Task 7: Full test suite pass
**Owner: Main session**

After Tasks 1–5 are complete:

```bash
npm test 2>&1
```

Expected: All 22 tests pass (18 original + 4 new validator tests).

If any fail, fix before proceeding.

**Step 2: Commit if any fixes needed**
```bash
git add -A
git commit -m "fix: resolve test failures after validator extension"
```

---

## Task 8: Run batch test
**Owner: Main session**

```bash
node scripts/cv-batch-test.js --count 5 2>&1
```

Expected:
- 5 CVs generated and scored
- Score table printed
- No errors
- Exit code 0 (all scores ≥ 6.0) or exit code 1 with failing CVs listed

Save the output table for CV Rater to compare against v3 baseline (avg 6.40).

---

## Task 9: CV Rater evaluates batch output
**Owner: CV Rater agent**

Read the CVs saved to `data/cv-batch-test/`. For each CV:
1. Check for the specific violations targeted in this plan: `production-ready`, `cloud-deployed`, `collaborated with [team]`, SQL in AI Job Hunter bullets
2. Compare overall scores to v3 batch averages (v3 avg: 6.40)
3. Report: did the prompt changes reduce occurrence of persistent violations? Did average score improve?

---

## Completion Criteria
- [ ] `npm test` passes with 22+ tests
- [ ] `node scripts/cv-batch-test.js --count 5` runs without error
- [ ] No CV in the batch scores below 6.0
- [ ] CV Rater confirms: zero `production-ready` / `cloud-deployed` violations in batch output
- [ ] CV Rater confirms: zero `collaborated with` violations in batch output
