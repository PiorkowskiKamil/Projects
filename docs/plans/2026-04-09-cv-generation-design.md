# CV Generation — v4 Improvement Design
Date: 2026-04-09

## Goal
Push CV batch average above 6.40/10 by mechanically enforcing violations the validator currently misses, hardening the generator prompt with concrete BAD→GOOD examples for persistent failures, and building a batch test script for fast feedback.

## Context
- Three batches of 20 CVs run (v1–v3). Average stuck at 6.40/10 since v2.
- v3 analysis identified clear priority failures: `production-grade`/`production-ready` in summaries, CI/CD in skills without evidence, solo-dev claiming team collaboration, SQL fabrication for AI Job Hunter.
- 18 unit tests pass. No automated end-to-end batch runner exists.

## Approach
Approach B: Extend validator + targeted prompt hardening + batch test script.

---

## Section 1: Validator Extensions (`agents/validator.js`)

Add to `FORBIDDEN_PHRASES`:
- `production-ready`
- `production-quality`
- `cloud-deployed`
- `cloud-hosted`

Add new pattern rule:
- Flag any bullet containing `collaborated with` — solo developer claiming team collaboration is a calibration violation.

**Owner: Me (main session)**
**Test owner: Test Engineer** — add test cases to `tests/cv-team-validator.test.js` for each new rule.

---

## Section 2: Prompt Hardening (`CV_Generation.md`)

Add `<persistent_violations>` block near the bottom (before `<final_checks>`):

Three BAD→GOOD pairs covering the violations that survived all 3 batch iterations:
1. `production-grade` / `production-ready` in summary → calibrated rewrite using actual project description
2. CI/CD in Core Skills with no CI/CD project bullet → EXCLUDED pattern with reason
3. "collaborated with backend teams" on a solo project → "Built [feature] as sole developer"

Also fix: SQL storage fabrication for AI Job Hunter — add a note that AI Job Hunter uses JSON file storage, not SQL.

**Owner: Me (main session)**

---

## Section 3: Batch Test Script (`scripts/cv-batch-test.js`)

Runnable with: `node scripts/cv-batch-test.js`

Behaviour:
- Reads N jobs from `data/mock-jobs.json` (default 5, configurable via `--count N` flag)
- Reads user profile from `data/profile.json`
- Runs `runCVTeam` sequentially for each job (avoids rate limiting)
- Prints one-line result per job: title, company, overall score, category scores, violation count
- Prints summary table + averages at end
- Saves full CVs to `data/cv-batch-test/` using `filenameSuggestion`
- Exits with code 1 if any CV scores below 6.0

**Owner: Me (main session)**
**Reviewer: Backend Engineer** — review for API safety, rate limiting, error handling, cost guardrails.

---

## Team Ownership Summary

| Task | Owner | Reviewer/Verifier |
|------|-------|-------------------|
| Extend `validator.js` | Main session | Test Engineer |
| Update `cv-team-validator.test.js` | Test Engineer | — |
| Add `<persistent_violations>` to `CV_Generation.md` | Main session | — |
| Build `scripts/cv-batch-test.js` | Main session | Backend Engineer |
| Evaluate batch output and report score delta | CV Rater | — |

---

## Success Criteria
1. `npm test` passes with new validator tests covering all 4 new forbidden phrases and the `collaborated with` rule.
2. Batch script runs on 5 jobs without error and prints a score table.
3. No CV in the test batch scores below 6.0.
4. CV Rater reports average score equal to or higher than 6.40 after prompt changes.
