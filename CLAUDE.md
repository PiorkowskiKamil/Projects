# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

# AI Job Hunter

AI-powered job aggregation dashboard for Warsaw AI/ML roles. Scrapes 7 Polish job portals, scores matches against user profile, and manages application pipeline.

## Architecture
- **Backend**: Node.js + Express (`server.js`, ~3,300 lines), binds to `127.0.0.1` only
- **Frontend**: Vanilla JS modularized into `js/` (13 files, ~4,000 lines total), no frameworks
- **Scraping**: Puppeteer + Cheerio + direct API calls (`scrapers/`)
- **AI**: Anthropic Claude SDK — Haiku for classification, Sonnet for generation
- **Storage**: File-based JSON in `data/`
- **Automation**: Puppeteer-based auto-apply (`appliers/`) and profile sync (`editors/`)

## Key Files
```
server.js              Express API, AI endpoints, credential vault
scrape.js              Scrape orchestration, dedup, salary estimation
js/                    Client-side modules (utils, state, scoring, profile, filters, rendering, modal, ai, actions, notifications, scrape, autoapply, init)
index.html             UI structure
styles.css             Dark/light theme, responsive layout
scrapers/*.js          7 portal scrapers + classifier + keywords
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
npm run backup          # Snapshot data/*.json to backups/<timestamp>/
npm test                # Run full test suite (19 tests, runs serially — maxWorkers:1)
npm test -- --testPathPattern=scoring   # Run a single test file by name
npm run test:quality                    # Run CV batch quality gate (5 jobs, lang=en)
npm run test:quality:update-baseline    # Run quality gate and save new baseline
```

Tests run serially (`maxWorkers: 1`) because `orchestrator-circuit.test.js` reads/writes `data/rate-limits.json`. Do not set `--runInBand` separately; it is already enforced.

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

## Agent Teams

This project uses **Claude Code Agent Teams** (`CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS: 1` is enabled). When a task is non-trivial or spans multiple domains, create a team instead of handling everything in the main session.

### Permanent Team — Always Present

Every feature team **must** include these three members:

| Agent | Definition | Owns |
|---|---|---|
| `frontend-architect` | `.claude/agents/frontend-architect.md` | `js/`, `index.html`, `styles.css` |
| `backend-engineer` | `.claude/agents/backend-engineer.md` | `server.js`, `appliers/orchestrator.js` |
| `feature-tester` | `.claude/agents/feature-tester.md` | `scripts/ui-test-harness.js` (read-only on all else) |

Nothing is "done" until **feature-tester** confirms it. Teammates signal the tester when they complete each task.

### Feature-Tester Protocol

When a teammate finishes implementing something, they send:
> "Implemented: [what was built]. Test: [what to verify]."

The tester picks the right strategy automatically:

| What changed | Test strategy |
|---|---|
| UI — buttons, modals, forms | Puppeteer browser test via `scripts/ui-test-harness.js` |
| API endpoint | HTTP request against `localhost:3000` |
| Auto-apply pipeline | testMode dry run via `POST /api/apply-queue/process` |
| CV generation | `node scripts/cv-batch-test.js --count 3` |

On fail: tester tells teammate to fix, re-tests, then reports to team lead once passing.

### Domain Specialists — Add as Needed

| Role | Agent definition | Owns |
|------|-----------------|------|
| Scraper Doctor | `scraper-doctor` | `scrapers/*.js`, `scrape.js`, `data/skill-clusters.json`, `data/runs.json` |
| Auto-Apply Specialist | `auto-apply-specialist` | `appliers/`, `editors/`, `data/apply-queue.json` |
| Test Engineer | `test-engineer` | `tests/`, `jest.config.js` |
| DevOps Guardian | `devops-guardian` | `.env*`, `data/credentials.enc`, ops scripts |
| CV Rater | `cv-rater` | Read-only evaluator — no file ownership |
| CV Generator | `cv-generator` | `agents/`, `CV_Generation.md` |
| CV Prompt Engineer | `cv-prompt-engineer` | `CV_Generation.md` — diagnoses rater feedback, updates generation rules |

Each agent definition in `.claude/agents/` specifies file ownership and shared-file coordination rules. Teammates must not edit files they don't own — use messages to request changes from the owning teammate.

### When to create a team

- **Use a team** when the task touches 2+ domains, requires parallel work, or benefits from teammates discussing approach (e.g. new feature with API + UI + tests, scraper fixes across multiple portals, debugging with competing hypotheses).
- **Work solo** for single-file changes, quick fixes, exploratory research, or planning.

### How to route tasks

1. **Evaluate the task.** Identify which files and domains it touches using the routing table above.
2. **Create a team** with `TeamCreate`, always including `frontend-architect`, `backend-engineer`, and `feature-tester`. Add domain specialists as needed. Keep teams to 3-5 teammates max.
3. **Break work into tasks** on the shared task list. Each task should be a self-contained unit that one teammate can complete. Set dependencies where outputs feed into each other (e.g. API endpoint must complete before UI integration).
4. **Assign file ownership clearly.** Each file should be edited by exactly one teammate to avoid conflicts. If a change spans shared files, one teammate owns the edit and others review via messages.
5. **Let teammates self-coordinate.** They can message each other, claim tasks, and unblock dependents. Monitor progress and redirect if needed — don't micromanage.
6. **feature-tester verifies every task** before it is marked complete. Do not mark a task done without tester confirmation.
7. **Clean up with the lead** (this session) when all tasks are complete. Never let a teammate run cleanup.

### Slash commands

Users can invoke agents directly via `/scraper-doctor`, `/backend-engineer`, `/frontend-architect`, `/auto-apply-specialist`, `/test-engineer`, `/devops-guardian`, `/cv-rater`, `/feature-tester`. These activate the agent as a focused skill in the current session (not as a team).

## Engineering Discipline

Follow these practices for all code changes. Based on [tmdgusya/engineering-discipline](https://github.com/tmdgusya/engineering-discipline).

### Karpathy Guidelines — Preventive Guardrails

Apply before and during every code change:

1. **Read before you write.** Do not modify files without reading them first, understanding callers, and matching conventions.
2. **Scope to the request.** Change what was asked. Nothing more. No "while I'm here" improvements, no opportunistic refactoring, no unrequested docstrings/comments/type annotations.
3. **Verify, don't assume.** Check functions, types, and tests rather than assuming behavior. When uncertain, use grep. Every assumption is a potential bug.
4. **Define success before starting.** State concrete, verifiable completion criteria before writing code. Bad: "The feature works." Good: "GET /api/jobs returns 200 with salary fields populated."
5. **Don't solve problems that don't exist.** Block impulses to null-guard, add config, abstract prematurely, or add feature flags not requested.

**Red flags** — stop and re-read rules if thinking: "this is obvious, I don't need to read the code", "let me add a few extras while I'm here", "this probably works like X".

### Systematic Debugging — Reproduce First, Fix Second

Apply when encountering any bug, test failure, or unexpected behavior:

1. **Define the problem.** Single sentence: "Expected [X] but got [Y] under [condition]."
2. **Reproduce or instrument.** Establish visibility of failure before modifying code. Priority: existing test → integration test → unit test → reproduction script → add logging.
3. **Gather evidence.** Collect error messages, input values, stack traces, recent changes. Check each boundary in the call path.
4. **Isolate root cause.** Single hypothesis: "Hypothesis: [root cause] because [evidence]." Weak: "somewhere an async issue exists."
5. **Lock the failure.** Create a failing test or reproduction mechanism before attempting a fix.
6. **Implement a single fix.** Address only the identified cause. No bundled fixes, no simultaneous refactoring, no exception suppression.
7. **Verify and close.** Original reproduction no longer fails, new test passes, related tests unbroken.

**Hard gates:** Never modify code before reproducing. Never fix before hypothesizing. Test one hypothesis per iteration. After 3 failed fix attempts, suspect structural design problems.

### Rob Pike's 5 Rules — No Premature Optimization

Apply when "optimize", "slow", "performance", or "bottleneck" comes up:

1. You can't tell where a program spends its time. Don't guess — prove it.
2. **Measure.** Don't tune until you've measured. Even then, don't unless one part overwhelms the rest.
3. Fancy algorithms are slow when n is small, and n is usually small. Check n before reaching for clever data structures.
4. Fancy algorithms are buggier than simple ones. Use simple algorithms and simple data structures.
5. **Data dominates.** Choose the right data structures and the algorithms become self-evident.

**Block these impulses:** "This loop looks slow" (have you profiled?), "Let me add a cache" (does this path dominate runtime?), "It's O(n²)" (what's n? If 100, that's 10μs).

### Clean AI Slop — Post-Generation Cleanup

Apply after significant code generation, following `run-plan`, or when user requests cleanup:

1. **Lock behavior first.** All tests must pass before touching code. Add regression tests if coverage is thin.
2. **Single smell per pass.** Six passes in order: dead code → over-commenting → unnecessary abstractions → defensive paranoia → verbose naming → LLM filler.
3. **Test after each pass.** Revert immediately if tests fail.
4. **Scope discipline.** Only modify AI-generated or AI-modified files.
5. **Preserve behavior exactly.** Behavioral improvements are separate tasks.

**What to remove:** Comments restating code logic, single-use helpers, null checks on type-guaranteed values, try-catch around non-throwing code, "getUserDataFromDatabase" → "getUser", emoji, conversational tone, excess logging.
**What to keep:** Comments explaining *why*, boundary validation (user input, APIs, I/O), meaningful abstractions used more than once.

### Clarification — Resolve Ambiguity Before Acting

Apply when request scope is unclear ("I want to...", "let's build...", "can you help me..."):

1. **One question per message.** No bundling. Each question must narrow scope.
2. **Explore in parallel.** Dispatch subagents to investigate relevant code while asking questions.
3. **No implementation until understanding is complete** at the codebase level.
4. **Question sequence:** Purpose → Scope → Constraints → Success criteria → Priority.
5. **Produce a Context Brief** before proceeding: goal, scope (in/out), technical context, constraints, success criteria.
6. **Complexity routing:** Score 5 dimensions (scope breadth, file impact, interface boundaries, dependency depth, risk surface) 1-3 each. Simple (5-8) → plan-crafting. Complex (9-15) → milestone-planning with parallel reviewers.

### Plan Crafting & Execution

For multi-step tasks after clarification:

**Plan crafting:**
- Plans must be executable by a worker with zero context — no placeholders, no "TBD".
- Each task lists: dependencies, affected files, step-by-step actions with actual code, verification commands with expected output.
- Parallel tasks must not modify the same files. Tasks sharing files must be sequential.

**Plan execution (worker-validator pattern):**
- **Worker** implements steps exactly as written via subagent.
- **Validator** verifies independently via separate subagent — receives only the task goal and acceptance criteria, never the worker's output or approach. Uses a fixed prompt template to prevent information leakage.
- If validator fails a task 3 times → escalate to user.
- After all tasks complete, run E2E verification gate. Max 2 retry attempts before escalating.

**Review work:**
- Reviewer is information-isolated: receives only the plan file path, not execution logs.
- Compares plan goals against current codebase state. Binary PASS/FAIL verdict.
- Must read files and run tests independently — never trust prior results.

### Simplify — Post-Implementation Review

After completing code changes, run three parallel reviews:
1. **Reuse assessment** — can any new code reuse existing utilities?
2. **Quality analysis** — are conventions followed, is code clean?
3. **Efficiency evaluation** — any unnecessary complexity?

Fix identified issues after analysis. Use `/simplify` to trigger.

## Known Issues
- Indeed/LinkedIn/Bulldogjob skills extraction is thin (snippet/card text only, no job body) — yields 0–3 skills per job
- Pracuj.pl salary parsing may not handle all Polish formats (day-rates, unusual decimal shapes) — collect failing examples before touching
