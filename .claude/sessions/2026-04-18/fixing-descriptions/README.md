# Fixing_Descriptions team — bullet pool quality review

## Goal
Evaluate Kamil's current bullet pool (7 role entries, 42 bullets) for:
1. Writing quality — is each bullet well-written?
2. Improvement potential — can it be better worded?
3. Coverage gaps — are there themes implied by the role title that the current bullets miss?

## Team roster
- **orchestrator** (team lead; main Claude session) — dispatches rounds, synthesizes, writes final report
- **bullet-critic** — red-teams writing quality, proposes rewrites
- **gap-hunter** — reasons backwards from role title → typical JD expectations → missing themes
- **profile-warden** — read-only truth layer; rejects inflation, enforces profile + CV_Generation.md rules

## Ground truth (all teammates must read before first output)
- Bullet pool: `/Users/nagato98/code/PiorkowskiKamil/Rag Setup/vault/wiki/kamil-bullet-pool.json`
- Profile: `/Users/nagato98/code/PiorkowskiKamil/Rag Setup/vault/wiki/kamil-piorkowski-profile.md`
- Rules: `/Users/nagato98/code/PiorkowskiKamil/Projects/CV_Generation.md`

## Artifacts (written by the team)
- `transcript.md` — running discussion, each teammate appends their turn
- `report-<role-id>.md` — per-role final synthesis written by orchestrator after the team reaches closure
- `questions-for-kamil.md` — aggregated list of "did you ever do X?" questions where gap-hunter surfaced a theme and profile-warden couldn't confirm from existing ground truth

## Discussion protocol
Per role, two rounds:
1. **Round 1**:
   - bullet-critic proposes rewrites for weak bullets
   - gap-hunter proposes missing themes as questions
2. **Round 2**:
   - profile-warden reviews both. Approves grounded rewrites, rejects inflation. For gap-hunter questions, flags which are answerable from profile vs which require kamil's input.
   - bullet-critic and gap-hunter can push back once
3. orchestrator synthesizes → writes `report-<role-id>.md` → moves to next role

## Scope (7 roles to review, in order)
1. nordea-it-service-desk
2. databroker
3. blockchain-automation (required)
4. memecoin-b2b (required)
5. trading-education (gap)
6. o2-debt
7. nhs-covid

## Out of scope
- Projects (ai-job-hunter, open-mind-property) — user asked about work experience only
- Editing the bullet pool or profile files — output is recommendations, not direct edits
- Rewriting CV_Generation.md rules
