# Audit Ledger — AI Job Hunter

**Started:** 2026-04-17
**Plan:** `/Users/nagato98/.claude/plans/misty-honking-curry.md`

Single source of truth for the exhaustive audit. Every finding gets a row. State progression: `open → in-progress → validator-pass → double-checked → resolved`.

## Columns

| ID | Area | Severity | Finding | Owner | Depends-on | State | Dispatch | Fix |

## Active

| ID | Area | Sev | Finding | Owner | Dep | State | Dispatch | Fix |
|----|------|-----|---------|-------|-----|-------|----------|-----|
| A-obs-001 | scrapers | high | Scrapers silently swallow empty results — runs.json status=completed/error=null even when upstream failed. Split into "empty" vs "completed"; capture http_status / firecrawl_error_code / selector_count / source_url on empty | engineer | — | validator-pass | pane 1 | 10 files, +117/-27. `diagnostic` field populated on empty; positive path unchanged; 606/606 jest pass |
| A-git-001 | ops | medium | `data/apply-queue.json` tracked in git (operational state) | ops-researcher | — | validator-pass | bundled | .gitignore +16 |
| A-git-002 | ops | medium | `data/profile.json` tracked in git (PII) | ops-researcher | — | validator-pass | bundled | git rm --cached |
| A-git-003 | ops | low | `data/cv-batch-*.md`, `data/cv-comparison-results.md`, `data/CV_*.md` tracked in git (generated bloat ~200KB) | ops-researcher | — | validator-pass | bundled | .gitignore |
| A-env-001 | ops | medium | `.env.example` missing docs for `ANTHROPIC_API_KEY`, `APP_BASE_URL`, `ENRICH_SKILLS` | ops-researcher | — | validator-pass | bundled | .env.example +33 |
| A-bak-001 | ops | high | Backup script missing: `apply-queue.json`, `profile.json`, `credentials.enc`, `description-cache.json`. No retention. Uses CommonJS `require` in ESM package — rewrite as `scripts/backup.mjs` | ops-researcher | — | validator-pass | pane 3 | scripts/backup.mjs (new, ESM, 8 sources, retention 14); package.json -1/+1 |
| A-mdl-001 | tests | low | `tests/cv-tool-comparison.js:26` uses outdated `claude-sonnet-4-20250514` | engineer | — | open | — | — |
| A-test-001 | tests | medium | `tests/cv-tool-comparison.js` makes real Anthropic API calls — relocate to `scripts/benchmarks/` | engineer | — | open | — | — |
| A-test-002 | tests | medium | Manual mock-coverage check for 4 tests: `extract-skills`, `cv-team-validator`, `form-answering`, `question-classify` | engineer | — | open | — | — |
| A-audit-frontend | audit | — | Phase A.1 frontend audit dispatch | engineer | — | done | pane 1 | /tmp/ai-job-hunter-sweep/audit-frontend.md (0c/2h/6m/6l) |
| A-fe-H1 | frontend | high | `js/rendering.js:114, 148` — `type-${job.type}` + `capitalize(job.type)` not escaped. Portal could inject `" onmouseover="` | engineer | — | validator-pass | pane 1 (2-round) | table:161 + card:232/233 all esc-wrapped; 629/629 jest |
| A-audit-autoapply | audit | — | Phase A.4 auto-apply audit dispatch | engineer | — | done | pane 1 | /tmp/ai-job-hunter-sweep/audit-autoapply.md (0c/3h/6m/5l) |
| A-aa-H1 | autoapply | high | No CAPTCHA detection before submit in LinkedIn / Indeed / Pracuj appliers | engineer | — | open | — | — |
| A-aa-H2 | autoapply | high | Real submission verification — URL change + text (not text alone) | engineer | — | open | — | — |
| A-aa-H3 | autoapply | high | Post-push pull-and-compare in BaseProfileEditor.pushProfile | engineer | — | open | — | — |
| A-aa-M1 | autoapply | medium | Central QUEUE_STATES enum | engineer | — | open | — | — |
| A-aa-M2 | autoapply | medium | Distinct retry_queued state (vs reusing approved) | engineer | — | open | — | — |
| A-aa-M3 | autoapply | medium | Migrate Apply/Submit to findElement fallbacks | engineer | — | open | — | — |
| A-aa-M4 | autoapply | medium | Tighten unknown verify result to failure | engineer | — | open | — | — |
| A-aa-M5 | autoapply | medium | Size cap to cleanupOldScreenshots | engineer | — | open | — | — |
| A-aa-M6 | autoapply | medium | Session-needed SSE emit on cookie expiry | engineer | — | open | — | — |
| A-aa-M7 | autoapply | medium | Per-site form structure cache | engineer | — | open | — | — |
| A-aa-M8 | autoapply | medium | Batch profile→fields via /api/analyze-form (vs per-field) | engineer | — | open | — | — |
| A-fe-H2 | frontend | high | `js/rendering.js:18-36` renderDescription uses block-list sanitizer; swap for DOMPurify (allowlist) | engineer + ops | — | validator-pass | panes 1+3 | DOMPurify 3.4.0 local (23KB); 3-tier (native Sanitizer → DOMPurify → esc); 16 new tests; 629/629 |
| A-fe-M1 | frontend | medium | `js/filters.js:43-44` silently drops expired/hidden — add inline hint in filter UI | engineer | — | open | — | — |
| A-fe-M2 | frontend | medium | Theme FOUC risk: state.js inits theme AFTER styles.css loads. Move inline to `<head>` before stylesheet | engineer | — | open | — | — |
| A-fe-M3 | frontend | medium | `js/modal.js:290-352` openAICV existing-CV branch missing trapFocus() | engineer | — | open | — | — |
| A-fe-M4 | frontend | medium | Verify mobile table→cards auto-switch on small screens (needs browser) | engineer | — | open | — | — |
| A-fe-M5 | frontend | medium | `js/rendering.js:11-16` decodeHTMLEntities via textarea innerHTML — pairs with H2 DOMPurify swap | engineer | A-fe-H2 | open | — | — |
| A-fe-M6 | frontend | medium | `js/rendering.js:58,61` inline style template literal — move to CSS class + custom property | engineer | — | open | — | — |
| A-fe-L1 | frontend | low | `js/modal.js:23-102` job modal innerHTML template — future refactor to createElement + textContent | engineer | — | open | — | — |
| A-fe-L2 | frontend | low | `js/autoapply.js:80` stateClass template literal — wrap in esc() defensively | engineer | — | open | — | — |
| A-fe-L3 | frontend | low | `filters.js:64-70` search haystack rebuilt per keystroke per job — precompute on scoreAllJobs | engineer | — | open | — | — |
| A-fe-L4 | frontend | low | `rendering.js:235` setView does not reset visibleCount on view change | engineer | — | open | — | — |
| A-fe-L5 | frontend | low | CV modal missing explicit close button wire-up (verify it exists) | engineer | — | open | — | — |
| A-fe-L6 | frontend | low | `js/scrape.js:15-19` 5s fixed SSE retry — no backoff, no UI indicator | engineer | — | open | — | — |
| A-fe-L7 | frontend | low | `scoring.js:251-253` client recompute disagrees with server score — document or fix | engineer | — | open | — | — |
| A-fe-L8 | frontend | low | `scoring.js:283` info console.log per page load — remove or gate behind debug flag | engineer | — | open | — | — |
| A-audit-backend | audit | — | Phase A.2 backend audit dispatch | engineer | — | done | pane 1 | /tmp/ai-job-hunter-sweep/audit-backend.md (2c/5h/7m/6l) |
| A-bk-C1 | backend | **CRITICAL** | `POST /api/cluster-skills` (server.js:1706-1710) crashes server on non-array skills input — no Array.isArray guard | engineer | — | validator-pass | bundle | server.js +16/-5 |
| A-bk-C2 | backend | **CRITICAL** | Express raw JSON parse errors return HTML stack trace with absolute paths (e.g. PUT /api/profile with `null` body). Need top-level error handler returning `{error, code}` | engineer | — | validator-pass | bundle | server.js +16/-5 |
| A-bk-H1 | backend | high | `/api/health` jobCount always 0 — reads jobs.json as array but file is `{jobs, runs}` (server.js:244) | engineer | — | validator-pass | bundle | server.js +16/-5 |
| A-bk-H2 | backend | high | `/api/health` lastScrapeRun returns oldest run — uses `runs[len-1]` but runs.json is newest-first (server.js:237) | engineer | — | validator-pass | bundle | server.js +16/-5 |
| A-audit-security | audit | — | Phase A.10 security audit dispatch | ops-researcher | — | done | pane 3 | /tmp/ai-job-hunter-sweep/audit-security.md (1c/3h/3m/1l) |
| A-sec-C1 | security | **CRITICAL** | Unauthenticated credential-vault + session + apply-queue + profile-sync endpoints — any local browser extension can steal/trigger. Bundle with backend H3 as Origin-check middleware | engineer | — | validator-pass | pane 1 | server.js +45; Origin middleware + 6 profile-sync rate-limited |
| A-bk-H3 | backend | high | `/api/apply-queue/process` no CSRF/Origin check — localhost page can trigger real apply | engineer | — | validator-pass | bundled with A-sec-C1 | covered by Origin middleware |
| A-bk-H4 | backend | high | 6 profile-sync endpoints have no rate limiter (server.js:2191,2205,2233,2245,2259,2288) | engineer | — | validator-pass | bundled with A-sec-C1 | generalLimiter + aiLimiter added |
| A-sec-H1 | security | high | PBKDF2 iterations 100,000 — OWASP 2026 guidance is 600,000 (6× weaker). Needs vault format versioning to migrate | engineer | — | open | — | — |
| A-sec-M1 | security | medium | `FIRECRAWL_KEY = 'fc-test'` hardcoded default in 4 places — drift risk, silent auth failure if ever used against cloud | engineer | — | open | — | — |
| A-sec-M2 | security | medium | Vault decrypt failures invisible — add `credentialsLoaded` to /api/health | engineer | — | open | — | — |
| A-sec-M3 | security | medium | Error-message leakage across 11 catch handlers — sanitize + add code | engineer | — | open | — | — |
| A-sec-L1 | security | low | @anthropic-ai/sdk advisory not exploitable (memory tool unused) — still track A-npm-002 for long-term hygiene | documented | — | deferred | — | verified via grep §7 |
| A-bk-M1 | backend | medium | `PUT /api/profile` no schema validation of arrays (server.js:287-298) | engineer | — | open | — | — |
| A-bk-M3 | backend | medium | `POST /api/apply-queue` no shape validation on jobs items (server.js:1346-1358) | engineer | — | open | — | — |
| A-bk-M5 | backend | medium | `POST /api/apply-one` no profile shape check (server.js:1380-1397) | engineer | — | open | — | — |
| A-bk-M6 | backend | medium | PDF page-iteration loop missing try/catch (server.js:1042-1048) | engineer | — | open | — | — |
| A-bk-M7 | backend | medium | Disk-write swallowing (server.js:103,132,159) — caches silently fail saves | engineer | — | open | — | — |
| A-bk-M8 | backend | medium | No SIGTERM/SIGINT handler — setIntervals + Puppeteer orphan on dev restart (server.js:2489,2493) | engineer | — | open | — | — |
| A-bk-err | backend | medium | Inconsistent error shape `{error}` without `code` across 14 handlers (server.js:296,773,1209,1249,1298,1574,1635,1688,1769,1841,1994,2201,2228,2241,2255,2284,2326) | engineer | — | open | — | — |
| A-bk-L1 | backend | low | Puppeteer page.pdf() timeouts unguarded (server.js:1426,1570,1621,2083,2313) | engineer | — | open | — | — |
| A-bk-L2 | backend | low | Apply-queue dedup URL comparison is exact — normalize like scrape.js (orchestrator.js:107) | engineer | — | open | — | — |
| A-bk-L3 | backend | low | Vault decrypt failure silent — surface via /api/health | engineer | — | open | — | — |
| A-bk-L4 | backend | low | `scrapeInProgress=true` set outside try — stuck flag on early sync throw (server.js:2414) | engineer | — | open | — | — |
| A-bk-L5 | backend | low | Dead code: `aiRateLimit` helper + `checkAIRateLimit` (server.js:176-186) superseded by `aiLimiter` middleware | engineer | — | open | — | — |
| A-bk-L6 | backend | low | `questionAnswerCache` module-level unbounded cache (server.js:1642) — unify with TTL `answerCache` or delete | engineer | — | open | — | — |
| A-audit-scrapers | audit | — | Phase A.3 scraper audit dispatch | engineer | A-obs-001 | open | — | — |
| A-audit-autoapply | audit | — | Phase A.4 auto-apply audit dispatch | engineer | — | open | — | — |
| A-audit-cv | audit | — | Phase A.5 CV pipeline audit dispatch | engineer | — | done | pane 1 | /tmp/ai-job-hunter-sweep/audit-cv.md (0c/3h/7m/5l) |
| A-cv-H1 | cv | high | Extend FORBIDDEN_PHRASES with bridge/self-disqualifying phrases + Scrum/Agile flags | engineer | — | open | — | — |
| A-cv-H2 | cv | high | Add scrum_agile_without_evidence check to validator (warning-level) | engineer | — | open | — | — |
| A-cv-H3 | cv | high | Extend validateCV() signature to accept jdKeywords + check body placement | engineer | — | open | — | — |
| A-audit-tests | audit | — | Phase A.6 tests audit dispatch | engineer | — | open | — | — |
| A-audit-ops | audit | — | Phase A.7 ops audit dispatch | ops-researcher | — | done | pane 3 | /tmp/ai-job-hunter-sweep/audit-ops.md (0c/2h/3m/4l) |
| A-npm-002 | ops | high | H-02/M-01: `@anthropic-ai/sdk` 0.80→0.90 sandbox escape (breaking major, tracked upgrade) | engineer + ops | — | open | — | — |
| A-md-001 | docs | low | CLAUDE.md drift: server.js line count (2700→2500), js/ line count (4200→4400), npm run backup description (new .mjs covers credentials + retention 14), scrapers/ enumeration (misses extract-skills.js + firecrawl-client.js) | ops-researcher | — | validator-pass | pane 3 | CLAUDE.md +4 lines |
| A-npm-001 | ops | high | H-01 bundle: `basic-ftp`+`path-to-regexp`+`axios`+`follow-redirects` CVEs — fix via `npm audit fix` (non-breaking) | ops-researcher | — | validator-pass | pane 3 | package-lock.json; 6→1 advisories, 606/606 jest |
| A-mj-001 | ops | medium | `mock-jobs.json` + `mock-jobs.js` duplication — decision pending user input (is `file://` access still a use case?) | user-gated | — | blocked | — | — |
| A-audit-data | audit | — | Phase A.8 data quality audit dispatch | engineer | — | open | — | — |
| A-audit-docs | audit | — | Phase A.9 docs audit dispatch | ops-researcher | — | done | pane 3 | /tmp/ai-job-hunter-sweep/audit-docs.md (1c/3h/3m/3l) |
| A-docs-C1 | cv | **CRITICAL** | `CV_Generation.md:331` says min 3 bullets per role, `agents/validator.js:65-72,127-133` enforces max 2. Direct contradiction silently breaks the CV pipeline (runCVTeam converges to degraded CVs or iterates to max) | engineer | — | validator-pass | pane 1 | agents/validator.js:65,127 flip to <3; 25 tests in cv-team-validator suite |
| A-docs-H1 | docs | high | README.md severely stale: 7 vs 8 portals, missing auto-apply / CV / vault / profile-sync sections, lists 11 endpoints (actual 57), references nonexistent `app.js`, Node version undershoot | ops-researcher | — | validator-pass | pane 3 | README.md rewritten 78+/122-, 111 lines |
| A-docs-M3 | docs | medium | CLAUDE.md says 8 portals, README says 7 (covered by A-docs-H1) | ops-researcher | A-docs-H1 | validator-pass | bundled | synced in rewrite |
| A-docs-H2 | cv | high | `agents/validator.js:82` word count gate is `>25` — `CV_Generation.md` hard cap is 15. Weakens rule-based gate; tighten to `>15` | engineer | — | validator-pass | pane 1 | bundled with C1; line 82 |
| A-docs-H3 | docs | high | `.claude/commands/` entirely stale — 6 files map to archived agents; live roster has no command files; CLAUDE.md:111-113 claims `/engineer` `/validator` `/ops-researcher` exist | ops-researcher | — | validator-pass | pane 3 | 6 stale → `_archived/`; 3 new live commands; researched: .claude/commands/ IS the slash-command source |
| A-docs-M1 | docs | medium | `.claude/agents/validator.md:46` references archived `devops-guardian` — should be `ops-researcher` | ops-researcher | — | validator-pass | bundle | validator.md edit |
| A-docs-M2 | docs | medium | `.claude/agents/ops-researcher.md:80` says vault is in `server.js` — actually in `lib/credential-vault.js` | ops-researcher | — | validator-pass | bundle | ops-researcher.md edit |
| A-docs-L3 | docs | low | `ops-researcher.md` lacks `.claude/engineering.md` pointer (consistency with engineer.md + validator.md) | ops-researcher | — | validator-pass | bundle | engineering.md referenced in ops-researcher.md ownership table |
| A-docs-L1 | docs | low | `tests/cv-tool-comparison.js:295` references archived `cv-rater` | engineer | — | open | — | — |
| A-audit-security | audit | — | Phase A.10 security audit dispatch | ops-researcher | — | open | — | — |
| A-retry-001 | scrapers | medium | Retry-with-backoff for flapping sources (step 2 of engineer's earlier diagnosis) | engineer | A-obs-001 | open | — | — |

## Resolved

| ID | Area | Finding | Owner | Resolution | Validator | Double-check |
|----|------|---------|-------|-----------|-----------|--------------|
| R-001 | ops | `.DS_Store` and `**/.DS_Store` added to .gitignore | ops-researcher | `.gitignore` updated | pass | pending |
| R-002 | ops | `data/cv-preview/` and `data/cover-letters/` added to .gitignore | ops-researcher | `.gitignore` updated | pass | pending |
| R-003 | ops | `.env.example` `MASTER_PASSWORD` replaced with `=change-me` placeholder | ops-researcher | `.env.example` updated | pass | pending |

## Deferred / Not applicable

_(none yet)_

## Notes

- This session: 2026-04-17, team = `ai-job-hunter` (3 agents in tmux).
- Parallel dispatch cap: 2 teammates at a time.
- Double-check protocol: ops re-verify + engineer re-read + validator regression check.
- R-001..R-003 already validator-passed in earlier dispatches this session; they still need the double-check sweep once the bulk of C phase completes.
