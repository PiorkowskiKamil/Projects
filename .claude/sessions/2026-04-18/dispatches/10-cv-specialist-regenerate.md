# Dispatch 10 — cv-specialist → regenerate 7 CVs

## Prompt sent
See cv-specialist Agent call below (tracked in conversation).

## Response

### o2-debt removals

**None found.** All 7 configs (`justjoin`, `nofluff`, `pracuj`, `bulldogjob`, `rocketjobs`, `linkedin`, `indeed`) use `"roles": ["nordea-it-service-desk", "databroker"]` only. No config edits were needed.

---

### Per-CV table

| Portal | Config job | Status | New bullets detected | File size | Pages |
|---|---|---|---|---|---|
| justjoin | COMARCH_QA | pass (warn) | None of the task-09 new bullets | 69,047 B | 1 |
| nofluff | PKOFinat_SystemsAnalyst | pass (warn) | None of the task-09 new bullets | 68,921 B | 1 |
| pracuj | WIOSNA_PHPDev | pass (warn) | Databroker: Confluence (bullet 3) | 68,686 B | 1 |
| bulldogjob | ERGO_DataEngineer | pass (warn) | Databroker: Kibana (bullet 6) | 68,642 B | 1 |
| rocketjobs | TalkieAI_ConversationalSpec | pass (warn) | None of the task-09 new bullets | 64,218 B | 1 |
| linkedin | ADP_DataScientist | pass (warn) | None of the task-09 new bullets | 69,192 B | 1 |
| indeed | 7N_AIEngineer | pass (warn) | None of the task-09 new bullets | 68,731 B | 1 |

All preflight exit codes: 0 (warnings only, no hard fails). All 7 PDFs remain 1 page.

---

### New bullets that did NOT appear (with evidence)

#### 1. nordea-it-service-desk bullet 7 — AD password resets (id:7)
- Text: "Performed AD password resets and account unlocks for end users at L1"
- Tags: `support, active-directory, identity, l1`
- Expected by: task context (all CVs should benefit from this new bullet)
- Why it didn't appear: Scoring algorithm selects top-3 for nordea across all 7 configs. The top-scoring bullets under engineering keywords remain bullets 1 (`support, banking, english, helix, compliance`), 5 (`support, english, client-facing`), 6 (`support, helix, operations`). Bullet 7 tags (`active-directory, identity, l1`) score lower than the incumbents for all 7 jdKeywords sets. Only `active-directory` / `identity` / `mfa` / `sla` / `security` keywords in a JD would push it into the top 3.
- Fix path: not in scope today — would require adding `active-directory`, `identity`, or `mfa` to jdKeywords in the relevant configs (e.g. rocketjobs TalkieAI which lists `Active Directory` in its skills sidebar already). Flag for next iteration.

#### 2. nordea-it-service-desk bullet 8 — Nordea security procedures (id:8)
- Text: "Adhered to Nordea security procedures when handling sensitive customer data during incident resolution"
- Tags: `support, banking, compliance, security`
- Same scoring issue as bullet 7. No jdKeyword in any of the 7 configs matches `security` or `compliance` strongly enough to displace incumbents. Not in scope to fix today.

#### 3. blockchain-automation bullet 15 — NFT investment research (id:15)
- Text: "Co-led NFT investment research with 10-person group alongside software testing work"
- Tags: `research, team, nft, investment`
- Expected: task context flags this as a new bullet that should appear in all CVs (blockchain-automation is `required: true`)
- Why it didn't appear: All 7 configs are engineering/support oriented. For engineering configs, the top-3 blockchain bullets by score are: bullet 1 (automation/solana, scores ~49), bullet 6 (self-directed/engineering, scores ~41), bullet 12 (discord/automation, scores ~38-41). Bullet 15 tags `research, team, nft, investment` score very low (~5-10) against tech/automation jdKeywords. For the support-oriented rocketjobs config, top-3 are bullets 10 (sourcing licences, b2b), bullet 13 (client-facing, b2b), bullet 6 (self-directed). Bullet 15 scores mid-range there but doesn't displace top scorers.
- Fix path: not in scope today — jdKeywords would need `research` or `investment` to surface this bullet. Flag for next iteration.

#### 4. blockchain-automation bullet 16 — early-licence distribution (id:16)
- Text: "Granted trusted hand-picked members early access to limited-supply licences for testing and promotion"
- Tags: `b2b, management, operations, licensing`
- Same scoring issue — `b2b, management, operations, licensing` don't match engineering jdKeywords. Bullet 10 (`b2b, management, operations`) scores identically and competes; bullet 16 doesn't displace incumbents in any config. Flag for next iteration.

#### 5. memecoin-b2b bullet 5 — commission (id:5) and bullet 2 — anti-bot (id:2)
- commission bullet: "Earned commission as percentage of token supply on each project personally sold" — tags: `b2b, sales, commission, operations`
- anti-bot bullet: "Pitched anti-bot protection, project security, and consulting services" — tags: `b2b, client-facing, sales, anti-bot, consulting`
- Why they didn't appear: All 7 configs select 3 memecoin bullets. Top scorers vary by config but consistently land on bullet 1 (`client-facing, b2b, team`), bullet 4 (`client-facing, b2b, english`), and either bullet 7 (`client-facing, b2b, communication`) or bullet 8 (`team, client-facing, operations`). The `sales`, `commission`, `anti-bot` tags score lower than `client-facing` and `english` tags against the engineering jdKeywords. rocketjobs (TalkieAI support config) shows "Owned client communication end-to-end" (bullet 7) not commission or anti-bot.
- Note: "5-person" IS present in all CVs via bullet 1 ("Served as first point of contact for business clients in a 5-person specialist team") — confirmed.
- Fix path: jdKeywords would need `sales`, `anti-bot`, or `consulting` to surface these. Flag for next iteration.

#### 6. trading-education bullet 3 — Notion (id:3)
- Not applicable: none of the 7 configs include `trading-education` in their `roles` list. The role appears only as a gap label (single line, no bullets). Notion cannot surface via the current config structure. Confirmed skip per task instructions.

#### 7. nhs-covid rewrites
- Not applicable: nhs-covid is not in any of the 7 config `roles` lists.

---

### Preflight warnings (exit code 2 — warn only, not hard fail)

All 7 CVs triggered the ATS warning: "sidebar skills with no main-column mention". This is a pre-existing systemic warning — skills appear only in the sidebar column and not in bullet text. Examples:
- justjoin: `Test Case Design, Regression Testing, JavaScript, PHP, Git, REST APIs`
- nofluff: `Claude Code, JavaScript, Python, PHP, REST APIs, Git`
- pracuj: `LLMs, Python, Git, REST APIs, Docker (familiar)`
- bulldogjob: `Python, ETL Pipelines, JavaScript, REST APIs, Git, Docker (familiar), Claude Code`
- rocketjobs: `Claude Code, LLMs, Conversational AI, Client Onboarding, Microsoft 365, Active Directory, REST APIs, JavaScript`
- linkedin: `Machine Learning (Learning), JavaScript, REST APIs, Git, Claude Code, Docker (familiar)`
- indeed: `LLMs, GenAI Pipelines, JavaScript, REST APIs, Git, Docker (familiar)`

These are warn-only and pre-existing — not regressions from task-09 changes.

No hard fails (exit code 1) on any CV.

---

### Layout regression check

All 7 CVs: 1 page, file sizes 64–69 KB. No CV flipped from 1 to 2 pages. Sizes are consistent with prior renders (within normal variance). No layout regression detected.

---

### Overall verdict

**Partial.** All 7 CVs regenerated cleanly (exit 0, 1 page each). The task-09 bullet pool additions are live in the pool, but the auto-selection algorithm only surfaced 2 of the new bullets across the 7 CVs:
- Confluence (databroker bullet 3) appeared in pracuj/WIOSNA_PHPDev (jdKeywords includes `confluence`)
- Kibana (databroker bullet 6) appeared in bulldogjob/ERGO_DataEngineer (jdKeywords includes no explicit kibana, but `debugging` tag matched)

The nordea new bullets (7, 8), blockchain new bullets (15, 16), and memecoin new bullets (2, 5) did not surface because the scoring algorithm ranks them below incumbents for all 7 current jdKeywords sets. This is a jdKeywords gap, not a generation failure or pool issue.

---

### Suggested next step

For the new bullets to surface, update jdKeywords in the relevant configs:
- Add `active-directory` or `identity` or `mfa` to configs where AD/identity work is relevant (rocketjobs TalkieAI already has `Active Directory` in skills — jdKeywords should match)
- Add `sales` or `anti-bot` to configs where B2B sales evidence would help (none currently do)
- Add `research` or `investment` to configs where self-directed research history is relevant
- Or, alternatively, set explicit `forceInclude` bullet IDs per role (if generate.mjs supports that) to guarantee new bullets appear regardless of scoring
These are config changes, not pool changes, and are in scope for the next iteration.
