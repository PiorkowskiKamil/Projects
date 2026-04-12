# Changelog

All notable changes to AI Job Hunter are documented here.

## [Unreleased]

### Added
- **GoWork scraper** (`scrapers/gowork-jobs.js`) — 8th portal, uses DuckDuckGo site-search to bypass bot detection, enriches via Firecrawl
- **Job shape validator** — rejects malformed jobs (missing title/url/source) before dedup in `scrape.js`
- **Dedup telemetry** — logs per-run stats (new/merged/skipped/backfilled) to console and `data/runs.json`
- **Skill enrichment** — opt-in detail-page fetching via Firecrawl for thin-skill sources (Indeed/LinkedIn/Bulldogjob); enable with `ENRICH_SKILLS=true`
- **Per-page error isolation** — all scrapers now catch and log per-page/per-job failures without aborting the run
- **Atomic JSON writes** (`lib/atomic-write.js`) — write-to-tmp-then-rename prevents data corruption on crash
- **Puppeteer shared helpers** (`lib/browser.js`) — consolidated launch configs, user-agent, stealth setup
- **CV template module** (`lib/cv-templates.js`) — extracted ~650 lines of prompt builders, parsers, and HTML rendering from `server.js`
- **Empty-state filter breadcrumb** — shows active filter chips with "Clear all" when no jobs match
- **Filter persistence** — filter state saved to localStorage, restored on page reload
- **Analytics module** (`js/analytics.js`) — extracted ~480 lines of chart/stats code from `rendering.js`
- **Login/Capture session UI** — session-row HTML for all 7 portals with Login/Done buttons, 5-minute countdown timer
- **Test (Verify) button** — `verifyCredential()` checks portal session validity via `/api/credentials/:portal/verify`

### Changed
- **Verify endpoint** — uses temporary headless browser instead of shared `getBrowserForPortal()`, closes after check; removes false-negative home-URL comparison
- **Render pipeline** — single `getFiltered()` call per render pass instead of multiple redundant calls
- **Test parallelism** — `jest.config.js` changed from `maxWorkers: 1` to `maxWorkers: '50%'` after fixing rate-limits.json test isolation
- **Server binding** — `server.js` binds to `127.0.0.1` only (was `0.0.0.0`), closing LAN exposure
- **expiresAt coverage** — all scrapers now populate expiry dates; Indeed/LinkedIn/Bulldogjob synthesize from posted date + 30 days
- **Dedup merge** — backfills `expiresAt` from incoming jobs even when the existing job wins on richness score

### Removed
- **`app.js`** — deleted 4,055-line dead monolith; frontend was already modularized into `js/` (13 files)

### Fixed
- **Indeed parser** — `coerceText` helper + per-job try/catch in mosaic parse loop (was crashing on malformed cards)
- **Indeed expiresAt** — was always null (referenced non-existent `expirationDate` field); now synthesized from `pubDate`
- **Atomic write cleanup** — orphaned `.tmp` files cleaned up on write failure; parent directory created if missing
- **Timer memory leaks** — `verifyCredential()` clears previous timeout on re-click; `startPortalLogin()` clears existing countdown before creating new one
- **Null safety** — guarded `row.dataset` access in countdown timer assignment
- **Test button display** — increased fail/error display from 4s to 15s so users can read the result
- **justjoin.it/rocketjobs** — fixed `expiresAt` field name (was `expiresAt`, API returns `expiredAt`)
- **nofluffjobs** — synthesized expiry from `(renewed || posted) + 30d`
- **Rate-limits test race** — test now uses per-process temp file, no longer requires serial execution

---

## [0.9.0] - 2026-04-11

### Added
- **Auto-apply pipeline** — queue management, CV generation (Anthropic), PDF rendering (Puppeteer), cover letter, login (cookies), form fill, submit; with `dryRun` and `testMode` flags
- **CV send button** — one-click apply from job detail modal
- **Feature-tester agent** — automated verification via Puppeteer browser tests and HTTP checks
- **Credential UI** — Auto Apply Settings modal with per-portal email/password fields, encrypted storage (AES-256-GCM)
- **Cookie-based authentication** — manual login via visible browser, cookie capture, 72h session expiry, persistent browser profiles

## [0.8.0] - 2026-04-09

### Added
- **Multi-agent CV generation** (`agents/cv-team.js`) — generator, critic, editor loop with configurable iterations
- **Rule-based CV validator** (`agents/validator.js`) — forbidden phrases, word counts, solo-developer signals, collaboration inflation
- **CV batch testing** (`scripts/cv-batch-test.js`) — automated quality scoring with per-category thresholds and baseline tracking

### Fixed
- Batch count capped at 20 with inter-job delays for rate limiting
- Persistent violations block in CV generation prompt
- Collaboration inflation rule for solo-dev checks

## [0.7.0] - 2026-04-08

### Fixed
- LinkedIn external apply detection
- Pracuj.pl Cloudflare bypass for login flow
- Credential-less portal support (bulldogjob)

## [0.6.0] - 2026-04-04

### Added
- Skill proficiency levels in job matching
- Auto-apply pipeline foundation
- Agent team system (`.claude/agents/`) with file ownership and coordination rules

### Fixed
- Multiple scraper fixes across portals

## [0.5.0] - 2026-04-03

### Added
- Comprehensive README with features, setup, and API reference
- Profile-based filters, kanban board view
- Skill gap analysis, job trends, alerts
- Mobile responsive layout

## [0.4.0] - 2026-04-03

### Added
- Semantic job classification (AI/ML relevance scoring)
- UI overhaul with dark/light theme
- User search keywords configuration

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
