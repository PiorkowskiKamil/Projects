# Engineering Discipline

Follow these practices for all code changes. Based on [tmdgusya/engineering-discipline](https://github.com/tmdgusya/engineering-discipline).

## Karpathy Guidelines — Preventive Guardrails

Apply before and during every code change:

1. **Read before you write.** Do not modify files without reading them first, understanding callers, and matching conventions.
2. **Scope to the request.** Change what was asked. Nothing more. No "while I'm here" improvements, no opportunistic refactoring, no unrequested docstrings/comments/type annotations.
3. **Verify, don't assume.** Check functions, types, and tests rather than assuming behavior. When uncertain, use grep. Every assumption is a potential bug.
4. **Define success before starting.** State concrete, verifiable completion criteria before writing code. Bad: "The feature works." Good: "GET /api/jobs returns 200 with salary fields populated."
5. **Don't solve problems that don't exist.** Block impulses to null-guard, add config, abstract prematurely, or add feature flags not requested.

**Red flags** — stop and re-read rules if thinking: "this is obvious, I don't need to read the code", "let me add a few extras while I'm here", "this probably works like X".

## Systematic Debugging — Reproduce First, Fix Second

Apply when encountering any bug, test failure, or unexpected behavior:

1. **Define the problem.** Single sentence: "Expected [X] but got [Y] under [condition]."
2. **Reproduce or instrument.** Establish visibility of failure before modifying code. Priority: existing test → integration test → unit test → reproduction script → add logging.
3. **Gather evidence.** Collect error messages, input values, stack traces, recent changes. Check each boundary in the call path.
4. **Isolate root cause.** Single hypothesis: "Hypothesis: [root cause] because [evidence]." Weak: "somewhere an async issue exists."
5. **Lock the failure.** Create a failing test or reproduction mechanism before attempting a fix.
6. **Implement a single fix.** Address only the identified cause. No bundled fixes, no simultaneous refactoring, no exception suppression.
7. **Verify and close.** Original reproduction no longer fails, new test passes, related tests unbroken.

**Hard gates:** Never modify code before reproducing. Never fix before hypothesizing. Test one hypothesis per iteration. After 3 failed fix attempts, suspect structural design problems.

## Rob Pike's 5 Rules — No Premature Optimization

Apply when "optimize", "slow", "performance", or "bottleneck" comes up:

1. You can't tell where a program spends its time. Don't guess — prove it.
2. **Measure.** Don't tune until you've measured. Even then, don't unless one part overwhelms the rest.
3. Fancy algorithms are slow when n is small, and n is usually small. Check n before reaching for clever data structures.
4. Fancy algorithms are buggier than simple ones. Use simple algorithms and simple data structures.
5. **Data dominates.** Choose the right data structures and the algorithms become self-evident.

**Block these impulses:** "This loop looks slow" (have you profiled?), "Let me add a cache" (does this path dominate runtime?), "It's O(n²)" (what's n? If 100, that's 10μs).

## Clean AI Slop — Post-Generation Cleanup

Apply after significant code generation, following `run-plan`, or when user requests cleanup:

1. **Lock behavior first.** All tests must pass before touching code. Add regression tests if coverage is thin.
2. **Single smell per pass.** Six passes in order: dead code → over-commenting → unnecessary abstractions → defensive paranoia → verbose naming → LLM filler.
3. **Test after each pass.** Revert immediately if tests fail.
4. **Scope discipline.** Only modify AI-generated or AI-modified files.
5. **Preserve behavior exactly.** Behavioral improvements are separate tasks.

**What to remove:** Comments restating code logic, single-use helpers, null checks on type-guaranteed values, try-catch around non-throwing code, "getUserDataFromDatabase" → "getUser", emoji, conversational tone, excess logging.
**What to keep:** Comments explaining *why*, boundary validation (user input, APIs, I/O), meaningful abstractions used more than once.

## Clarification — Resolve Ambiguity Before Acting

Apply when request scope is unclear ("I want to...", "let's build...", "can you help me..."):

1. **One question per message.** No bundling. Each question must narrow scope.
2. **Explore in parallel.** Dispatch subagents to investigate relevant code while asking questions.
3. **No implementation until understanding is complete** at the codebase level.
4. **Question sequence:** Purpose → Scope → Constraints → Success criteria → Priority.
5. **Produce a Context Brief** before proceeding: goal, scope (in/out), technical context, constraints, success criteria.
6. **Complexity routing:** Score 5 dimensions (scope breadth, file impact, interface boundaries, dependency depth, risk surface) 1-3 each. Simple (5-8) → plan-crafting. Complex (9-15) → milestone-planning with parallel reviewers.

## Plan Crafting & Execution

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

## Simplify — Post-Implementation Review

After completing code changes, run three parallel reviews:
1. **Reuse assessment** — can any new code reuse existing utilities?
2. **Quality analysis** — are conventions followed, is code clean?
3. **Efficiency evaluation** — any unnecessary complexity?

Fix identified issues after analysis. Use `/simplify` to trigger.
