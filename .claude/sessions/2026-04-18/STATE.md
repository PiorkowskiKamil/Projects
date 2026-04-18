# State — 2026-04-18

## Completed
- **Task 01 — Rescrape all jobs** → OK.
- **Task 02 — Remove highlight on company-name link** → PASS.
- **Task 03 — Diagnose short pracuj description** → Cloudflare 403.
- **Task 04 — Fix pracuj detail fetch via Firecrawl** → PASS.
- **Task 06 — Generate 1 CV per portal (local)** → 7/7 PDFs rendered.
- **Task 07 — Fix 2-page CV layout (ADP + 7N)** → PASS.
- **Task 08 — CV pre-flight quality gate** → PASS (validator signed off). New: `cv-template/preflight.mjs` (4 tiers, 19 rules, `--strict`/`--json`, exit 0/1/2). Hooks: `generate.mjs` post-render, `appliers/orchestrator.js` pre-send. Fail-closed on orchestrator. All 7 existing PDFs pass. 640-test suite green.

## Validator nits from task 08 (bundleable cleanup)
1. Dead variable `lowerFull` at `cv-template/preflight.mjs:274` (inert, not a bug).
2. `pdfinfo` called twice in `tier2Checks` (lines 179, 206) — could capture stdout once.
3. `generate.mjs` prints nothing on preflight pass — users can't see the gate fired.

## Older optional follow-ups
- Dead imports in `server.js` (task 04): `execFile` line 9, `execFileAsync` line 47.
- Out-of-project write from task 06: `~/.claude/plugins/.../cv-tailor/scripts/render_pdf.js` shim. Consider moving renderer into `cv-template/`.
- Validator audit of task 06 CV content (summaries, bullet selection) for rule compliance.
- **Template slack**: post task-07 fix, `.body` is exactly at 1123px A4 boundary — zero margin. Any future longer summary/bullet recurs the empty-page-1 bug. The new preflight `pdf.page_one_filled` check catches it post-facto, but doesn't prevent it. Could preemptively buy 20–30px more room by tightening `.header` padding.

## Context
CLI 2.1.114 bug #49865. Standalone subagents. All work under `.claude/sessions/2026-04-18/`.
