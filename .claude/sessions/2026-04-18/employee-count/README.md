# Employee_Count team

## Goal
Investigate and implement enrichment of scraped job entries with the hiring company's employee count (or headcount range).

## Why this matters
Match-scoring currently ignores company size. A 15-person startup vs. a 50,000-person corporate is a very different application decision for the user. Adding headcount to `job.company` enables better filtering / ranking / CV tailoring.

## Team roster
- **ops-researcher** — catalogues + tests data sources, reports on reliability / coverage / cost / legal risk
- **engineer** — implements the chosen source(s) in a scraper-aware way
- **validator** — sign-off on diff + functional test

## Phase plan
1. **Phase 1 — research (ops-researcher).** Test 6 candidate sources against 5 Warsaw AI/ML companies from `data/jobs.json`. Report per-source: coverage, accuracy, rate limit, legal risk, implementation cost.
2. **Phase 2 — design (engineer + ops-researcher).** Given phase 1, pick primary source + fallback chain. Decide storage (new field on `job.company`? new `data/company-cache.json`?).
3. **Phase 3 — implement (engineer).** Wire it into the scraper / enrichment pipeline. Cache results (employee counts don't change often).
4. **Phase 4 — sign-off (validator).** Verify 10 real companies get sensible data, no regressions.

## Candidate sources (ranked cheap-first)
1. Portal company pages — nofluff, pracuj, bulldogjob, justjoin (already have scraping stack)
2. GoWork company pages (already scraping for ratings)
3. LinkedIn company page (needs Firecrawl, ToS grey)
4. Free enrichment APIs — Clearbit free, Hunter.io free, Apollo free
5. Polish gov registries — KRS, CEIDG
6. Manual / null fallback

## Artifacts
- `transcript.md` — running discussion
- `research-findings.md` — phase 1 output by ops-researcher
- `design.md` — phase 2 proposal
- `STATE.md` — current phase + unresolved questions
