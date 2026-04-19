# Engineer Findings — V1 Apply-Flow Architecture Review
**Date:** 2026-04-19  
**Scope:** `external-filler.js`, `pracuj.js`, `orchestrator.js`, `lib/cv-pipeline.js`, `lib/registration-manager.js`, `tests/no-throw-without-screenshot.test.js`

---

## Issue 1 — `nextRetryAt` retries have no auto-trigger (will bite)
**File:** `appliers/orchestrator.js:364–377, 559–567`

The pull loop adds `item.jobId` to `processedThisCycle` immediately on first encounter (line 377). When the catch block persists a `nextRetryAt` (line 562), the item is already in `processedThisCycle`, so the current cycle will never re-check it. The loop exits when no ready items remain. Nothing re-triggers `processApprovedJobs` — there is no timer, no cron, no deferred callback. The retry fires only on the next user click of "Apply" or a manual server action.

**Why it will bite in 2 weeks:** any transient `retryable=true` error (network blip, Cloudflare bounce, step-2 DOM race) will silently park the item until Kamil notices and clicks Apply again. The intent of async backoff — "the system retries without user intervention" — is unmet.

**Fix:** After the loop exits, if `results` contains any item that was retried (i.e. `nextRetryAt` was set), schedule a one-shot `setTimeout(() => processApprovedJobs(...), maxNextRetryAt - Date.now() + 500)`. The existing `processingLock` guard prevents reentrance.

---

## Issue 2 — `captureStep2Evidence` hardcodes an absolute path (breaks off this machine)
**File:** `appliers/pracuj.js:463`

```js
const base = `/Users/nagato98/code/PiorkowskiKamil/Projects/data/errors/pracuj-...`;
```

Every other file in the project derives `DATA_DIR` via `__dirname`. This is the only hardcoded absolute path to nagato98's home directory. When run on any other machine (or even a different user account), the `fs.writeFileSync` calls silently fail (caught by bare `catch {}`), leaving no artifacts. The method returns stale paths the caller trusts.

**Fix:** Replace with `resolve(dirname(fileURLToPath(import.meta.url)), '..', 'data', 'errors', ...)`. Two-line change.

---

## Issue 3 — External-filler status → `errorType` mapping is incomplete (minor debt)
**File:** `appliers/pracuj.js:388–424`

The catch-all `throw new ApplyError(..., { errorType: 'external' })` at line 415 swallows four distinct statuses from `fillAndMaybeSubmit`: `partial_fill`, `no_submit_button`, `captcha_bail`, `filled_awaiting_review`. `external` is in `NON_RETRYABLE_TYPES` (orchestrator.js:103), so none of these ever retry. `no_submit_button` can be a transient DOM race on slow ATS pages — discarding it permanently is wrong. `captcha_bail` is correctly non-retryable but the error message "External-form filler bailed" loses the real reason.

**Fix:** Explicit branches for at least `captcha_bail` (`errorType: 'captcha'`) and `no_submit_button` (`retryable: true`, `errorType: 'network'`). Three cases instead of one catch-all.

---

## Issue 4 — `captureStep2Evidence` duplicates `external-filler`'s inline artifact logic (design debt)
**File:** `appliers/pracuj.js:460–504` vs `appliers/external-filler.js:417–439`

Both produce the same PNG + HTML + JSON inventory pattern with near-identical `page.evaluate` DOM summaries. When `linkedin.js` or `rocketjobs.js` needs step evidence, a third copy will appear. The seam belongs in `BaseApplier` (`appliers/base.js`) as `captureEvidence(page, stage)` alongside the existing `screenshotOnError`. This keeps the output path derivation (`data/errors/`) in one place.

Not urgent, but the next applier to need it will copy-paste again.

---

## Issue 5 — `FIELD_MAP` regex failures are silent (scaling risk)
**File:** `appliers/external-filler.js:207–211`

A field whose label doesn't match any regex is silently skipped. If it's `required`, it lands in `requiredUnfilled` and blocks submission — but there's no test that exercises known ATS label strings against `classifyField`. Adding one known-bad label (e.g. Workable's "Upload your CV" vs Traffit's "CV/Resume") would require examining production logs to discover. At 50 ATS variants the dict will have accumulated hacks and the silent mismatch rate will be non-trivial.

**Estimated break point:** around 10–15 distinct ATS families with localized label wording variants. The fix is a fixtures file (`tests/external-filler-labels.test.js`) — 30 label strings from real ATS pages mapped to expected `kind`, run against `classifyField`. Zero code change; pure test coverage.

---

## LEGACY_EXEMPTIONS — not a trap
The stale-entry test (`no-throw-without-screenshot.test.js:99–109`) auto-enforces removal when a legacy throw is fixed. The exemptions are line-number keyed, so editing `base.js` above line 219 will falsely stale the entry and force an update — annoying but not dangerous. This is acceptable overhead.

---

## What was done right
**Pull-based loop + `processedThisCycle`** (`orchestrator.js:364–377`): replacing the snapshot for-of with a re-read + skip-set is the correct fix for the Skanska/Velmark starvation. The design is clean — one concept (don't revisit in this cycle), one mechanism. The `nextRetryAt` concept (persisted timestamp vs. inline sleep) is also correct direction; it just needs the missing trigger to complete the contract.

---

## Debt triage
| Issue | Severity | Horizon |
|---|---|---|
| nextRetryAt no auto-trigger | **Will break** | 1–2 weeks (first transient error) |
| Hardcoded absolute path | **Will break** | Next env change or deploy |
| External status mapping incomplete | Moderate | Month |
| captureStep2Evidence duplication | Minor | Next applier that needs it |
| FIELD_MAP no unit tests | Minor | ~10+ ATS variants |
