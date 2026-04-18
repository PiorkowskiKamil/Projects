# Task 03 — Diagnose short pracuj description

## Request
User saw a pracuj job in the UI (Architektka / Architekt Rozwiązań AI / GenAI @ IT SQUAD, Gdańsk) showing only the short listing preview (~250 chars with trailing "...") instead of the full detail description. Asked what's causing it.

## Hypothesis (from code read)
Pracuj scraper stores only listing preview (`desc.slice(0, 500)` in `scrapers/pracuj.js:133`). Full description is fetched on modal open via `/api/job-description` (`js/modal.js:16`). In `server.js:660–726`, the detail fetch:
- curls the offer URL
- parses `__NEXT_DATA__`
- walks `offer.sections` → HTML
- rejects any result shorter than 100 chars (line 714)

Three likely failure modes for this specific listing:
1. curl failed (timeout/403/cloudflare)
2. `offer.sections` missing (agency/ATS variant)
3. Sections present but total HTML ≤ 100 chars

## Scope
- Diagnostic only. NO code changes. Report which failure mode is hitting this job, and whether it's systemic (all pracuj jobs) or listing-specific.
- If systemic, user will decide fix scope next turn.

## Status
Dispatching engineer.
