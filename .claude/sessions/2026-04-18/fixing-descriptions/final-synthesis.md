# Fixing_Descriptions — final synthesis

Review of Kamil's bullet pool — all 7 work-experience entries across 2 rounds with 3 agents (bullet-critic, gap-hunter, profile-warden). Changes applied to `/Users/nagato98/code/PiorkowskiKamil/Rag Setup/vault/wiki/kamil-bullet-pool.json`.

## Pool before → after

| Role | Before | After | Net | Notes |
|---|---|---|---|---|
| nordea-it-service-desk | 6 | **8** | +2 | 4 rewrites, 2 new (AD password resets, security procedures), 1 dropped duplicate |
| databroker | 6 | **6** | 0 | 4 rewrites, 1 dropped duplicate, 1 new (Kibana log analysis) |
| blockchain-automation | 14 | **16** | +2 | 5 rewrites, 2 tightenings, 1 replacement, 2 new (NFT investment research, early-licence distribution) |
| memecoin-b2b | 6 | **8** | +2 | 3 rewrites, 1 flagship new (commission), 2 new (sole communicator + 5-person seat), 1 dropped duplicate |
| trading-education | 4 | **3** | -1 | Tightened gap-role; merged Notion expertise; dropped vague "products/services" bullet |
| o2-debt | 3 | **3** | 0 | **Shelved** — not to be used on CVs unless target has debt/collections angle |
| nhs-covid | 3 | **3** | 0 | 2 rewrites approved, Test-and-Trace programme now named; GDPR correctly not named |
| **Total** | **42** | **47** | **+5** | |

## Biggest structural wins

1. **nordea-it-service-desk** — zero concrete L1 actions (password reset, VPN, etc.) were in the original pool. Added AD password resets + expanded M365/AD scope (groups/licences/MFA) + Kibana log analysis at databroker. Recruiters can now see the actual day-to-day verbs.

2. **blockchain-automation** — two existing-pool inflations caught and fixed that would otherwise have kept shipping: (a) "throughput KPIs" (plural) tightened to "transaction-count KPI" per profile's exact wording; (b) "project **market** integrity" — "market" dropped, wasn't in profile. Also added the token-sale method (small portions timed to volume) when you confirmed the real approach.

3. **memecoin-b2b** — **flagship commission bullet added**: the %-of-coins compensation was in the profile but completely invisible in the pool. Now surfaces as "Earned commission as percentage of token supply on each project personally sold." Also upgraded bullets 2 and 3 with your real offering (anti-bot protection / project security / consulting).

4. **trading-education** — tightened from 4 defensive bullets (three of which echoed the gap-label "2 years full-time") down to 3 tight transferable-skill bullets. Notion expertise now elevated (profile said "expert level" twice, pool was burying it).

## Inflation removals (what was in the pool that shouldn't be)

The team caught several unsupported claims already shipping in CVs:

- blockchain-automation bullet 14 "project **market** integrity" → "market" wasn't in profile (profile says "project integrity" only)
- blockchain-automation bullet 2 "throughput KPIs" plural → profile says singular
- memecoin-b2b bullet 6 "Adapted **quickly**" → "quickly" adverb not profile-supported
- trading-education bullet 1 → defensive re-assertion of gap-label duration, not transferable skill
- databroker bullet 3 "team knowledge base" → platform wasn't named (now specifies Confluence per your answer)
- databroker bullet 5 → fully duplicated bullet 1 on channels (dropped)

## Permanent ruling

**16h/day is never cited on the CV.** Shock-value number fails skeptical-recruiter red-team and offers no ATS benefit. Stays in profile as background only.

## Open questions for Kamil (still unanswered)

Consolidated in `questions-for-kamil.md`. Answering more questions unlocks more bullets. Remaining highest-leverage unanswered items by role:

**nordea-it-service-desk** — 20 questions remain. Highest leverage: KB authoring at Nordea, VPN troubleshooting, remote-session tool names, ITIL training, shift rota.

**databroker** — 27 questions. Highest leverage: what Databroker sells, API troubleshooting, SQL use at Databroker, escalation-target names, ticket metrics.

**blockchain-automation** — 35 questions. Highest leverage: commercial outcomes (deal counts), ops-lead artefacts (OKRs, onboarding docs, retros), treasury/custody practices.

**memecoin-b2b** — 36 questions. Highest leverage: pipeline mechanics, CRM used, close rates, client geography, pitch-deck authorship.

**trading-education** — 26 questions. Highest leverage: risk-management discipline, public output, named backtesting tool/data source.

**o2-debt** — 13 questions for Kamil. Shelved unless a target role needs debt/collections signal.

**nhs-covid** — 13 questions. Highest leverage: close-contact elicitation methodology, safeguarding routing, Tier 3 confirmation.

## What I'd do next

1. **Regenerate the 7 existing CV configs** (the `*-most-recent.json` files) against the new pool — the selection algorithm will now pull stronger bullets.
2. **Run the preflight gate** (task 08) on the regenerated PDFs to confirm no new regressions.
3. **Prioritize answering 2–3 questions per role** over the next few days. Even partial answers unlock material upgrades (blockchain-automation commercial outcomes alone would be a huge lift).
4. **Decide whether to cut o2-debt** from the pool entirely (git has the history) or leave dormant.

## Team process retrospective

- **3-agent debate worked well.** Critic + gap-hunter found complementary issues (writing quality vs. coverage). Warden rejected ~25% of proposals for real inflation — not rubber-stamp approvals. No rebuttals triggered; discussion converged cleanly every round.
- **Gap-hunter's archetype framing** (for blockchain-automation especially) was a strong move — thinking about *what next role would cite this* gave sharper gap questions than raw JD matching would have.
- **Warden caught 2 existing-pool inflations** (blockchain-automation "market" and memecoin-b2b "quickly") that would otherwise have kept shipping in CVs for months.
- **The CLI crash path** (issue #49865) that worried us earlier never triggered — no permission prompts bounced across the IPC boundary during the 6 rounds. The session-folder safety net was not needed but is preserved.
