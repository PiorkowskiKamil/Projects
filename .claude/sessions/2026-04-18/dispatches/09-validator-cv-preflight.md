# Dispatch 09 — validator → sign off on task 08 (CV preflight gate)

## Prompt sent
See validator Agent call below (tracked in conversation).

## Response

### Step 1 — Diff review

**agents/validator.js**
- Exactly 1 char added: `const` → `export const` on `FORBIDDEN_PHRASES`. Nothing else changed. Clean.

**cv-template/generate.mjs**
- Added 1 import line (`runPreflight`).
- Replaced the former unconditional `open` + `console.log` block (2 lines) with 25 lines of preflight hook + conditional `open`.
- No existing logic removed or reordered. The render step (`execFileSync('node', ...)`) and PDF write path are untouched. Additive-only.
- One nit: on a `pass` result there is no console output confirming preflight ran. The fail/warn paths both print. A user running generate.mjs has no visible confirmation the gate fired on success.

**appliers/orchestrator.js**
- Added 1 import line (`runPreflight`).
- Inserted a 32-line preflight block between the `!item.jobUrl` guard and the `// Apply!` comment. Placement is correct — before `applier.apply()`.
- Hard fail path: calls `updateQueueItemLocked` with `state: 'preflight_failed'`, emits SSE, pushes to results, appends to log, then `continue`s the outer loop. No `apply()` call is ever reached.
- Warn path: `console.warn` only, falls through to `apply()`. Correct.
- The gate is wrapped in `if (item.cvPdfPath)` — items without a CV attached skip the gate entirely. That matches the spec (gate only when a PDF is present).
- SSE `preflight_failed` event includes `issues` array — no internal credential or path data is exposed, only the preflight issues list already computed from public PDF text.

---

### Step 2 — Spec vs implementation rule check

| Rule ID | Level | Spec | Implementation | Match? |
|---|---|---|---|---|
| config.parses | hard | JSON.parse | JSON.parse, early return on fail | Yes |
| config.required_fields | hard | all 8 fields present | checks all 8, reports missing names | Yes |
| config.bullet_ids_exist | hard | IDs in bullet pool roles/projects | validates roles and projects separately | Yes |
| config.summary_two_lines | hard | summary[lang].length === 2 | checks all lang keys, reports bad ones | Yes |
| config.summary_line_length | hard | ≤40 words per line | splits on /\s+/, checks each line | Yes |
| config.skills_shape | hard | ≥2 groups, each non-empty (EN default) | checks .en key first, falls back to first key | Yes |
| config.jd_keywords_count | **warn** | < 5 → warn | level 'warn', threshold 5 | Yes |
| config.role_type_valid | hard | ∈ {engineering, support} | Set membership check | Yes |
| pdf.opens | hard | pdfinfo exits 0 | execFileAsync pdfinfo, catch → fail | Yes |
| pdf.file_size | hard | ≥ 30 KB | statSync, sizeKb >= 30 | Yes |
| pdf.page_count | hard | ≤ 2 | parses pdfinfo stdout Pages line | Yes |
| pdf.page_one_filled | hard | page 1 ≥ 800 chars | pdftotext -f 1 -l 1, checks length | Yes |
| content.forbidden_phrases | hard | FORBIDDEN_PHRASES list | imports and checks line-by-line | Yes |
| content.relevance_assertions | hard | 5 regex patterns | all 5 present, correct | Yes |
| content.placeholders | hard | 3 regex patterns | all 3 present, correct | Yes |
| content.language_consistency | **warn** | >3 PL diacritics outside skills | finds SKILLS heading, excludes section | Yes |
| content.contact_info | hard | 1 email, ≤1 phone, no REDACTED | implemented with tightened phone regex | Yes (with noted deviation) |
| fit.keyword_overlap | **warn** | <40% → warn | matched/total ratio check | Yes |
| fit.no_company_verbatim | **warn** | company appears verbatim → warn | case-insensitive includes check | Yes |

**Phone regex deviation** (noted by engineer): spec had `/\+?\d[\d\s-]{7,}/` (unbounded). Implementation caps at 20 chars and filters matches with 3+ consecutive spaces. Tested against Kamil's actual phone `+48 531 970 639` — correctly matched. Tested against `-layout` pdftotext output of COMARCH_QA_EN.pdf — old and new regex both return 1 match (the real phone). Deviation is a correct tightening, not a defect.

---

### Step 3 — Independent smoke tests

**Test 1 — Pass case:**
```
node cv-template/preflight.mjs --config cv-template/configs/justjoin-most-recent.json --pdf /tmp/Kamil_Piorkowski_COMARCH_QA_EN.pdf
```
Result: All 17 checks pass (Tier 4 skipped — no jobContext). Exit 0. PASS.

**Test 2 — JSON output:**
```
node cv-template/preflight.mjs ... --json | python3 -c "json.load(sys.stdin)"
```
Result: Valid JSON, `status: pass`, 17 checks. Exit 0. PASS.

**Test 3 — Missing summary field (hard fail):**
Copied config to /tmp, deleted `summary` key.
Result: `config.required_fields` fired (missing: summary), also `config.summary_two_lines` and `config.summary_line_length` fired. Exit 1. PASS. Temp file deleted.

**Test 4 — --strict escalates warn exit:**
Copied config, set jdKeywords to 2 entries.
Without --strict: exit 2 (warn). With --strict: exit 1. PASS. Temp file deleted.

**Test 5 — Phone regex on real CV:**
`/opt/homebrew/bin/pdftotext -layout /tmp/Kamil_Piorkowski_COMARCH_QA_EN.pdf -` → phone line: `+48 531 970 639`. Both old and new regex return exactly 1 match. No false negative. PASS.

**Integration test (generate.mjs):**
```
node cv-template/generate.mjs --config cv-template/configs/pracuj-most-recent.json --lang en
```
Rendered PDF, preflight ran silently (pass), Preview opened, exit 0. PASS.

---

### Step 4 — AI slop audit

**preflight.mjs (579 lines)**

Flags found:

1. **Dead variable `lowerFull` at line 274.** Declared as `fullText.toLowerCase()` but never read — the loop uses `lowerLine` instead. Should be deleted.

2. **pdfinfo called twice in tier2Checks** (lines 179 and 206). First call at line 179 discards stdout (used only to check exit code). Second call at line 206 re-runs pdfinfo to parse page count. Could capture stdout once. Not a bug, but redundant I/O for a file that was already opened once.

3. **Top-of-file block comment (lines 1-16)** — documents CLI usage and exit codes. Not requested as a docstring. Borderline — it has real contract value (exit codes aren't obvious from the code alone) but was not in the spec. Minor nit, not a hard fail.

Nothing else actionable: no unused imports, no single-use helpers that could be inlined (makeCheck is called ~25 times), no emoji flourish in logic paths (✓/✗/⚠ are in the print function only, acceptable), no dead code paths, no swallowed errors, no defensive guards around type-guaranteed values.

The `lowerFull` dead variable is the only clean defect.

---

### Step 5 — Test suite

`NODE_OPTIONS="--experimental-vm-modules" npx jest`: **25 suites, 640 tests — all pass.** No regressions.

---

### Verdict

**PASS with 1 defect + 2 nits.**

Defect (should fix, but does not affect correctness):
- `cv-template/preflight.mjs` line 274: `const lowerFull = fullText.toLowerCase()` is declared and never read. Dead variable — delete it.

Nits (optional):
- `generate.mjs`: no console output on preflight pass — silent success means users can't confirm the gate fired.
- `preflight.mjs` tier2Checks: pdfinfo called twice (lines 179 and 206); stdout could be captured once.

Functional behaviour is correct. All 19 rules match the spec. Exit codes are correct. Regression suite is green. No AI slop that affects behavior. Treating the dead variable as a nit-level cleanup item (not a hard fail since it is inert), the implementation is signed off.
