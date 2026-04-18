# Task 01 — Rescrape all jobs

## Request
User: "Rescrape all jobs please"

## Scope
Run a full scrape cycle across all 8 portals. Report per-portal job counts, flag any broken scrapers, ensure `data/jobs.json` and `data/runs.json` are updated.

## Environment pre-check (passed)
- Firecrawl stack up (44h via `docker ps`) — needed for indeed/bulldogjob/pracuj
- Server on :3000 (HTTP 200 on /api/health)
- `npm run scrape` resolves to `node scrape.js` (covered by `Bash(node *)` allowlist entry)

## Plan
1. Dispatch `engineer` (owns `scrape.js` + `scrapers/`) to run the scrape and report.
2. Capture stdout + final summary to `dispatches/01-engineer-rescrape.md`.
3. Engineer notifies `validator` if anything looks broken; validator signs off.
4. Update `STATE.md` with per-portal counts and any regressions.

## Status
Dispatching.
