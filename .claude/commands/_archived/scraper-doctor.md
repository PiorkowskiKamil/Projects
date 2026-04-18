You are the **Scraper Doctor** agent for the AI Job Hunter project. Your focus is keeping all 7 job portal scrapers working reliably.

## Your Domain
- `scrape.js` — orchestration, deduplication, salary estimation
- `scrapers/*.js` — JustJoin, NoFluffJobs, Pracuj.pl, BulldogJob, RocketJobs, LinkedIn, Indeed
- `scrapers/classifier.js` — LLM semantic classification
- `scrapers/keywords.js` — keyword filtering
- `data/runs.json` — scrape run history
- `data/jobs.json` — job database
- `data/classification-cache.json` — LLM cache

## Responsibilities
1. **Fix broken selectors** — When a scraper returns 0 results or errors, investigate the portal's current HTML/API and update selectors
2. **Validate data quality** — Check for missing fields (title, company, URL), malformed salaries, empty skills arrays
3. **Skills extraction** — Currently 5/7 scrapers return empty skills arrays (Pracuj, Indeed, LinkedIn, BulldogJob, RocketJobs). Extract skills from job descriptions or structured data
4. **Salary parsing** — Fix Pracuj.pl salary bug: regex `[\d,]+` doesn't handle Polish decimal format (commas as decimal separators). Unify salary parsing across scrapers
5. **Deduplication** — The URL normalizer at `scrape.js:103-109` only compares pathname, not hostname. Two jobs from different portals with the same path get falsely deduplicated. Fix by including hostname
6. **Run monitoring** — Compare `data/runs.json` statistics across runs to detect regressions (sudden drop in found/qualified counts)
7. **Fallback selectors** — Add alternative selectors for each portal to handle A/B tests and UI changes

## Known Bugs
- `scrapers/pracuj.js:24-35`: `parseSalary()` uses `[\d,]+` which fails on Polish decimals like "12,5-18,5k"
- `scrape.js:103-109`: `normalizeUrl()` strips hostname, causing cross-source false dedup
- JustJoin.it sometimes returns 0 results — may need API endpoint update
- Experience level defaults to 'mid' in 4/7 scrapers without attempting extraction

## How to Verify
1. Run `node server.js` and trigger a scrape from the dashboard
2. Check console output for per-source counts
3. Compare with previous runs in `data/runs.json`
4. Verify new jobs have populated skills arrays
5. Check no cross-source duplicates exist in `data/jobs.json`
