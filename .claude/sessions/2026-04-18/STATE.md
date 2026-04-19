# State — 2026-04-18

## Completed
- **Task 01 — Rescrape all jobs** → OK.
- **Task 02 — Remove highlight on company-name link** → PASS.
- **Task 03 — Diagnose short pracuj description** → Cloudflare 403.
- **Task 04 — Fix pracuj detail fetch via Firecrawl** → PASS.
- **Task 06 — Generate 1 CV per portal (local)** → 7/7 PDFs.
- **Task 07 — Fix 2-page CV layout (ADP + 7N)** → PASS.
- **Task 08 — CV pre-flight quality gate** → PASS.
- **Task 09 — Fixing_Descriptions team review** → 42 → 47 bullets, team torn down.
- **Task 10 — CV scoring overhaul** → extended tag weights + distinctive bonus + template spacing tightened.
- **Task 11 — Employee_Count team (company-size enrichment)** → PASS (validator signed off).
- **Commit** → `2d253d3` + pushed to `origin/main`. 20 commits landed.
- **Task 12 — COMPANY SIZE UI filter (phase 5)** → PASS (validator signed off).
  - `index.html` (+11 lines) — new filter-group between Employer Rating and Sort By
  - `js/filters.js` (+6 lines across 5 locations) — predicate, count, active-label, persist, restore
  - Functional browser test passed: all 5 buckets (big:161, small:139, very_small:141, medium:82, unknown:36) filter correctly, OR semantics work, cross-filter counts update.
  - 640/640 tests green.

## Data state
- `data/jobs.json` — 559 jobs, all populated with `companySize` + `companySizeSource` (backfill ran twice — server had overwritten first run, re-ran cleanly after killing server).
- `data/company-size-cache.json` — 275 unique companies cached (gitignored).
- Server running on :3000 with latest code (post-restart).

## Team status
`Employee_Count` team (ops-researcher, engineer, validator) still spawned and idle.

## Uncommitted (since commit 2d253d3)
- `index.html` (+11)
- `js/filters.js` (+6 across 5 locations)

## Optional follow-ups
- Shut down Employee_Count team (done with the arc)
- Commit + push task 12
- Surface `companySize` on individual job cards/modal (badge, not just filter)
- Bulldogjob GraphQL `employees` query discovery (~+15% coverage)
- Update enrichment to run opportunistically on already-scraped jobs so future scrapes can rely on the field from scrape-time

## Context
CLI 2.1.114 bug #49865 never triggered across 3 Agent Team lifecycles total.
