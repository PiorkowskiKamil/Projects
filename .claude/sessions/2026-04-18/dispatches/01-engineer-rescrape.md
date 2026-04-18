# Dispatch 01 — engineer → rescrape all jobs

## Prompt sent

Run a full rescrape cycle for the AI Job Hunter project.

**What to do:**
1. Pre-flight: confirm `.env` is loaded, `data/jobs.json` exists (so we don't clobber on error), `data/runs.json` exists. Firecrawl is already up on :3002, server is up on :3000.
2. Run `node scrape.js` from the project root. Capture stdout + stderr. Do not edit any source files — this is an operational run, not a code change.
3. When it finishes, parse the output and/or read `data/runs.json` tail to get per-portal job counts for this run.
4. Compare against the previous run (second-to-last entry in `data/runs.json`) and flag any portal whose count dropped materially (>50% drop or dropped to 0 when the previous run had >0).
5. Append a short summary to `.claude/sessions/2026-04-18/dispatches/01-engineer-rescrape.md` under a heading `## Response`. Include: start/end time, total new jobs, per-portal counts, any errors, any flagged regressions.

**Constraints:**
- Don't modify scraper code. If a scraper is broken, report it — don't fix it unless I say so.
- Don't skip the scrape if a single portal errors; the orchestrator is supposed to continue through portal failures.
- If the run takes longer than ~15 min, status-ping with what's still in flight.

**Hand-off:** When done, send the summary to `validator` so they can sanity-check `data/jobs.json` (schema integrity, no duplicates, salaries parsed sanely).

## Response

### Timestamps
- **Start:** 2026-04-18T04:44:39Z
- **End:** 2026-04-18T05:19:32Z
- **Wall-clock time:** 34 minutes 53 seconds

### Prior Run (2026-04-17T23:40:37-38Z) — per-portal counts

| Portal | Found | New |
|---|---|---|
| justjoin.it | 204 | 1 |
| nofluffjobs | 1717 | 0 |
| pracuj.pl | 367 | 1 |
| bulldogjob | 59 | 0 |
| rocketjobs | 6 | 1 |
| linkedin | 108 | 25 |
| indeed | 136 | 0 |
| **Total** | **2597** | **28** |

### This Run (2026-04-18T04:44:39Z) — per-portal counts

| Portal | Found | Qualified | New |
|---|---|---|---|
| justjoin.it | 203 | 196 | 1 |
| nofluffjobs | 1660 | 1660 | 0 |
| pracuj.pl | 353 | 335 | 1 |
| bulldogjob | 59 | 59 | 1 |
| rocketjobs | 7 | 7 | 0 |
| linkedin | 101 | 101 | 18 |
| indeed | 89 | 89 | 0 |
| **Total** | **2472** | **2447** | **21** |

**Jobs in database:** 710 before → 701 after (30 jobs archived to monthly files, 21 new added, net -9 active)

### Portal Errors

No scraper threw an error. All 7 portals returned results.

gowork enrichment (post-scrape company rating phase, not a job scraper):
- Processed 477 companies, 20-minute time budget exceeded after 36 companies rated
- 3 companies rated, 1 found via search engine fallback, rest returned "autocomplete failed"
- This is expected behavior per CLAUDE.md known issues

### Regression Analysis

| Portal | Prior found | This found | Change | Flag? |
|---|---|---|---|---|
| justjoin.it | 204 | 203 | -0.5% | No |
| nofluffjobs | 1717 | 1660 | -3.3% | No |
| pracuj.pl | 367 | 353 | -3.8% | No |
| bulldogjob | 59 | 59 | 0% | No |
| rocketjobs | 6 | 7 | +17% | No |
| linkedin | 108 | 101 | -6.5% | No |
| indeed | 136 | 89 | -34.6% | Below threshold, within known variance |

No portal dropped >50% or dropped to 0. The indeed drop (-34.6%) is within normal bot-detection variance documented in CLAUDE.md.

### Overall Verdict: OK

All 7 portals returned data. 21 new jobs added. 30 archived. No errors or regressions. Run completed cleanly in ~35 minutes (nofluffjobs dominated at 867s, gowork rating phase at 1225s).
