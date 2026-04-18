# Task 06 — Generate 1 CV per portal (local pipeline)

## Request
User: "Generate a CV for a singular job from each job site."

## Parameters (confirmed)
1. Pipeline: **local** (`cv-template/generate.mjs` + bullet pool, no API)
2. Selection: **most recent job** per portal (by `postedDate` desc, tie-break `scrapedAt`)
3. Portals: **7 active** — justjoin, nofluff, pracuj, bulldogjob, rocketjobs, linkedin, indeed
4. Language: **EN only** (default — not specified by user, PL can follow if requested)

## Ground truth files
- Profile (always read first): `/Users/nagato98/code/PiorkowskiKamil/Rag Setup/vault/wiki/kamil-piorkowski-profile.md`
- Bullet pool (source of truth for bullets): `/Users/nagato98/code/PiorkowskiKamil/Rag Setup/vault/wiki/kamil-bullet-pool.json`
- Config schema example: `cv-template/configs/datafuze.json`
- Generator: `cv-template/generate.mjs`

## Scope
For each of 7 portals:
1. Pick the most recent job from `data/jobs.json` where `source === <portal>`.
2. Read its title + company + description + skills. If description is a short listing preview, use what's there (we're not gonna refetch per-job for this task).
3. Create `cv-template/configs/<portal-slug>.json` following the datafuze.json schema.
4. Run `node cv-template/generate.mjs --config cv-template/configs/<portal-slug>.json --lang en`.
5. PDF lands in `/tmp/Kamil_Piorkowski_<Job>_EN.pdf` — confirm file exists and has non-zero size.

## Out of scope
- No API pipeline (`runCVTeam`).
- No bullet editing — select from the existing pool only. If a job genuinely has no matching bullets, flag it rather than inventing.
- Don't overwrite `datafuze.json`.
- Don't re-run the scraper or refetch descriptions.

## Status
Dispatching cv-specialist.
