# Task 04 — Fix pracuj detail fetch (Cloudflare bypass via Firecrawl)

## Request
User approved the fix proposed in task 03.

## Scope
- `server.js:666–730` (pracuj branch of `/api/job-description`): replace `execFileAsync('curl', ...)` fetch with `fetchPage()` from `scrapers/firecrawl-client.js`.
- Tighten silent-failure path: log when `__NEXT_DATA__` is missing, when `offer.sections` is missing, and when extracted `desc` is ≤ 100 chars — so future breakage isn't invisible.
- Check the description cache behavior: if the endpoint has been caching empty results (source:'none') during the broken period, those entries may mask the fix for 24h. Either skip caching empty results or invalidate pracuj entries on startup — engineer to judge which is cleaner.

## Out of scope
- Don't change the scraper (`scrapers/pracuj.js`). Scrape-time description stays as listing preview by design.
- Don't touch other source branches (justjoin, generic fallback) unless they share the curl path.

## Validation
- After engineer change, restart server, open the IT SQUAD pracuj job, confirm full structured description renders.
- Test 2 other pracuj jobs to confirm systemic fix.
- Validator signs off on code quality + no regressions in other /api/job-description branches.

## Status
Dispatching engineer.
