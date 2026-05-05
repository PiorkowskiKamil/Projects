# AI Job Hunter — Feature Audit (2026-05-05)

## Context

Full feature/UI inventory walked tab-by-tab, modal-by-modal in a keep/remove/redesign questionnaire (groups A–M, ~50 items). Goal: lock scope before any rebuild work begins. Audit is **inventory-only** — no code changed yet.

Two cross-cutting constraints emerged that override per-feature decisions:
- **No Anthropic API.** Claude Max is the entire AI spend; per-call API budget is zero. All API-dependent features are out.
- **Do it right the first go.** No feature flags gating "better but slower" paths behind opt-in. No "minimal patch now, refactor later" when the proper fix is feasible in-turn.

## Investigation

Walked: `README.md`, `CLAUDE.md`, `index.html`, `js/`, `scrapers/`, `appliers/`, `editors/`, `agents/`, `cv-template/`, plus the standalone HTMLs at the repo root.

UI surface confirmed against `index.html`:
- 7 tabs (Jobs, Auto Apply, Profile, Trends, Run History, Stats, Skills)
- 2 view buttons (table, kanban) — README's "3 views" claim is stale
- Modals: Job Details, CV Generator, Cover Letter, Apply Settings, Sync Conflict
- 7 per-portal credential test buttons

## Decisions

### Keep (as-is)

| Area | Items |
|---|---|
| Tabs | Jobs, Skills |
| Views | Table |
| Discovery | Scrape Now button, all 8 portal scrapers, CSV export |
| Filtering | Filter panel, presets, salary floor, CEFR, red-flag |
| Scoring | Score badges |
| Notifications | Desktop notifications |
| AI | Local CV generation (`cv-template/generate.mjs`) |
| Auto-apply | Captcha handling, rate limits, approval queue |
| Tracking | Status pipeline, timestamps |
| Modals | Job Details, CV Generator, Apply Settings |
| Misc | Electron desktop build |

### Keep + Redesign

| Item | Reason |
|---|---|
| Auto Apply (`appliers/*.js`) | "Works like shit atm" — full rebuild, treat current code as legacy |
| Credential vault | No more manual MASTER_PASSWORD per launch; auto-login without relying on cookies; Claude logs in on cookie expiry / session start |
| Profile sync (`editors/`) | All 4 features (push/pull/upload-CV/conflict-resolver) currently non-functional; full rewrite |
| Sync Conflict modal | Rebuilt alongside sync subsystem |
| Scrape cadence | Manual-only — drop the 30-min auto-interval |
| ENRICH_SKILLS | Default-on, drop the feature flag |
| Scoring | 100% skill match — drop GoWork weight |
| GoWork | Keep scraper as info-only column (resolves E1↔C3 conflict) |
| Kanban view | Remove; move status to inline-edit in table |
| Status pipeline | Auto-driven by Auto Apply state |
| Theme toggle | Remove; derive from OS preference |
| Icons | Swap Material Symbols → Lucide or Heroicons |
| `career-blueprint.html` | Integrate into main app |

### Remove

| Area | Items |
|---|---|
| Tabs | Profile, Trends, Run History (UI only — `data/runs.json` kept), Stats |
| Discovery | Semantic classifier (Haiku — no API), 30-min auto-scrape interval |
| Filtering | Keyword filter, boost/block list |
| Notifications | Discord webhook, stale-job alerts |
| AI | API CV pipeline (`agents/cv-team.js` and entire `agents/` dir), in-app cover-letter LLM generation, interview prep, all 3 LLM-driven profile imports |
| Auto-apply | "Approve All" button, per-portal credential test buttons |
| Files | `redesign-lab.html`, `design-preview.html`, `logo-preview.html` |

### Cover-letter redesign (replaces removed in-app generation)

The cover-letter feature stays — but generation moves out of the app entirely. New flow:

1. App **saves the job description** to a known location (e.g. `data/cover-letters/<jobId>/job-description.txt`) when the user clicks "Prepare cover letter" on a job.
2. The user opens that file in a **separate Claude session** (Claude Max, not API), generates the letter, saves the result.
3. App provides an **upload / paste-in surface** to ingest the finished letter back: stored as `data/cover-letters/<jobId>/cover-letter.txt`.
4. Appliers (`pracuj.js`, `linkedin.js`, etc.) read from this store when filling the "Tell us more" intro field. If the file is missing, the applier either skips the field or bails to human review per existing pattern — never generates inline.

This satisfies both **no-API spend** and **auto-apply intro-field requirement**. Cover Letter modal stays, but its role changes: from "generate via AI" to "show the saved JD path + upload finished letter".

## Architectural Decisions (resolved 2026-05-05)

1. **Profile sync controls live inside the Auto Apply tab** as a collapsible "Profile sync" section above the queue. Sync is application-adjacent; keeping it in one tab avoids re-inflating a nav we are shrinking. Decision delegated to assistant.
2. **Skills tab absorbs profile editing** — renamed to "Profile" (or similar) and hosts both skill data and editable profile fields. No standalone Profile tab.
3. **Left sidebar nav** for the 3 surviving destinations (Jobs, Auto Apply, Profile). App-shell layout.

**Surviving tabs after audit (3):** Jobs · Auto Apply (with embedded Profile sync) · Profile (formerly Skills, now hosting profile fields too).

## Redesign Sequence (locked 2026-05-05)

Order: **vault → sync → appliers**. Reasoning:

1. **Credential vault first.** Sync (`editors/`) and appliers (`appliers/`) both authenticate against the same portals. Fixing auto-login once at the vault layer means neither sync nor applier rebuilds need to invent their own login flow. Also: vault redesign is the smallest of the three, gives a fast win, and unblocks everything else.
2. **Sync subsystem second.** Sync depends on being logged in. Once vault is solid, push/pull/upload-CV/conflict-resolver can be rebuilt against a known-good auth layer. Sync stabilizing also means the profile data we push is in good shape before the appliers consume it.
3. **Auto-apply rebuild last.** Largest scope and the most failure-prone. By the time we get here, auth + profile state are reliable, so applier work focuses on form-filling and submission logic, not login plumbing.

Each redesign gets its own design doc in `docs/plans/` before any code, mirroring `docs/plans/2026-04-09-cv-generation-design.md`.

## Cleanup Pass (do first, low-risk)

Pre-redesign cleanup so the surface area is smaller when each rebuild starts:

- Delete `redesign-lab.html`, `design-preview.html`, `logo-preview.html`
- Remove `agents/` directory and the API CV pipeline (multi-agent Sonnet) entirely
- Remove cover-letter generation code paths and the Cover Letter modal
- Remove interview-prep code paths
- Remove the 3 LLM-driven profile imports
- Strip semantic classifier (Haiku) calls
- Drop the 30-min auto-scrape interval
- Remove ENRICH_SKILLS feature flag (path becomes the default)
- Remove `appliers/` per-portal credential test buttons + the Approve All button
- Remove keyword filter + boost/block list
- Remove Discord webhook + stale-job alerts
- Drop the kanban view + Card view artifacts; status moves to inline-edit in the table
- Remove theme toggle (derive from OS)
- Drop README's "3 views" claim once kanban is gone

## Out of Scope

- Implementation work (questionnaire was inventory-only).
- Visual redesign of surviving tabs (separate pass via `ui-ux-pro-max-skill` + `impeccable`).
- Migration of `data/profile.json` schema (depends on parked Q2 decision).
