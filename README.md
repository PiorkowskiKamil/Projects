# AI Job Hunter — Warsaw

AI-powered job aggregation dashboard that scrapes 8 Polish job portals, scores matches against your profile, drafts CVs and cover letters with Claude, and optionally auto-applies on your behalf.

## Features

### Discovery
- **8 portal scrapers** run in parallel: JustJoin.it, NoFluffJobs, Pracuj.pl, BulldogJob, RocketJobs, LinkedIn, Indeed, plus GoWork for employer ratings.
- **Auto-scrape** every 30 minutes with dedup (URL, title+company, fuzzy overlap, semantic title synonyms).
- **Semantic classification** via Claude Haiku catches AI-adjacent roles keyword search misses.

### Scoring & filtering
- 70% skill fit + 30% GoWork rating, with CEFR language penalties, salary-floor filter, and company boost/block list.
- Red-flag detection in descriptions (unpaid, mandatory onsite).

### Dashboard (3 views)
- **Table** — sortable columns, inline skills, gradient score badges.
- **Card grid** — responsive layout.
- **Kanban** — drag-and-drop pipeline (New → Interested → Applied → Interview → Rejected).

### Application pipeline
- Status tracking, applied-at timestamps, stale-application alerts (no response in 14+ days).
- **Discord webhook** + browser desktop notifications for high-match jobs (80%+).

### AI-powered assistance
- **CV generation** — two modes: local (permanent bullet pool + fixed HTML templates, no API needed) and API (multi-agent generator → validator → critic → editor pipeline using Claude Sonnet).
- **Cover letters** — tailored per job via Claude.
- **Interview prep** — likely questions, talking points, questions to ask.
- **Profile import** — paste LinkedIn URL, paste CV text, or upload a PDF; Claude extracts structured fields.

### Auto-apply + profile sync
- **Auto-apply pipeline** — Puppeteer-driven form filling with human-like delays, captcha detection, and per-portal rate limits.
- **Profile sync** — push/pull your profile to/from each portal and upload a generated CV.
- **Credential vault** — portal passwords stored in `data/credentials.enc` (AES-256-GCM + PBKDF2), unlocked by `MASTER_PASSWORD` at server start.

## Setup

### Prerequisites
- **Node.js 20+** (ESM, `node:*` imports).
- **Colima + Docker** — required to run the local Firecrawl instance used by JS-heavy scrapers (Indeed, Bulldogjob, Pracuj).
- `npm` and `git`.

### Install

```bash
npm install
```

### Firecrawl (required)

```bash
colima start
cd ~/code/firecrawl && docker compose up -d     # brings up localhost:3002
```

See `FIRECRAWL_SETUP.md` in the repo for the full setup.

### Environment variables

Copy `.env.example` → `.env` and fill in what you need. Quick reference:

| Var | Required? | Purpose |
|---|---|---|
| `ANTHROPIC_API_KEY` | Optional | Enables AI features (classification, cover letters, API CV generation, interview prep, profile extraction). Without it, the 11 AI endpoints return HTTP 503 and the rest of the app works normally. |
| `MASTER_PASSWORD` | Only if using auto-apply | Decrypts `data/credentials.enc`. Set before storing portal passwords. |
| `FIRECRAWL_URL` | Optional | Defaults to `http://localhost:3002`. |
| `FIRECRAWL_KEY` | Optional | Defaults to `fc-test` (local). |
| `APP_BASE_URL` | Optional | Base URL auto-apply uses to reach the local API. Defaults to `http://localhost:3000`. |

## Running

```bash
node server.js             # serve dashboard on localhost:3000, auto-scrape every 30 min
npm run launch             # start the server if needed and open localhost:3000
npm run desktop            # run the Electron desktop app
npm run desktop:pack       # build an unpacked desktop app in dist-desktop/
npm run desktop:dist       # build a macOS .app/.dmg with the suitcase icon
npm run doctor             # check Node, env vars, data files, port 3000, and Firecrawl
npm run dev                # same with --watch auto-restart
npm run scrape             # one-shot scrape cycle
npm run backup             # snapshot data files to backups/<timestamp>/ (keeps 14 newest)
npm test                   # jest suite (22 suites, ~600 tests)
npm run test:quality       # CV quality gate — batch-generate CVs against mock jobs and score them
```

Open `http://localhost:3000`. First run triggers an immediate scrape if no data exists.

## Architecture

Node.js + Express backend (`server.js`, ~2,500 lines) binds to `127.0.0.1` and exposes the REST + SSE API. A vanilla-JS frontend (no frameworks; 14 files in `js/`) consumes it. Scraping uses Puppeteer + Cheerio + local Firecrawl + direct API calls where available. AI features call the Anthropic Claude SDK (Haiku for classification, Sonnet for generation). Storage is file-based JSON under `data/` — no database. Auto-apply uses Puppeteer with human-like delays and per-portal rate limits. The CV generation pipeline is multi-agent (generator → validator → critic → editor) with a rule-based pre-flight validator. Auto-scrape runs every 30 minutes via `setInterval`.

For the full architecture, conventions, and agent-team workflow, see **`CLAUDE.md`**.

## Project layout

```
js/            Frontend modules (utils, state, scoring, profile, filters, rendering, modal, ai, actions, notifications, scrape, autoapply, analytics, init)
server.js      Express API + AI endpoints + credential vault boot
scrape.js      Scrape orchestration + dedup + salary estimation
scrapers/      8 portal scrapers (JustJoin, NoFluffJobs, Pracuj, BulldogJob, RocketJobs, LinkedIn, Indeed, GoWork) + classifier + skill extractor + keywords + firecrawl client
appliers/      Puppeteer auto-apply base + orchestrator + per-portal appliers
editors/       Profile sync base + per-portal editors + sync orchestrator
agents/        Multi-agent CV generation (generator, critic, editor, cv-team, rule validator)
cv-template/   Local CV generation — fixed HTML templates + per-application configs, no API required
lib/           Shared helpers — credential vault (AES-256-GCM), atomic writes, logger, salary parser
scripts/       backup, cv-batch-test, render-cv-preview, ui-test-harness, dry-run tooling
tests/         jest suites
data/          Runtime JSON storage (gitignored where personal) — jobs, runs, ratings, caches, queue, profile, credentials
```

Authoritative endpoint reference: read `server.js` directly. Listing the full route table here rots quickly — there are currently ~57 endpoints across scraping, AI, auto-apply, profile sync, and admin surfaces.

## License

MIT
