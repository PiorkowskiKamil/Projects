# Role report — nordea-it-service-desk

**Role:** IT Service Desk · Nordea Bank · 2026 – Present
**Current bullets:** 6 · **Reviewed:** all 6

## Biggest insight
**Zero of the 6 current bullets name a concrete L1 action.** No password reset, account unlock, VPN fix, MFA reset, or remote session. Everything is abstracted to "incidents" and "solutions". Recruiters scanning a Nordea service-desk CV look first for concrete L1 verbs — this is the single highest-leverage gap.

---

## Approved rewrites (4)

| id | Current (paraphrased) | Approved rewrite |
|---|---|---|
| 2 | "Managed multi-priority incident queue simultaneously under time pressure" | **"Worked concurrent Helix ticket queues spanning multiple priority levels."** (nit: swap "Worked" → "Handled" for stronger voice) |
| 3 | "Applied technical solutions under time pressure while handling sensitive customer data" | **DROP.** Fully duplicates bullets 1 + 2. Replacement blocked pending Kamil answers on incident categories. |
| 5 | "Communicated technical resolutions clearly to non-technical English-speaking clients" | **"Translated technical fixes into plain English for non-technical banking clients."** |
| 6 | "Triaged and escalated incidents by priority and complexity within Helix" | **"Triaged and escalated incidents in Helix by priority and complexity."** (tightening only) |

## Rejected rewrites (2)

| id | Proposed rewrite | Rejection reason |
|---|---|---|
| 2 | "Worked concurrent Helix ticket queues ... **without dropping SLA timing**." | Profile does not attest any SLA tracking. Inflation. Blocked on Kamil confirming SLA. |
| 4 | "Administered Microsoft 365 and Active Directory **accounts for banking staff**." | Profile lists AD/M365 as skills used at Nordea but doesn't attest Kamil *administers accounts*, nor that users are "banking staff" (profile says "English-speaking clients"). Two unverified inferences. Blocked on Kamil answering M365/AD scope + user-population. |

## Skip (1)
- **id=1** — "Resolved IT incidents for English-speaking clients using Helix in a regulated banking environment." Already strong; three concrete anchors, active verb.

---

## New bullet candidates approved (2)

**1. Phone + email channel (profile-evidenced)**
> "Handled banking client incidents via phone and email, logging resolutions in Helix"

Profile quote: *"Served English-speaking clients in a banking environment via phone and email"* + Helix as confirmed tool. All clauses grounded. **Caveat:** overlaps bullet 1 and bullet 5 — if adopted, one of those needs reframing.

**2. Security-procedure adherence (profile-evidenced)**
> "Adhered to Nordea security procedures when handling sensitive customer data during incident resolution" *(warden suggested "Adhered" over the original "Followed" for verb strength)*

Profile quote: *"Worked with sensitive data in accordance with security procedures"*. **Hard constraint held:** does NOT name frameworks (GDPR / ISO 27001 / DORA / PSD2) — gap-hunter respected this.

---

## 20 open questions for Kamil (blocking further progress)

Full list with source attribution in `questions-for-kamil.md` under `## nordea-it-service-desk`. Grouped by priority:

**Answering these unblocks the strongest rewrites (critical path):**
- **Q1 (Identity & access):** Do you handle AD password resets and account unlocks directly at L1? — #1 gap, unlocks concrete-verb bullet
- **Q4 (M365/AD scope):** Within M365/AD, is your scope only accounts, or also groups / licences / MFA / Intune / GPO? — unblocks id=4 rewrite
- **Q2 (SLA):** Does Helix track SLA targets and has your shift hit them? — unblocks id=2 "SLA" version
- **Q3 (Incident categories):** What are the 2–3 most common incident categories you own? — unblocks id=3 replacement

**Answering these gives you new bullets if yes:**
- Q5–Q7: MFA / shared-mailbox / Teams access · account provisioning · VPN troubleshooting
- Q8–Q10: hardware support · software/licence installation · remote-session tooling (Bomgar / TeamViewer / Quick Assist)
- Q11–Q14: shift handovers / rota · KB authoring at Nordea · post-incident documentation · escalation targets / change management
- Q15–Q16: ITIL induction · named regulatory training (Nordea Way / GDPR / DORA / PSD2)
- Q17: joiner/leaver IT onboarding at Nordea specifically *(onboarding is confirmed at Databroker, but Nordea is a different role — can't transfer)*

**Volume / quantification:**
- Q18: rough ticket volume (per day / shift / month)

---

## Recommended next actions (in order)

1. Kamil answers the 4 critical-path questions (Q1 AD resets, Q4 M365 scope, Q2 SLA, Q3 incident categories) — this alone promotes 3 rewrites from blocked → approved and likely produces 2–3 new strong bullets.
2. Apply the 4 approved rewrites + 2 approved candidates to the bullet pool.
3. Drop bullet id=3 (confirmed redundant).
4. If the phone+email candidate is added, reframe bullet 1 to avoid overlap (shift bullet 1 toward "regulated banking + Helix" and let the new candidate own "phone + email").

---

## Team process notes
- Round 1: bullet-critic + gap-hunter ran in parallel, no collisions.
- Round 2: profile-warden's rejections were well-grounded; 2/6 rewrites blocked on evidence is a healthy rejection rate.
- No rebuttals triggered. Discussion converged cleanly.
