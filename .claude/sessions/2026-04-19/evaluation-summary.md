# V1 Apply-Flow — Team Evaluation Summary

**Date:** 2026-04-19
**Scope:** All apply-flow work committed between `c2217ad` and `bc8394e` — external-form filler, V1 pending-registration, CV pipeline unification, orchestrator pull-based queue, pracuj dziekujemy detection, screenshot discipline.
**Team:** `ai-job-hunter-audit` (engineer, validator, ops-researcher)
**Detail files:** `findings-engineer.md`, `findings-validator.md`, `findings-ops.md`

---

## Consensus — what was done right

**Pull-based orchestrator loop (`orchestrator.js:364–377`) is the correct fix for queue starvation.** Both engineer and validator independently signed off on the design: one concept (don't revisit in this cycle), one mechanism (`processedThisCycle` + queue re-read). The `nextRetryAt` separation from inline sleep is also the right direction — it just has a missing trigger (see #1 below).

No reviewer flagged the V1 architecture as over- or under-engineered. External-filler as a generic abstraction (vs. per-ATS subclasses) was not challenged. The `requires_registration` state + visible-Puppeteer handoff pattern was accepted.

---

## Critical — will break (fix before next apply run)

### 1. `nextRetryAt` has no auto-trigger
**Agreed by:** engineer, validator.
**File:** `appliers/orchestrator.js:364–377, 559–567`
**Problem:** After a retryable failure, `nextRetryAt` is persisted and `processedThisCycle` blocks same-cycle re-pick. Loop exits. Nothing re-triggers `processApprovedJobs`. The item sits in `approved + nextRetryAt=past` forever until the user clicks Apply again. Intent of async backoff ("system retries without user intervention") is unmet.
**Fix:** Before releasing `processingLock`, if any `nextRetryAt` is in the future and within a reasonable window (say ≤ 5 min), schedule a one-shot `setTimeout` to re-invoke `processApprovedJobs`. Guard flag so at most one wake-up is pending.
**Scenario for test:** Approve 1 job with a retryable error at attempt 1, no other items in queue. Wait ~5s. Verify retry fires without manual trigger.

### 2. `pracuj.js` confirmation regex false-fires on gamification banners
**From:** validator.
**File:** `appliers/pracuj.js:326`
**Problem:** Pracuj shows session-wide banners like *"Udało się zaaplikować do 12 ofert w tym miesiącu!"* on regular `www.pracuj.pl` job pages. Hostname guard doesn't fire (not `dziekujemy.pracuj.pl`), text regex matches, `autoSubmitted.yes = true`, applier returns without submitting. Job marked `submitted` but nothing sent.
**Fix:** Require end-of-sentence or scope marker in the regex: `/Udało się zaaplikować(?: na to stanowisko| do tej oferty|[.!]?\s*$)/i`. Or only match when phrase is inside `h1/h2` or URL contains `/zaaplikuj/`.

### 3. `captureStep2Evidence` hardcodes `/Users/nagato98/...`
**From:** engineer.
**File:** `appliers/pracuj.js:463`
**Problem:** Only hardcoded absolute-path in the repo. On any other machine the `fs.writeFileSync` silently fails (caught by `catch {}`), leaves no artifacts, but returns stale paths to the caller. Every `ApplyError` thrown from the step-2 path then carries garbage `screenshot:` / `htmlSnapshot:` fields — violates the Debugging Discipline rule the evidence was meant to satisfy.
**Fix:** Two-line change to `resolve(dirname(fileURLToPath(import.meta.url)), '..', 'data', 'errors', ...)`.

---

## Important — will bite within weeks

### 4. HTML/JSON error artifacts never rotated
**Agreed by:** validator, ops-researcher.
**File:** `appliers/base.js:20`
**Problem:** `cleanupOldScreenshots` hardcodes `endsWith('.png')`. New debugging discipline writes PNG + HTML + JSON trio per failure — HTML and JSON accumulate unbounded. 5.7 MB in `data/errors/` after today alone.
**Fix:** One-line change: `if (!/\.(png|html|json)$/.test(file)) continue;`.

### 5. `/api/anthropic-key` mutates `process.env`
**From:** ops-researcher.
**File:** `server.js:303–305`
**Problem:** `process.env.ANTHROPIC_API_KEY = trimmed` contradicts the "not persisted" log. The key is now leak-vulnerable to any `console.log(process.env)` or unexpected crash-dump serialization. The comment is actively misleading.
**Fix:** Remove the `process.env` write. Pass the key only to the `Anthropic` constructor (it's already passed there on :303). Update log message to drop "not persisted" — the correct statement is "not written to `.env`".

### 6. A/B-test pracuj copy blind spot
**From:** validator.
**File:** `appliers/pracuj.js:326`
**Problem:** Detection regex requires literal `Aplikacja została wysłana`. A pracuj A/B test that renders `Aplikacja wysłana` (without "została") slips past, applier hits thank-you page, throws "no Submit button", enters retry loop. Whole session wasted.
**Fix:** Make "została" optional: `/(Udało się zaaplikować|Aplikacja (została )?wysłana|Twoje CV zostało wysłane)/i` (combines with fix #2).

---

## Minor — debt or scaling risk

### 7. External-filler status → `errorType` mapping incomplete
**From:** engineer.
**File:** `appliers/pracuj.js:388–424`
Catch-all maps `partial_fill`, `no_submit_button`, `captcha_bail`, `filled_awaiting_review` all to non-retryable `errorType: 'external'`. `no_submit_button` can be a transient DOM race and deserves `retryable: true, errorType: 'network'`. `captcha_bail` should be `errorType: 'captcha'`.

### 8. `captureStep2Evidence` duplicates external-filler's artifact logic
**From:** engineer.
When linkedin/rocketjobs need step evidence, a third copy will appear. Seam belongs in `BaseApplier` as `captureEvidence(page, stage)`.

### 9. `FIELD_MAP` has no unit tests
**From:** engineer.
**File:** `appliers/external-filler.js:207–211`
Silent mismatch rate grows with ATS count. Breaking point ~10–15 distinct label-localization variants. Fix: `tests/external-filler-labels.test.js` with 30 real ATS label strings → expected `kind`. Zero code change, pure coverage.

### 10. No cost control / CV+CL cache before retry regeneration
**From:** ops-researcher.
**File:** `appliers/orchestrator.js`, `/api/apply-one`
**Problem:** Pracuj sessions expire ~2 h. Each expiry = wasted CV+CL regeneration (~$0.07). No `data/spend.json`, no session probe before gen.
**Fix options:**
  - (a) Fast GET pre-flight with existing cookies; re-auth before calling `generateCv`.
  - (b) Cache CV+CL by `(jobId, profileHash)` and reuse across retries.
  Option (b) recommended — decouples generation from application attempt.

### 11. `data/cv-configs/` not in backup SOURCES
**From:** ops-researcher.
**File:** `scripts/backup.mjs`
Gitignored + not backed up = disk-loss = all per-job configs gone. Either add to SOURCES or document as not-backed-up.

---

## Not real issues (explicitly justified by reviewers)

- **Workday-style registration-wall false negative (4+ inputs)** — known, documented trade-off; not a V0 regression (V0 had no detector).
- **LEGACY_EXEMPTIONS line-number move = silent pass** — false; both enforcement tests would trip.
- **Registration-manager orphan browsers on restart** — queue state is file-persisted; Puppeteer page closes in `finally`; no in-memory browser Map for `requires_registration` path. Non-issue.
- **XSS in `renderPendingRegCard`** — all interpolations routed through `esc()` + `safeHttpUrl()`. Clean.
- **API key leak via logs** — `server.js:305` logs the *fact* only, not the value.
- **Puppeteer macOS Sequoia compat** — `puppeteer@24.40.0` bundles Chromium 130+, supports macOS 15.

---

## Session TTL note

`ops-researcher` added a pracuj ~2 h session-TTL note to `CLAUDE.md`. This is already landed — see the latest commit.

---

## Suggested next step ordering

1. **Fix #1, #2, #3 now** — small, evidence-based, high impact. Together: ~40 lines of code change.
2. **Fix #4, #5, #6 in same commit as above** — all trivially small.
3. **#7 + #8** — defer until next applier needs step evidence (forces deduplication).
4. **#9** — nice-to-have; shipping more ATS support is the forcing function.
5. **#10 (cost caching)** — bigger design decision; put on the backlog.
6. **#11 (backup)** — one-line add to `backup.mjs`.

Total estimated effort for #1–#6: under 2 hours.
