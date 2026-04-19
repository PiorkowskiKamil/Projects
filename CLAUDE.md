# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

# AI Job Hunter

AI-powered job aggregation dashboard for Warsaw AI/ML roles. Scrapes 8 Polish job portals, scores matches against user profile, and manages application pipeline.

## Architecture
- **Backend**: Node.js + Express (`server.js`, ~2,500 lines), binds to `127.0.0.1` only
- **Frontend**: Vanilla JS modularized into `js/` (14 files, ~4,400 lines total), no frameworks
- **Scraping**: Puppeteer + Cheerio + Firecrawl + direct API calls (`scrapers/`)
- **AI**: Anthropic Claude SDK — Haiku for classification, Sonnet for generation
- **Storage**: File-based JSON in `data/`
- **Automation**: Puppeteer-based auto-apply (`appliers/`) and profile sync (`editors/`)

## Key Files
```
server.js              Express API, AI endpoints, credential vault
scrape.js              Scrape orchestration, dedup, salary estimation
js/                    Client-side modules (utils, state, scoring, profile, filters, rendering, modal, ai, actions, notifications, scrape, autoapply, analytics, init)
index.html             UI structure
styles.css             Dark/light theme, responsive layout
scrapers/*.js          8 portal scrapers + classifier + keyword/skill extractors + firecrawl client
appliers/base.js       Auto-apply base class (human-like automation)
appliers/orchestrator.js  Queue management, rate limiting
editors/base-editor.js Profile editor base class
data/jobs.json         Job database
data/runs.json         Scrape run history
```

## Commands
```bash
node server.js          # Start server on localhost:3000
npm run dev             # Start with --watch (auto-restart)
npm run scrape          # Run scrape cycle once
npm run backup          # Snapshot data files (json + credentials.enc) to backups/<timestamp>/, keeps 14 newest
npm test                # Run full test suite (22 suites, ~600 tests, maxWorkers:50%)
npm test -- --testPathPattern=scoring   # Run a single test file by name
npm run test:quality                    # Run CV batch quality gate (5 jobs, lang=en)
npm run test:quality:update-baseline    # Run quality gate and save new baseline
```

Tests run with `maxWorkers: '50%'`. Circuit breaker tests use a temp file, so parallel execution is safe.

## CV Generation Pipeline

The `agents/` directory contains a multi-agent CV generation system invoked via `runCVTeam()` in `agents/cv-team.js`:

```
agents/cv-team.js          Orchestrator — runs generator → critic → editor loop
agents/generator-agent.js  Generates tailored CV text from profile + job
agents/critic-agent.js     Scores CV and returns structured improvement notes
agents/editor-agent.js     Applies critic fixes and returns revised CV
agents/validator.js        Rule-based pre-flight checker (forbidden phrases, word counts, etc.)
CV_Generation.md           Human-readable generation rules read by generator/critic at runtime
```

**Flow:** `runCVTeam({ anthropic, profile, job, language, maxIterations, model })` → calls generator → validator → critic → editor (up to `maxIterations` rounds) → returns `{ cvText, finalScore, ratings, filenameSuggestion }`.

The validator in `agents/validator.js` is a synchronous pre-filter — it runs before the LLM critic and catches rule violations (forbidden phrases, bullet word count, solo-developer signals, collaboration inflation). Violations are returned as structured data and fed back into the next generation round.

`scripts/cv-batch-test.js` drives batch quality testing: reads jobs from `data/mock-jobs.json`, runs `runCVTeam()` for each, prints a score table with per-category thresholds, and optionally saves a baseline to `data/cv-quality-baseline.json`.

## Conventions
- Vanilla JavaScript — no TypeScript, no frontend frameworks
- File-based JSON storage — no database
- All scrapers follow the same pattern: export async function, return array of job objects
- Human-like delays in automation (50-150ms typing, 500-2000ms between actions)
- SSE for real-time progress (scraping, applying)
- Error handling: try-catch with graceful degradation, never crash the server

## Debugging Discipline — Screenshot Every Failure

Every failure in an applier or external-filler **must** leave a visual + DOM artifact. No exceptions. Throwing an `ApplyError` without a screenshot is a bug.

### Rules

1. **Every `throw new ApplyError(...)` in `appliers/*.js` takes a screenshot first.** The `ApplyError` constructor takes a `screenshot` field — populate it via `await this.screenshotOnError(page, '<stage>-<reason>')` (from `BaseApplier`) before throwing. Never throw without one.
2. **On any ambiguous decision** (e.g. "Could not find Submit button", "Button disabled", "Unexpected page state"), **also dump the relevant DOM region** — not just a screenshot. Minimum artifacts per failure:
   - `data/errors/<portal>-<stage>-<jobId>-<ts>.png` — visual snapshot
   - `data/errors/<portal>-<stage>-<jobId>-<ts>.html` — `outerHTML` of the modal/form container (not the full page — keeps files small)
   - `data/errors/<portal>-<stage>-<jobId>-<ts>.json` — structured diagnostic: every `<button>`, `<input>`, `<select>` in the active region with its text, aria-label, name, id, type, disabled state, visible state
3. **When an applier's text-matching search fails** (e.g. `btns.find(...)` returns undefined), do not silently throw "not found" — first dump **all** candidate elements so future debugging is evidence-based, not speculation. This was the root cause of the 2026-04-18 pracuj step-2 failure: we had the error text but zero DOM evidence, which led to guesswork.
4. **`base.js:captureError()` already exists** but only fires for *unhandled* errors. Extend or complement with a `screenshotOnError()` that's called explicitly at every `ApplyError` throw site. Cover `ApplyError` too.
5. **Happy-path confirmations also get a screenshot** — `submitted_external` and any success path saves a post-submit screenshot so we can verify real submissions later (needed because pracuj's "Aplikacja została wysłana" can be faked by intermediate pages).
6. **Before writing a fix for a failure you haven't visually confirmed, stop and reproduce with instrumentation.** Speculation-driven fixes waste API budget and produce false-success regressions. Principle: *evidence before code*.

## Application Defaults
- **Salary expectation** — whenever an application form asks for preferred earnings, use the **lower bound of the job's listed salary range** (e.g. job says `18,000–21,000 PLN` → answer `18,000 PLN`). If the job has no range, fall back to `profile.minSalary`. Never exceed the listing's lower bound unasked.
- **Start date / availability** — always answer **immediately / today's date**. If the form takes free text, write `od zaraz` (PL) or `Immediately` (EN). If it takes a date picker (`YYYY/MM/DD`), fill **today's date** in that format.
- **"Tell us more about yourself" / free-text intro field** — paste the **opening paragraph of the tailored cover letter** for that job (first paragraph only, not the whole letter). If no cover letter exists yet, generate one and use its opener.
- **Location / relocation** — Kamil will **never** relocate outside Warsaw. Remote is fine. Hybrid is fine only if the office is in Warsaw. Never write "comfortable working onsite in `<non-Warsaw city>`" (or similar) in any CV, cover letter, or form. Before generating artifacts for an onsite job outside Warsaw, flag the mismatch — those jobs are effectively off-limits. Acceptable phrasings: "open to remote work" / "based in Warsaw, open to remote or Warsaw-based hybrid".

## Agent Teams

This project uses **Claude Code Agent Teams** (`CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS: 1` is enabled). There is a **single permanent team** — `ai-job-hunter` — defined in `.claude/team.md`. The main Claude session is the orchestrator; it dispatches work to teammates and never does domain work itself. Use the team for any bug hunt, QA sweep, feature build, or regression investigation.

### Required Claude Code settings

Agent Teams needs the experimental flag and `tmuxSplitPanes` for native per-teammate pane visibility. Configure `~/.claude/settings.json`:

```bash
cat > ~/.claude/settings.json << 'EOF'
{
  "env": {
    "CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS": "1"
  },
  "preferences": {
    "tmuxSplitPanes": true
  }
}
EOF
```

With `tmuxSplitPanes: true`, teammates spawned via `TeamCreate` + `Agent({team_name})` auto-split into tmux panes and participate in native `SendMessage` routing — cross-teammate cooperation and per-pane visibility together, no orchestrator relay needed.

### Permanent Roster (all 3)

| Name | Agent definition | Owns |
|---|---|---|
| `engineer` | `.claude/agents/engineer.md` | All source code — `js/`, `server.js`, `scrapers/`, `appliers/`, `editors/`, `agents/`, `cv-template/`, `tests/`, `index.html`, `styles.css` |
| `validator` | `.claude/agents/validator.md` | Read-only everywhere. Audits every change — functional tests + code review + AI slop catch |
| `ops-researcher` | `.claude/agents/ops-researcher.md` | `.env*`, `.gitignore`, `package.json`, `CLAUDE.md`, `.claude/`, data governance. Also the team's web researcher |

All three have `WebFetch` and `WebSearch`. Engineer and ops-researcher have read/write on their own ownership; validator is read-only on project files.

The full spec — tmux layout, spawn procedure, dispatch rules — is in `.claude/team.md`. Older 8-agent and 6-agent rosters live archived in `.claude/agents/_archived/` as an audit trail.

### Validator Protocol

Nothing is "done" until **validator** signs off. When `engineer` or `ops-researcher` finishes, they send:

> "Implemented: [what was built]. Files: [paths]. Test: [what to verify]."

Validator runs (in order): diff review → functional test → regression suite → AI slop audit. Pass message goes to the teammate AND the orchestrator. Fail message goes to the teammate with specifics; orchestrator is not told until re-test passes.

### When to dispatch the team vs. work solo

- **Dispatch** when the task needs code changes, config/ops work, quality review, or the user reports unexpected behaviour.
- **Work solo** for single-file trivial edits, research questions, planning, or conversation.

### How to route a task

1. **Identify ownership.** Source code → `engineer`. Config / deps / docs / research → `ops-researcher`. Every change → `validator` must pass.
2. **Ensure the team is spawned.** If not, follow the spawn procedure in `.claude/team.md`.
3. **Dispatch single-teammate by default.** Parallel dispatch has failed under heavy tool-use (API timeouts/ECONNRESET). Max 2 parallel, tight scopes.
4. **Teammates must not edit files they don't own.** Cross-boundary changes happen via SendMessage between teammates.
5. **Validator verifies every task** before it is marked complete.
6. **Do not tear the team down** between tasks.

### Slash commands

Users can invoke agents directly via `/engineer`, `/validator`, `/ops-researcher`. These activate the agent as a focused skill in the current session (not as a team).

## Engineering Discipline

See `.claude/engineering.md` for full guidelines (Karpathy rules, debugging protocol, Rob Pike, AI slop cleanup, clarification flow, plan execution).

## Runtime Dependencies
```bash
colima start                                       # Start Docker VM (required for Firecrawl)
cd ~/code/firecrawl && docker compose up -d        # Start Firecrawl on localhost:3002
```
Firecrawl is used by `indeed.js`, `bulldogjob.js`, `pracuj.js` for JS-heavy/Cloudflare-protected pages.
`FIRECRAWL_URL` and `FIRECRAWL_KEY` are read from `.env` (defaults: `http://localhost:3002` / `fc-test`).

## CV Generation

### Local generation (default — no API key needed)

Built around a permanent bullet pool and fixed HTML templates. Two languages supported: EN and PL.

```
cv-template/
  template-engineering.html   Fixed template: Projects → Experience (dev/AI/automation roles)
  template-support.html       Fixed template: Experience → Projects (support/ops/CRM roles)
  generate.mjs                Injects bullet pool + config into template, renders PDF
  configs/<job>.json          Per-application config: bullet IDs, summary, skills, headline
```

**Bullet pool** (single source of truth for all CV content):
`~/code/PiorkowskiKamil/Rag Setup/vault/wiki/kamil-bullet-pool.json`

**To generate a CV:**
```bash
node cv-template/generate.mjs --config cv-template/configs/datafuze.json --lang en
node cv-template/generate.mjs --config cv-template/configs/datafuze.json --lang pl
```

PDF opens automatically in Preview. Output: `/tmp/Kamil_Piorkowski_<Job>_<LANG>.pdf`

**To add a new job application:** create `cv-template/configs/<job>.json` — select bullet IDs from the pool, write the 2-line summary in both languages, select skills.

### API generation (real applications only)

**API (real applications only)** — uses the multi-agent pipeline (`agents/cv-team.js`) with Anthropic Claude. Only use this when Kamil explicitly says he is applying to a company.
```bash
# Requires ANTHROPIC_API_KEY in .env
npm run test:quality    # batch test against mock jobs
```

Candidate profile lives in `data/profile.json`. The PDF source is always built from that file — never hallucinate or infer facts not present there.
Ground truth for CV content: `~/code/PiorkowskiKamil/Rag Setup/vault/wiki/kamil-piorkowski-profile.md` — read this before generating any CV. It contains verified facts, hard rules, and explicit "do not write" constraints. Overrides profile.json where they conflict.

## Known Issues
- Indeed/LinkedIn/Bulldogjob skills extraction is thin (snippet/card text only, no job body) — yields 0–3 skills per job
- Pracuj.pl salary parsing may not handle all Polish formats (day-rates, unusual decimal shapes) — collect failing examples before touching
- Indeed pages frequently hit Firecrawl `SCRAPE_TIMEOUT` (408) — bot detection on pl.indeed.com; not a code bug
- LinkedIn scraper footgun: `export { X } from '...'` re-exports X but does NOT make it available as a local variable — must also `import { X }`. Introduced in commit 864371d (audit refactor). Check any scraper that re-exports from `lib/salary-parser.js`.
- pracuj.pl sessions expire ~2 h from login. Each expiry triggers re-auth and, without CV caching, wastes a full CV+CL generation call (~$0.07 Haiku). Batch applications within a single 2 h window to avoid compounding costs.
