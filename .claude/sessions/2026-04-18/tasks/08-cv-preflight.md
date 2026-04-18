# Task 08 — CV pre-flight quality gate

## Request
User approved the full design proposed in conversation (all thresholds, both integration points, fail-closed for auto-apply, warn-only-logs, `--strict` flag, reuse of `agents/validator.js` FORBIDDEN_PHRASES).

## Summary
Ship a `cv-template/preflight.mjs` that gates a locally-generated CV across 4 tiers (config / PDF structure / content rules / job fit). Hard fail → non-zero exit + blocked send. Warn → logs but ships. Wire it into both `cv-template/generate.mjs` (dev ergonomics) and `appliers/orchestrator.js` (production gate).

See the conversation for the full tier-by-tier table. The dispatch will restate it so the engineer has a self-contained spec.

## Scope
- New file: `cv-template/preflight.mjs`
- Edit: `cv-template/generate.mjs` (post-render hook)
- Edit: `appliers/orchestrator.js` (pre-send gate)
- Reuse: `agents/validator.js` FORBIDDEN_PHRASES array (import, don't duplicate)
- Smoke-test against all 7 recently-generated PDFs + 1 intentionally-broken config

## Out of scope
- No changes to bullet pool, profile, or CV_Generation.md
- No changes to template HTMLs
- No UI changes in `js/`
- No new rules beyond the approved list

## Status
Dispatching engineer.
