# Changelog

All notable changes to AI Job Hunter are documented here.

## [Unreleased]

### Added
- **Credential vault rebuild — Sections 1–3 of the 2026-05-05 redesign** (`docs/plans/2026-05-05-credential-vault-design.md`) — vault unlocks unattended via macOS Keychain; pracuj re-auths automatically when its session TTL expires.
  - **Section 1 — Keychain unlock** (`lib/keychain.js`, `lib/credential-vault.js`, `server.js`). Master password resolved from Keychain first, env var fallback. `MASTER_PASSWORD` no longer required at every launch. Optional `VAULT_PERSIST_TO_KEYCHAIN=1` migrates an env-var password into the Keychain. PBKDF2 v2 (600k iters) + AES-256-GCM unchanged.
  - **Section 2 — Per-portal login modules** (`lib/portal-auth.js`, `lib/portal-auth/_helpers.js`, `lib/portal-auth/{pracuj,linkedin,justjoin,rocketjobs,nofluffjobs}.js`). `LOGIN_FNS` flat map registers all 5 portals under both their short key and canonical id (e.g. `linkedin` + `linkedin.com`). `LoginError` class with codes `captcha | mfa | invalid_credentials | unknown`. Every failure path captures PNG + HTML + structured JSON inventory under `data/errors/<portal>-login-<stage>-<ts>.{png,html,json}`. Cloudflare interstitial detection on pracuj/justjoin/rocketjobs/nofluffjobs (pre + post submit); LinkedIn-specific `/checkpoint/`, `/uas/`, and `/authwall` detection mapped to `captcha` pre-submit and `mfa` post-submit. Each module is a self-contained file mirroring the pracuj reference; selectors are kept as fallback lists so a future markup change touches one module only.
  - **Section 3 — Session manager + pracuj wiring** (`lib/session-manager.js`, `server.js`, `appliers/orchestrator.js`). `getSession(portal)` with 5-min TTL verify cache, 3-fresh-logins/24h rate limit persisted to `data/auth-stats.json`, and per-portal in-flight promise guard so concurrent callers cannot launch two Chromium instances on the same `userDataDir`. `getBrowserForPortal()` delegates to the session-manager for any portal in `LOGIN_FNS`. Orchestrator catches `LoginError` and `auth_rate_limited` from `getBrowser()`; parks the job (`requires_human_review` for captcha/mfa/rate-limit, `failed` for invalid credentials), emits SSE `auth_failed`, continues the cycle. Sync routes (`/api/profile-sync/*`) map auth errors to structured 401 / 423 / 429 responses with `code` + `requires_human_review` + `screenshot` instead of opaque 500s.
  - Tests: `tests/keychain.test.js`, `tests/credential-vault-keychain.test.js`, `tests/portal-auth.test.js`, `tests/portal-auth-pracuj.test.js`, `tests/portal-auth-others.test.js` (4 portals × 4 smoke scenarios), `tests/session-manager.test.js` (12 scenarios incl. concurrent-caller coalescing). Suite total: 698 tests across 30 suites.

### Docs
- **Feature audit (2026-05-05)** (`docs/2026-05-05-feature-audit.md`) — full keep/remove/redesign inventory across all tabs, views, modals, scrapers, AI pipelines, auto-apply, and standalone HTMLs. Locks scope before next rebuild cycle. Two cross-cutting constraints: zero Anthropic API spend, no feature-flag-gated "better paths". 3 redesigns queued (vault, sync, appliers). 3 architectural questions parked.

### Added
- **Background description enrichment** (`server.js`) — after each scrape (manual and scheduled), jobs with descriptions < 200 chars are enriched in the background: pracuj.pl via Firecrawl (2 concurrent, 1s gap), others via SSR fetch (3 concurrent). Results written back to `data/jobs.json`. Manual backfill available via `POST /api/enrich-descriptions` (accepts `{ force: true }` to ignore cache).

### Removed
- **API key textbox banner** (`index.html`, `js/init.js`) — removed UI element and `initApiKeyBanner()` function
- **Card view button** (`index.html`) — removed from view switcher; table and kanban remain
- **Dry Run and Link CVs buttons** (`index.html`) — removed from auto-apply queue header
- **Cleanup pass — 2026-05-05 audit** (low-coupling deletes before the 3 redesigns):
  - Scratch HTMLs (`redesign-lab.html`, `design-preview.html`, `logo-preview.html`) deleted
  - 30-min auto-scrape interval (`server.js`) — removed; manual scrape only. `/api/status` no longer returns `nextRun`/`intervalMinutes`
  - `ENRICH_SKILLS` env flag (`scrape.js`, `README.md`, `.env.example`) — enrichment is now default-on for thin sources
  - `agents/` directory + multi-agent CV pipeline (5 files) and dependent tests (`tests/cv-team-*`, `tests/cv-tool-comparison.js`, `scripts/cv-batch-test.js`); `cv-template/preflight.mjs` inlines `FORBIDDEN_PHRASES`. `package.json` drops `test:quality` scripts and the electron `agents/**/*` build entry
  - Theme toggle button + `toggleTheme()` (`index.html`, `js/actions.js`, `js/init.js`, `styles.css`); replaced with `prefers-color-scheme` inline detection
  - Discord webhook + stale-job alert surface — `lib/webhooks.js` + tests deleted; `/api/webhook-config`, `/api/discord-alert`, `/api/jobs/expiry-alerts` endpoints removed; `profileDiscordWebhook` form group + `discordWebhook` profile field; staleness *infrastructure* (`expireReason`, auto-expire) retained
  - Keyword filter UI (`index.html` filter group, `js/filters.js` render/add/remove fns, `js/init.js` listeners, `styles.css` `.keyword-tag*` block) — `profile.searchKeywords` editable from the Profile tab still drives scrape queries
  - Boost/block list (`js/profile.js` helpers, `js/state.js` `boostedCompanies`/`blockedCompanies` defaults, `js/scoring.js` boost score, `js/rendering.js` `row-boosted`/`boost-badge`, `js/modal.js` action buttons, `index.html` "Show blocked" checkbox, `styles.css` `.boost-badge`/`.modal-company-actions`)
  - Approve All button (`index.html`) — orphan UI, no JS handler
  - Per-portal credential Test buttons (7 buttons in `index.html`, `verifyCredential()`/`updateCredentialIndicators()` in `js/autoapply.js`, `verify-credential` action in `js/init.js`); server endpoints `/api/credentials/:portal/verify` + `/api/credentials/verify-status` + `PORTAL_HOME_URLS` + `verifyResults` deleted; `/api/credentials/status` no longer returns `verified` field. Credential storage and session-status backend retained

### Fixed
- **Pracuj popup detection on `Kontynuuj aplikowanie`** (`appliers/pracuj.js`) — registers a `targetcreated` listener before the click (mirroring `appliers/linkedin.js`); when the button opens the employer ATS in a new tab, delegates to external-filler via `_externalTakeover` instead of reporting success on pracuj's `dziekujemy.pracuj.pl` side. Root cause of today's Asseco Jr Cobol+Java+Spring run being reported as `submitted` with zero visual evidence.
- **External-takeover ordering + navigation** (`appliers/pracuj.js::submitApplication`) — `_externalTakeover` branch now runs BEFORE the dziekujemy hostname check, so pracuj's thank-you page can't short-circuit the external form delegation. For popup takeovers, `page.goto(url)` navigates the reused page to the external URL before `fillAndMaybeSubmit`. Caught live on the Google pracuj listing, which opened a Google careers popup that was previously ignored.
- **Firecrawl prefetch on pracuj external-takeover** (`appliers/pracuj.js`) — mirrors `appliers/linkedin.js::_handleExternalApply`: Firecrawl maps form fields on the external ATS URL before `fillAndMaybeSubmit` runs, so the field classifier starts warm instead of cold. Runs before the `page.goto` so Firecrawl has a head-start during browser navigation. Prefetch failures are silent. **Superseded on 2026-04-19 by the bail-for-human-review change below.**

### Changed
- **Pracuj external-takeover now bails for human review** (`appliers/pracuj.js`) — we no longer attempt to auto-fill third-party ATSes when pracuj's `Kontynuuj aplikowanie` opens an employer portal. Reliability on arbitrary ATSes (Google careers, Workday, SAP SuccessFactors, etc.) is too low to be worth the API cost + false-positive risk. Instead the applier throws `requires_human_review` with the external URL + screenshot evidence so the user can apply manually. Removes the Firecrawl prefetch + `page.goto` + `fillAndMaybeSubmit` path from the takeover branch. Removes unused `fillAndMaybeSubmit`, `mkdirSync`, `readFileSync`, `existsSync`, `dirname`, `resolve`, `isAbsolute`, `fileURLToPath` imports.
- **Mandatory post-submit screenshot on every pracuj success path** — `captureStep2Evidence` now fires on dziekujemy auto-submit, external submitted, external submitted-no-confirmation, and step-2 submit. Path stashed on `_applyResult.submitConfirmationScreenshot` and persisted to `data/apply-queue.json` via `updateQueueItemLocked` (orchestrator.js), so audit trail survives restart. Closes a CLAUDE.md Debugging Discipline rule #5 violation.

### Added
- `tests/pracuj-applier-popup.test.js` — regression coverage for popup → `_externalTakeover` + screenshot persistence on `_applyResult`.
- **Per-row auto-apply status badge** (`js/rendering.js`, `js/autoapply.js`, `styles.css`) — green "Applied" tag on jobs we've successfully auto-submitted, amber "Manual apply" tag on jobs that bailed to the human (external redirects, registration walls, human-review flags). Tooltip surfaces the external URL and/or failure reason. Shown on both the table row and the kanban card. Derived from `applyQueue` + `applyLog`; no extra API call.

## [1.2.0] - 2026-04-13

### Security
- **XSS elimination** — replaced all 91 inline `onclick` handlers across 7 files with `data-action` attributes and delegated event listeners; added `delegate()` utility to `js/utils.js`

### Added
- **File-level locking** (`lib/file-lock.js`) — promise-based per-file mutex preventing concurrent write corruption; `lockedWriteJson()` and `lockedWriteJsonSync()`
- **Background task tracking** — `Map<taskId, {status, error, startedAt}>` replaces fire-and-forget; `GET /api/background-tasks` endpoint for monitoring
- **Job archival** (`lib/archive.js`) — `archiveExpiredJobs()` moves jobs >60 days old to `data/jobs-archive-YYYY-MM.json`; active jobs capped at 2,000
- **Unified salary parser** (`lib/salary-parser.js`) — single source of truth replacing duplicate implementations in `server.js` and `scrapers/pracuj.js`; adds min>max swap validation
- **Server module extraction** — `lib/credential-vault.js`, `lib/ai-pipeline.js`, `lib/webhooks.js` extracted from server.js (2,734 -> ~2,475 lines)
- **Logger module** (`lib/logger.js`) — `log.info()`, `log.warn()`, `log.error()` with ISO timestamps and log levels
- **Rescore endpoint** — `POST /api/rescore` re-scores all jobs with current profile using `lib/scoring.js` as single source of truth
- **Environment validation** — `validateEnv()` at startup warns about missing `ANTHROPIC_API_KEY`, `MASTER_PASSWORD`, `FIRECRAWL_URL`
- **Accessibility** — `aria-label` on icon buttons, `role="dialog"` + `aria-modal` on modals, `role="status"` + `aria-live="polite"` on toasts, focus trapping, keyboard navigation (Escape to close)
- **Loading/empty/error states** — `showLoading()`, `showEmpty()`, `showError()` utilities; kanban empty state
- **Integration tests** — 11 HTTP endpoint tests (`tests/api-integration.test.js`), 8 file I/O tests (`tests/file-io.test.js`)

### Changed
- **Apply queue** — `processing` boolean replaced with proper async mutex; all queue mutations locked
- **Circuit breaker** — exponential backoff (`5min * 2^trips`, capped at 1hr) replaces fixed cooldown; resets on success
- **Notification polling** — interval ID stored and cleared before re-creating (fixes memory leak)
- **Scoring consolidation** — `lib/scoring.js` is single source of truth; client reads pre-computed `job.matchScore`

### Fixed
- Null dereference guards on job lookup (`server.js`), queue item URL (`orchestrator.js`), salary extraction (`pracuj.js`)
- `.tmp` file cleanup on server startup
- CLAUDE.md accuracy: maxWorkers 50% (not 1), line counts, test counts, file listings

---

## [1.1.0] - 2026-04-13

### Added
- **Day-rate detection** — all salary parsers (Pracuj, LinkedIn, Indeed) now detect `/dzień`, `/day`, `/dnia` and convert to monthly (* 21 working days)
- **Bulldogjob detail pages** — `fetchJobDetail()` fetches full descriptions and additional skills from detail pages (up to 50 jobs, 500-1000ms polite delays)
- **25 salary parser edge case tests** — Pracuj (8), Indeed (10), Bulldogjob (7) covering day rates, annual conversion, disguised annual, Polish formats

### Fixed
- Indeed `>100k` heuristic no longer double-divides when salary type is already `yearly`/`annual`
- Indeed structured salary now handles `type: 'daily'`
- LinkedIn confirmed: guest API does not expose salary on job cards (documented, selectors kept as future-proofing)

### Changed
- Exported `parseSalaryFromJob` from Indeed and `parseSalaryMoney` from Bulldogjob for testing

---

## [1.0.0] - 2026-04-12

### Added
- **Server-side scoring** (`lib/scoring.js`) — pre-computes `matchScore` after scrape, stores in `data/jobs.json`
- **Profile sync API** — `GET/PUT /api/profile` endpoints; client pushes profile on save; server reads `data/profile.json`
- **Cover letter PDF pipeline** — `coverLetterToHtml()` wired into 3 generation paths in `server.js`; PDFs saved to `data/cover-letters/`
- **Dashboard freshness indicator** — time since last scrape with color coding (green <24h, yellow 1-3d, red >3d) and per-portal tooltip
- **Profile export/import** — download profile as JSON, upload to restore; buttons in profile modal
- **18 cluster scoring tests** — `buildClusterMap()`, `getCanonical()`, cluster-based matching
- **NoFluffJobs detail fetch** — calls `/api/posting/{slug}` for jobs with empty descriptions (~56 jobs enriched)
- **25 new skill clusters** — transformers, BERT, GPT variants, OpenCV, CUDA, C++, R, XGBoost, reinforcement learning, Elasticsearch, RabbitMQ, fine-tuning, CNN, RNN/LSTM, GitHub Actions, etc.
- **LinkedIn description improvement** — card text (up to 500 chars) instead of title-only

### Changed
- Client-side `scoreAllJobs()` uses pre-computed `job.matchScore` when available

---

## [0.10.0] - 2026-04-12

### Added
- **CV template redesign** — navy/teal theme, sidebar identity block with avatar/name/title/contact, language dots (CEFR), skill tags, flexbox page-fill layout
- **Cover letter HTML template** — `coverLetterToHtml()` with dark header, date/recipient block, justified body, sign-off with teal accent
- **Visual iteration pipeline** — `scripts/render-cv-preview.js` with `--sample` and `--cl` flags for zero-cost template iteration
- **Skill cluster expansion** — new clusters (RAG, MLOps, vector databases, embeddings, deep learning, prompt engineering, semantic search) + expanded existing clusters (LLM, Docker, Kubernetes, NLP, TensorFlow, scikit-learn, SQL, Pandas)
- **Cluster-based scoring** — `getCanonical()` wired into `computeMatchScore()` and `renderTrends()` for semantic skill matching
- **Acronym-aware title-casing** — known acronyms (AI, ML, SQL, etc.) stay uppercase in skill gap display
- **"AI" added to default profile** — fixes gap analysis showing AI as missing despite having related skills

### Fixed
- Profile name display: `coverLetterToHtml` now checks both `profile.name` and `profile.fullName`
- Language dot rendering from plain text CV sections via regex parser
- Cover letter sign-off no longer duplicates candidate name

---

## [Unreleased - prior]

### Added
- **GoWork scraper** (`scrapers/gowork-jobs.js`) — 8th portal, uses DuckDuckGo site-search + Firecrawl
- **Job shape validator** — rejects malformed jobs before dedup
- **Dedup telemetry** — per-run stats in console and `data/runs.json`
- **Skill enrichment** — opt-in detail-page fetching via Firecrawl for thin-skill sources
- **Per-page error isolation** — scrapers catch per-page failures without aborting
- **Atomic JSON writes** (`lib/atomic-write.js`) — write-to-tmp-then-rename
- **Puppeteer shared helpers** (`lib/browser.js`)
- **CV template module** (`lib/cv-templates.js`)
- **Empty-state filter breadcrumb** — active filter chips with "Clear all"
- **Filter persistence** — saved to localStorage
- **Analytics module** (`js/analytics.js`)
- **Login/Capture session UI** — per-portal login flow with countdown timer
- **Test (Verify) button** — portal session validity check

### Changed
- Verify endpoint uses temporary headless browser
- Single `getFiltered()` call per render pass
- Server binds to `127.0.0.1` only
- All scrapers populate `expiresAt`
- Dedup backfills `expiresAt` from incoming jobs

### Removed
- `app.js` — deleted 4,055-line dead monolith

### Fixed
- Indeed parser (`coerceText` + per-job try/catch)
- Indeed `expiresAt` synthesized from `pubDate`
- Atomic write `.tmp` cleanup
- Timer memory leaks in credential verify/login
- Null safety in countdown timer
- justjoin.it/rocketjobs `expiresAt` field name
- nofluffjobs expiry synthesis
- Rate-limits test race condition

---

## [0.9.0] - 2026-04-11

### Added
- **Auto-apply pipeline** — queue management, CV generation, PDF rendering, cover letter, login, form fill, submit; `dryRun` and `testMode` flags
- **CV send button** — one-click apply from job detail modal
- **Feature-tester agent** — Puppeteer browser tests and HTTP checks
- **Credential UI** — Auto Apply Settings modal with per-portal fields, AES-256-GCM encryption
- **Cookie-based authentication** — manual login, cookie capture, 72h session expiry, persistent browser profiles

## [0.8.0] - 2026-04-09

### Added
- **Multi-agent CV generation** (`agents/cv-team.js`) — generator, critic, editor loop
- **Rule-based CV validator** (`agents/validator.js`) — forbidden phrases, word counts, solo-dev signals
- **CV batch testing** (`scripts/cv-batch-test.js`) — automated quality scoring with baselines

### Fixed
- Batch count capped at 20 with inter-job delays
- Persistent violations block in CV generation prompt
- Collaboration inflation rule for solo-dev checks

## [0.7.0] - 2026-04-08

### Fixed
- LinkedIn external apply detection
- Pracuj.pl Cloudflare bypass
- Credential-less portal support (bulldogjob)

## [0.6.0] - 2026-04-04

### Added
- Skill proficiency levels in job matching
- Auto-apply pipeline foundation
- Agent team system (`.claude/agents/`)

## [0.5.0] - 2026-04-03

### Added
- README with features, setup, API reference
- Profile filters, kanban board view
- Skill gap analysis, job trends, alerts
- Mobile responsive layout

## [0.4.0] - 2026-04-03

### Added
- Semantic job classification
- Dark/light theme UI overhaul
- User search keywords

## [0.3.0] - 2026-03-31

### Fixed
- GoWork rating coverage with multi-query DuckDuckGo fallback

## [0.1.0] - 2026-03-22

### Added
- Initial release — Warsaw AI job dashboard
- 7 portal scrapers (LinkedIn, Pracuj.pl, JustJoin.it, RocketJobs, NoFluffJobs, Indeed, BulldogJob)
- Job dedup with richness scoring
- Salary estimation and normalization
- Express API with SSE real-time progress
- File-based JSON storage
