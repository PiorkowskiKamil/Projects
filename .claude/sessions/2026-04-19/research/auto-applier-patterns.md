# Auto-Applier Patterns — 5 Reference Repos

**Date:** 2026-04-19
**Scope:** Pattern extraction from 5 public auto-applier projects to inform AI Job Hunter's design decisions.
**Source repos:**
1. `Azoo92i/AutoApplyMax` — Chrome extension, JS, 5 major boards
2. `6figr-com/jobgpt-mcp-server` — MCP server, TypeScript, LLM-driven tool protocol
3. `LuisMIguelFurlanettoSousa/auto-apply-bot` — TypeScript, Playwright+Gemini, Brazilian market *(richest source)*
4. `Cimerherd/auto-apply-bot` — TypeScript, sparse README; not much extracted
5. `GodsScion/Auto_job_applier_linkedIn` — Python+Selenium, LinkedIn-focused

---

## 1. Worth adopting — high value, low-to-medium effort

### A. Question → answer cache keyed by sanitized question text
**From:** Furlanetto (Gemini bot)
**What they do:** SQLite cache mapping sanitized question → answer. On next apply, exact-match → substring-match → ask LLM. Answers mentioning specific companies are explicitly never cached.
**Why we should:** Haiku answers the same "How many years of experience in X?" question 50 times across 50 applications. Caching eliminates ~80% of per-field LLM calls. Direct hit on our recurring CV+CL regeneration cost concern (finding #10 from team audit).
**Plan:** `data/answer-cache.json` keyed by normalized question text. Use the existing `description-cache.json` pattern we already have for job descriptions. ~50 LOC.

### B. Pre-computed "base" answers file for common fields
**From:** Furlanetto (`config/respostas.json`), GodsScion (`config/questions.py`)
**What they do:** Config file with base answers for common screening questions: salary expectations, visa status, years of experience, availability. LLM is called only to rephrase for variety, not to derive content.
**Why we should:** We already have this scattered across `CLAUDE.md` Application Defaults + `profile.json`. Formalize into `data/question-defaults.json` so the external-filler can hit it directly without any LLM call for known questions.
**Plan:** Extract the defaults (salary = lower bound, start date = today, language level = C2, etc.) into one JSON file that `appliers/external-filler.js:classifyField()` can reference.

### C. Anti-fabrication validator for generated CVs
**From:** Furlanetto
**What they do:** After Gemini rewrites a resume, scan the output for technology names. For each mentioned tech, verify it exists in the candidate's declared skills. If not → reject and retry the generation with a stricter prompt.
**Why we should:** Our `agents/validator.js` catches forbidden phrases (hyperbole, unverified claims) but doesn't do a positive-match check on declared tech vs. profile. Kamil's CV could silently gain "React Native" or "Kubernetes" if Haiku hallucinates a relevant skill.
**Plan:** Add a `tech-whitelist` check in `lib/cv-pipeline.js` preflight — cross-reference every bullet/skill against `profile.skills`. ~30 LOC.

### D. Pause-before-submit for low-confidence fields
**From:** GodsScion, implicit in Furlanetto
**What they do:** If the filler encounters a field it doesn't recognize with confidence, don't guess — pause, screenshot, push notification to user.
**Why we should:** Our `external-filler.js` currently skips unknown fields and, if `required`, just reports `requiredUnfilled` then still auto-submits if no required unfilled. But a novel question we didn't classify could get auto-answered with "I don't know" via a default — embarrassing.
**Plan:** Add a "confidence" score to `classifyField()` (exact match = 1.0, fuzzy = 0.7, fallback = 0.3). If `autoSubmit && any(field.confidence < 0.5)` → flip to `requires_human_review` instead of auto-submitting. UI shows it in the same "Pending Registration" section pattern.

### E. Stuck-detection & auto-recovery
**From:** AutoApplyMax README (doesn't detail, but names the pattern)
**What they do:** Watchdog detects when the automation is stuck (same page, same state for N seconds), auto-recovers by retrying a previous step or bailing.
**Why we should:** We hit this today with the orphan Chrome + Skanska retry loop. An `isStuck(page, lastProgressTs)` check in the orchestrator that force-resets would have surfaced the problem in 30s instead of 3+ minutes.
**Plan:** Add a `lastProgressAt` field per queue item. If `now - lastProgressAt > 120s` while state is `applying`, kill the applier's page, mark `stuck`, move to next. ~15 LOC.

---

## 2. Worth considering — higher effort, real payoff

### F. Multi-LLM adapter pattern
**From:** Furlanetto
**What they do:** `LLMProvider` interface with Gemini / Ollama / OpenAI implementations. Primary provider does function-calling; auxiliaries (cover letters, resumes) can fall back to a cheaper/local model.
**Why we should:** Haiku is already the cheap tier, but long-term flexibility matters. Also: local Ollama for CV polish would cost $0.
**Plan:** Wrap Anthropic SDK behind `lib/llm-provider.js` with a `LLMProvider` interface. Not urgent — skip unless cost balloons past ~$5/day.

### G. MCP server exposing the apply pipeline as tools
**From:** JobGPT
**What they do:** Expose `search_jobs`, `apply_to_job`, `generate_resume_for_job`, etc. as MCP tools. Claude Desktop/Cursor/Code user types natural language, LLM selects + calls tools.
**Why we should:** Matches Kamil's workflow (he already uses Claude Code). Could let him say "apply to the top 3 Warsaw-based AI jobs from today's scrape" and have the LLM orchestrate.
**Why we might not:** Significant architecture shift. Current server is Express-JSON; MCP adds a parallel protocol. Only valuable if Kamil actually uses a Claude/Cursor frontend for job-hunting vs. the existing dashboard.
**Plan:** Backlog. Revisit after V1 real-world usage.

### H. CAPTCHA human-in-the-loop via push notification
**From:** Furlanetto (Telegram), implicit in others
**What they do:** Detect CAPTCHA → screenshot → push to Telegram with instructions → poll for human response (5-minute timeout) → type solution.
**Why we should:** Currently we `captcha_bail` — zero submission. Their pattern recovers in some cases. But it adds Telegram dep, polling infra, human-latency workflow.
**Plan:** Defer. Our browser is visible (Puppeteer non-headless for the registration flow) — Kamil can solve the CAPTCHA by hand in the same window. A future `requires_captcha` state + UI hook would be similar to `requires_registration`.

---

## 3. What we already cover (validates V1 design)

Confirmed present or equivalent in our codebase:

- Human-like typing delays — `appliers/base-browser.js:humanDelay`
- Stealth anti-detection — `puppeteer-extra-plugin-stealth`
- Persistent browser profile per portal — `data/browser-profiles/<portal>/`
- Dry-run mode — `testMode` param in `processApprovedJobs`
- Retry with exponential backoff — `backoffDelay()` in orchestrator
- Error taxonomy (permanent vs retriable) — `NON_RETRYABLE_TYPES`
- Per-job customized CV + CL — `lib/cv-pipeline.js`
- Job fit scoring before apply — `lib/scoring.js` (even has experience-gap penalty)
- Local state (JSON vs SQLite) — `data/apply-queue.json`, `apply-log.json`
- Blocked companies — `profile.blockedCompanies`
- Duplicate prevention — jobId-based dedup in queue
- Daily application cap — `settings.dailyCap`
- XPath + CSS dual-targeting — partial (`external-filler` uses CSS only; worth adding ID fallback)

---

## 4. Shared gaps across all 5 repos (industry limitations)

**Everyone struggles with these — ours are no worse:**

- **CAPTCHA is a hard wall.** Even the Python+Selenium LinkedIn bot has no real solution; Furlanetto concedes it's "the main current limitation."
- **Session expiry is universal.** Persistent-browser approach inherits portal-side TTLs. No one solved it generically; everyone uses manual re-login.
- **Field classification is heuristic.** No project has a robust ML-based field classifier. Everyone uses regex dictionaries with varying quality.
- **External ATS fragmentation.** Workday / Greenhouse / Lever each need custom per-host work. Even JobGPT (commercial) acknowledges this. Our `external-filler.js` + `requires_registration` state is the cleanest abstraction in this sample.

---

## 5. Summary action items for AI Job Hunter

Ranked by value/effort ratio:

| # | Action | Effort | Source |
|---|---|---|---|
| 1 | Question→answer cache (`data/answer-cache.json`) | Low | Furlanetto |
| 2 | Formal `data/question-defaults.json` | Low | Furlanetto + GodsScion |
| 3 | Anti-fabrication check in CV preflight | Low | Furlanetto |
| 4 | Field confidence + `requires_human_review` state | Medium | GodsScion |
| 5 | Stuck-detection watchdog | Low | AutoApplyMax |
| 6 | Multi-LLM adapter | Medium | Furlanetto |
| 7 | MCP server interface | High | JobGPT |
| 8 | CAPTCHA human-in-the-loop | Medium | Furlanetto |

**Highest-leverage wins combine A (cache) + B (defaults) + E (stuck detection).** Implementing these three addresses both the team's finding #10 (cost) and today's observed stuck-retry problem — two birds, one small refactor.

---

*This research file is the deliverable; action items above become new tasks once you approve which to pursue.*
