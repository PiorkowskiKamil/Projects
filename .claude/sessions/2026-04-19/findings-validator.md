# Validator Devil's-Advocate Findings — 2026-04-19 (Round 3)

Scope: six commits through bc8394e. All 10 attack angles investigated via code read.
Tests T1–T4 stay green in all scenarios below.

---

## CONFIRMED ATTACK VECTORS

### 1. `Udało się zaaplikować` text regex false-fires on gamification banners (WILL BREAK)
**Severity**: Will eventually fail silently — application counted as submitted when it wasn't.
**File**: `appliers/pracuj.js:326`
**Scenario**: Pracuj.pl shows session-wide banners ("Udało się zaaplikować do 12 ofert w tym miesiącu!") on job-detail pages as a monthly-usage widget. The page is on `www.pracuj.pl` (not `dziekujemy.pracuj.pl`), so the hostname guard at :323 doesn't fire. The text regex matches, `autoSubmitted.yes = true`, apply() returns without submitting. Job is marked `submitted` but nothing was sent.
T1–T4 green: no test covers the page-context of the banner — only the regex in isolation.
**Smallest fix**: Change the pattern from `Udało się zaaplikować` to `Udało się zaaplikować(?: na to stanowisko| do tej oferty|[.!]?\s*$)` — require end-of-sentence or "to this offer" suffix. Alternatively, only match when the phrase appears inside a heading/h1-h2 or the page URL contains `/zaaplikuj/`.

---

### 2. `nextRetryAt` no-nudger — retries beyond the first stall forever (WILL BREAK)
**Severity**: Will break on any multi-retry job with no other approved items in queue.
**File**: `appliers/orchestrator.js:364–376`
**Scenario**: User approves 1 job. It fails at attempt 1, `nextRetryAt = now+2s` set, cycle's `processedThisCycle` already has the jobId, loop finds no other item, `break` exits, `processApprovedJobs` returns. Two seconds later the item is ready but nobody calls `processApprovedJobs` again — no watcher, no setTimeout, no SSE trigger client-side. Job sits in `approved+nextRetryAt=past` indefinitely.
This is confirmed by the orchestrator comment at :557: "Retry is picked up when … a future processApprovedJobs trigger does" — but no future trigger is scheduled.
T2 passes: the endpoint returns `{ status: 'processed' }` on the first call; the stall only manifests after the function returns.
**Smallest fix**: At end of `processApprovedJobs` (before releasing lock), check if any approved items have `nextRetryAt` in the future. If yes, `setTimeout(() => processApprovedJobs(...), deltaMs + 500)` with a guard flag so at most one wake-up is pending.

---

### 3. HTML/JSON error artifacts never rotated — slow disk fill (EVENTUALLY REAL)
**Severity**: Cosmetic short-term; real disk pressure over weeks under retry load.
**File**: `appliers/base.js:15–33` (`cleanupOldScreenshots`)
**Scenario**: `captureStep2Evidence` (pracuj.js) writes 3 files per call: `.png`, `.html`, `.json`. `cleanupOldScreenshots` at :20 skips anything that doesn't end with `.png`. After 5 retries × N jobs/day, `.html` and `.json` files accumulate without bound. A 200 KB HTML snapshot × 5 retries × 30 jobs/month = 30 MB/month, growing linearly. Not urgent this week; real after a month of active use.
T1–T4 green: no test covers artifact cleanup.
**Smallest fix**: Extend the cleanup loop to also delete `.html` and `.json` files older than `maxAgeDays`. One-line change: replace `if (!file.endsWith('.png')) continue;` with `if (!/\.(png|html|json)$/.test(file)) continue;`.

---

### 4. A/B-test pracuj copy ("Aplikacja wysłana") — backup detection blind spot (EVENTUALLY REAL)
**Severity**: Eventually fails — submit-button-not-found error, retry loop, wasted session.
**File**: `appliers/pracuj.js:326`
**Scenario**: Pracuj A/B-tests "Aplikacja wysłana" (drops "została"). Neither the hostname check (:323) nor the regex fires. `submitApplication` proceeds, finds no Submit button on the thank-you page, throws ApplyError → retry loop. The `dziekujemy.pracuj.pl` hostname check is the only reliable guard; the text regex is a backup with zero tolerance for copy drift.
**Smallest fix**: Add "Aplikacja wysłana" to the regex: `/(Udało się zaaplikować|Aplikacja (została )?wysłana|Twoje CV zostało wysłane)/i`.

---

## NOT REAL ISSUES (justified)

**#2 — processedThisCycle blocks legitimate mid-cycle retry completion**: By design. Items get one attempt per cycle invocation; retries use the no-nudger path described in finding #2 above. The Set behaviour itself is correct.

**#4 — Registration-manager orphan browsers**: No in-memory browser Map found in server.js or orchestrator.js for `requires_registration`. The state is file-persisted in the queue JSON. The Puppeteer page is closed in the `finally` block at `pracuj.js:66`. No orphan-browser risk on restart.

**#6 — Legacy-exemption line-number move = silent pass**: False. If a throw moves from line 98 to line 103, the "new code" test finds `pracuj.js:103` (not in LEGACY_EXEMPTIONS) and **FAILS**. The "stale entries" test finds `pracuj.js:98` (not in offenders) and **FAILS**. Both tests trip; no silent pass. Working as intended, just noisy.

**#5 — Pre-Puppeteer session staleness probe**: A `cookiesExpiry` field already exists and is checked in the cookie-injection fallback path (pracuj.js:87–88). The persistent-profile path does incur a full page-load to check `isLoggedIn`, but this happens before CV generation in the current flow — confirmed by orchestrator call order. The $0.07 waste only occurs if session expires AFTER the pre-flight `isLoggedIn` check and BEFORE the actual apply step. Low probability; not worth a new probe mechanism today.

**#8 — External-filler false negative on 4+ non-password inputs**: Gap exists but is a known, documented trade-off (external-filler.js:108–111 comment). Not a regression from V0 (V0 had no detector). The `hasPasswordField` check saves the most common sign-in wall shape.

---

*Generated by validator, 2026-04-19.*
