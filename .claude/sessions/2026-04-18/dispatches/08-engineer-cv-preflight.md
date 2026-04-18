# Dispatch 08 — engineer → CV pre-flight quality gate

## Prompt sent
See engineer Agent call below (tracked in conversation).

## Response

### 1. File tree of changes

New file:
- `cv-template/preflight.mjs` — 500-line ESM module implementing all 4 tiers

Edited files:
- `agents/validator.js` — added `export` keyword to `FORBIDDEN_PHRASES` (line 3, 1-char change)
- `cv-template/generate.mjs` — added import + post-render hook (lines 15 and 278–296)
- `appliers/orchestrator.js` — added import + preflight gate before `applier.apply()` (line 8 and lines 442–475)

---

### 2. Lines touched

**generate.mjs — before:**
```js
import { readFileSync, writeFileSync } from 'fs';
import { execFileSync } from 'child_process';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
...
execFileSync('node', [RENDER_SCRIPT, htmlOut, pdfOut]);
console.log(`PDF written:  ${pdfOut}`);
execFileSync('open', ['-a', 'Preview', pdfOut]);
console.log('Opened in Preview.');
```

**generate.mjs — after:**
```js
import { readFileSync, writeFileSync } from 'fs';
import { execFileSync } from 'child_process';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { runPreflight } from './preflight.mjs';       // NEW
...
execFileSync('node', [RENDER_SCRIPT, htmlOut, pdfOut]);
console.log(`PDF written:  ${pdfOut}`);

const absoluteConfigPath = resolve(PROJECT_ROOT, configPath);
const absolutePdfPath = pdfOut;
const preflight = await runPreflight({ configPath: absoluteConfigPath, pdfPath: absolutePdfPath });
if (preflight.status === 'fail') {
  console.error('\n✗ PREFLIGHT FAILED — PDF was generated but failed quality checks:\n');
  for (const issue of preflight.issues.filter(i => i.level === 'hard')) {
    console.error(`  ✗ [${issue.rule}] ${issue.detail}`);
  }
  process.exit(1);
} else if (preflight.status === 'warn') {
  console.warn('\n⚠ PREFLIGHT WARNINGS:');
  for (const w of preflight.issues.filter(i => i.level === 'warn')) {
    console.warn(`  ⚠ [${w.rule}] ${w.detail}`);
  }
}
if (preflight.status !== 'fail') {
  execFileSync('open', ['-a', 'Preview', pdfOut]);
  console.log('Opened in Preview.');
} else {
  console.error('PDF not opened — fix the issues above and regenerate.');
}
```

**appliers/orchestrator.js — before (gate point):**
```js
      // Apply!
      if (testMode) item.testMode = true;
      emitSSE({ type: 'applying', ... });
      await updateQueueItemLocked(item.jobId, { state: 'applying' });
      const startTime = Date.now();
      try {
        const result = await applier.apply(item);
```

**appliers/orchestrator.js — after:**
```js
      // Preflight gate — run before any submission
      if (item.cvPdfPath) {
        const preflight = await runPreflight({ configPath: item.cvConfigPath || null, pdfPath: item.cvPdfPath, jobContext: { ... } });
        if (preflight.status === 'fail') {
          console.error(`[orchestrator] Preflight blocked send for job ${item.jobId}`, { issues: preflight.issues });
          await updateQueueItemLocked(item.jobId, { state: 'preflight_failed', ... });
          emitSSE({ type: 'preflight_failed', ... });
          results.push({ jobId: item.jobId, status: 'preflight_failed', issues: preflight.issues });
          appendToLog({ ... result: 'preflight_failed' ... });
          continue;
        }
        if (preflight.status === 'warn') { console.warn(...); }
      }
      // Apply!
      ...
```

---

### 3. Smoke-test results — 7 PDFs

| Config | PDF | Status | Notes |
|---|---|---|---|
| justjoin-most-recent (COMARCH_QA) | 67.2 KB, 1 page | PASS | All 19 checks clear |
| nofluff-most-recent (PKOFinat_SystemsAnalyst) | 67.3 KB, 1 page | PASS | All 19 checks clear |
| pracuj-most-recent (WIOSNA_PHPDev) | 66.9 KB, 1 page | PASS | All 19 checks clear |
| bulldogjob-most-recent (ERGO_DataEngineer) | 66.8 KB, 1 page | PASS | All 19 checks clear |
| rocketjobs-most-recent (TalkieAI_ConversationalSpec) | 62.8 KB, 1 page | PASS | All 19 checks clear |
| linkedin-most-recent (ADP_DataScientist) | 67.4 KB, 1 page | PASS | All 19 checks clear |
| indeed-most-recent (7N_AIEngineer) | 66.9 KB, 1 page | PASS | All 19 checks clear |

All 7 exit 0.

---

### 4. Broken-config test results

| Mutation | Rule fired | Exit code |
|---|---|---|
| Removed `roles` field | `config.required_fields — Missing fields: roles` | 1 |
| Added `nordea-it-service-desk-99` to roles | `config.bullet_ids_exist — IDs not found in pool: role:"nordea-it-service-desk-99"` | 1 |

Both fired the correct rule, exited 1. TEST-broken.json was deleted after testing.

---

### 5. Deviations from spec

**content.contact_info phone regex** — the spec's loose regex `/\+?\d[\d\s-]{7,}/` matched layout-mode PDF artifacts like `"46-\n                     "` (line-wrapped "46-property"). Tightened to cap at 20 chars and filter out matches with 3+ consecutive spaces. This is a correct fix — the original regex was under-specified and would produce false positives on any PDF with 2-digit numbers near whitespace.

**No deviation on any other check.**

---

### 6. Test suite result

25 suites, 640 tests — all pass. No regressions.
