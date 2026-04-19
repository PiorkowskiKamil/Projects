# Ops Findings — 2026-04-19

**Scope:** V1 apply-flow work (6 commits). Angles: secrets, data hygiene, cost controls, error artifact growth, backup gaps, runtime.

---

## 1. `cleanupOldScreenshots` ignores `.html` / `.json` artifacts — MEDIUM

**Evidence:** `appliers/base.js:20` — `if (!file.endsWith('.png')) continue;`  
**Impact:** New debugging discipline adds HTML + JSON per failure. These never get purged. `data/errors/` has 7 HTML/JSON + 22 PNGs today at 5.7 MB after one session. At 3–5 failure sessions/week, HTML/JSON accumulate indefinitely.  
**Fix:** Extend the filter: `if (!['.png', '.html', '.json'].some(ext => file.endsWith(ext))) continue;`  
→ Message **engineer**: `appliers/base.js:20` — extend cleanup to cover `.html` and `.json`.

---

## 2. `process.env.ANTHROPIC_API_KEY` mutation is misleading and leakable — MEDIUM

**Evidence:** `server.js:303–305`:
```js
anthropic = new Anthropic({ apiKey: trimmed });
process.env.ANTHROPIC_API_KEY = trimmed;
console.log('[anthropic-key] API key set in-memory (not persisted)');
```
`process.env` mutation is not "in-memory only" — it persists for the lifetime of the process and will appear in any `console.log(process.env)` call or crash dump. The comment is actively misleading to the developer. No log currently dumps `process.env` wholesale, but it's one debug line away from a key leak.  
**Fix (engineer):** Remove the `process.env.ANTHROPIC_API_KEY = trimmed` line. Pass `trimmed` only to the `Anthropic` constructor. Update the log message to remove "not persisted" — it's just not written to `.env`.

---

## 3. `data/browser-profiles/` — 226 MB of live session cookies, not in backup — LOW/INFO

**Evidence:** `du -sh data/browser-profiles/` → 226 MB. Contains cookies for 6 portals: indeed, justjoin.it, linkedin, nofluffjobs, pracuj.pl, rocketjobs. Already excluded from git (`.gitignore:21`). Not in `scripts/backup.mjs` SOURCES list (correct — don't ship 226 MB of cookies to backups).  
**Non-issue:** gitignore and backup exclusion are correct. If the machine is compromised, these cookies allow portal session hijacking — but that's an endpoint security matter, not a code bug.  
**Recommendation:** Document in CLAUDE.md Known Issues: "If machine is compromised, `data/browser-profiles/` contains live portal session cookies. No mitigation without a secrets manager."

---

## 4. No cost control before CV/CL regeneration on pracuj retry — MEDIUM

**Evidence:** Orchestrator has no pre-flight session probe; it regenerates CV+CL (~$0.07/call) before attempting pracuj. Three session expiries today (~2 h apart) → potentially 3× wasted regens per queued job.  
**Data/budget tracking:** None exists. No `data/spend.json`, no `/api/cost` endpoint.  
**Worst-case today:** 3 session expiries × 1 job in queue = $0.21 in wasted Haiku calls. Scales linearly with queue depth.  
**Fix options (engineer decision):**  
  a. Probe session validity (a fast GET to pracuj with existing cookies) before triggering CV gen. If session dead, re-auth first, then generate.  
  b. Cache CV+CL by `(jobId, profileHash)` so retries reuse the artifact.  
  Option (b) is safer — decouple generation from application attempt entirely.

---

## 5. pracuj ~2 h session expiry undocumented — LOW

**Evidence:** Three expiries observed today. `appliers/pracuj.js:87–88` checks `cookiesExpiry` but the ~2 h TTL is not documented anywhere in CLAUDE.md.  
**Fix:** Add to CLAUDE.md `## Known Issues`:  
> "pracuj.pl sessions expire ~2 h from login. Each expiry triggers a re-auth and, without CV caching (see #4), wastes a full CV+CL generation call (~$0.07). Plan applications in batches within a single 2 h window."

---

## 6. `data/cv-configs/` not backed up — LOW/INFO

**Evidence:** `scripts/backup.mjs` SOURCES list does not include `data/cv-configs/`. The directory is gitignored (`ed41f54`) and contains per-job application configs (bullet IDs, summaries). A disk failure loses this metadata.  
**Non-issue for git:** No cv-configs data was ever committed (verified: `git log -- data/cv-configs/*` returns nothing).  
**Fix:** Add `'data/cv-configs/'` as a glob-backed entry in `backup.mjs`, or at minimum document it as not recovered by `npm run backup`.

---

## Non-Issues on Inspection

- **XSS surface in `renderPendingRegCard`**: `externalUrl` is routed through `safeHttpUrl()` for href and `esc()` for display (`:56`, `:788`, `:790`). The `title` attribute on line 811 is a static string with no dynamic interpolation. Clean.
- **API key logged**: `server.js:305` logs the *fact* that a key was set, not the key value itself. No `console.log(apiKey)` or `console.log(trimmed)` found.
- **`data/cv-configs/` committed history**: `git log -- data/cv-configs/*` returns nothing. No stale data in history.
- **New deps today**: None. `package.json` unchanged from prior commits. No audit needed.
- **Puppeteer macOS Sequoia compat**: `puppeteer@^24.40.0` bundles Chrome for Testing. Puppeteer ≥22 supports macOS 15 (Sequoia) via bundled Chromium 130+. No known CVEs at `puppeteer-extra@3.3.6` / `puppeteer-extra-plugin-stealth@2.11.2` as of 2026-04-19.

---

## Action Summary

| # | Severity | Owner | Action |
|---|---|---|---|
| 1 | Medium | engineer | Extend `cleanupOldScreenshots` to delete `.html`/`.json` |
| 2 | Medium | engineer | Remove `process.env` mutation in `/api/anthropic-key`; fix misleading log |
| 4 | Medium | engineer | Cache CV+CL by `(jobId, profileHash)` OR probe session before gen |
| 5 | Low | ops | Add pracuj ~2 h TTL note to CLAUDE.md Known Issues |
| 6 | Low | ops | Add `data/cv-configs/` to backup SOURCES or document exclusion |
| 3 | Info | — | No action; gitignore and backup exclusion already correct |
