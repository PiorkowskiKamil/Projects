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
- **Task 10 — Regenerate CVs + scoring overhaul** → weight table extended, distinctive flag (+40) added, template spacing tightened. All 7 CVs 1-page, rare bullets surfacing.
- **Task 11 — Employee_Count team (company-size enrichment)** → PASS (validator signed off).
  - New `lib/company-size.js` with normalization + bucket mapping + cascade orchestrator.
  - Schema: `companySize` ∈ `very_small | small | medium | big | unknown` (4 buckets + unknown, `huge` dropped per user).
  - Cascade: JJ HTML (via Firecrawl, cached) → NFJ detail → Indeed CMP (via Firecrawl, cached) → suffix (S.A.) → GoWork reviewCount → unknown.
  - GoWork thresholds: null=unknown, <30=very_small, 30-99=small, 100-199=medium, ≥200=big.
  - Coverage on smoke test: ~25/25 with good spread (big:10, medium:4, small:6, very_small:5), sources mostly gowork + justjoin.
  - Cache: `data/company-size-cache.json`, 30d TTL, keyed by normalised company name.
  - Files changed: `lib/company-size.js` (new), `scrapers/nofluffjobs.js` (+3 lines), `scrape.js` (+5 lines). Design notes in `.claude/sessions/2026-04-18/employee-count/design.md`.

## Team status
`Employee_Count` team (ops-researcher, engineer, validator) still spawned and idle. Can be shut down now or kept for follow-ups (e.g., UI surfacing of `companySize`, Bulldogjob GraphQL `employees` discovery, next-scrape backfill verification).

## Uncommitted changes (since commit 08181b1)
- `cv-template/generate.mjs` — weight table rewrite, distinctive scoring bonus
- `cv-template/configs/*.json` — jdKeyword expansion + threshold 50
- `cv-template/template-{engineering,support}.html` — tightened spacing
- bullet pool (`~/code/PiorkowskiKamil/Rag Setup/vault/wiki/kamil-bullet-pool.json`) — distinctive flags on 13 bullets, plus all the bullet pool edits from task 09
- `lib/company-size.js` (new)
- `scrapers/nofluffjobs.js` (+3 lines)
- `scrape.js` (+5 lines)
- `data/company-size-cache.json` (new)
- `.claude/sessions/2026-04-18/{fixing-descriptions,employee-count}/` — new session folders

## Optional follow-ups
- Surface `companySize` in the frontend (filter + display)
- Run next scrape to populate `companySize` across all 700+ jobs
- Bulldogjob GraphQL `employees` query discovery (~+15% coverage)
- Commit + push the new work

## Context
CLI 2.1.114 bug #49865 never triggered across two Agent Team lifecycles. Session folder safety net preserved but unused.
