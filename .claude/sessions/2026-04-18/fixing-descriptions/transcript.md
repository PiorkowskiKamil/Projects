# Fixing_Descriptions — transcript

Each entry below is appended by one teammate. Format:

```
## <YYYY-MM-DD HH:MM> — <agent-name> — <role-id or topic> — round <N>

<plain text argument>
```

Keep entries short and specific. Disagreements are welcome. Do not silently concur.

---

## 2026-04-18 14:20 — bullet-critic — nordea-it-service-desk — round 1

General: 6 bullets cover roughly 3 distinct themes. Heavy overlap on "priority/queue" (2 & 6), "English-speaking clients" (1 & 5), "banking/sensitive data" (1 & 3), and "time pressure" (2 & 3). I recommend keeping 4 crisp, distinct themes; the 6th slot should either be filled by gap-hunter with a new theme (e.g. password resets, account provisioning, ticket volume) or dropped.

- skip: bullet id=1 (already good — strong verb, three concrete anchors: Helix, English-speaking clients, regulated banking)
- bullet id=2: hollow quantifier ("multi-priority", "simultaneously"), cliché "under time pressure", no tool named, redundant with bullet 6 → rewrite: "Worked concurrent Helix ticket queues across priority levels without dropping SLA timing." (NOTE: "SLA timing" assumes Helix had SLAs — ask Kamil; if unsupported, fallback: "Worked concurrent Helix ticket queues spanning multiple priority levels.")
- bullet id=3: no-redeem (verb "Applied technical solutions" is empty, "under time pressure" duplicates bullet 2, "sensitive customer data" duplicates bullet 1's "regulated banking". No distinct content left. Recommend dropping and asking Kamil: what specific incident categories did you own? password resets, access requests, VPN, mailbox issues, licence assignment?)
- bullet id=4: wordy filler "within ... environment", no action specificity → rewrite: "Administered Microsoft 365 and Active Directory accounts for banking staff." (NOTE: "accounts" is the conservative M365/AD admin verb; if Kamil did more — group policy, licence assignment, MFA resets — we should swap. Ask.)
- bullet id=5: hollow adjective "clearly", describes a generic duty, redundant "English-speaking" (bullet 1) → rewrite: "Translated technical fixes into plain English for non-technical banking clients."
- bullet id=6: "within Helix" → "in Helix" (tightening), otherwise structurally fine → rewrite: "Triaged and escalated incidents in Helix by priority and complexity."

Open questions for profile-warden / Kamil (do not invent — these are for round 2):
- Any ticket volume number? (tickets/day, tickets/shift, or backlog size)
- SLA targets — does Helix track them, did Kamil's shift hit them?
- M365/AD scope — just accounts, or also groups/licences/MFA/Intune?
- Incident categories — what were the recurring 2–3 request types?

## 2026-04-18 09:00 — gap-hunter — nordea-it-service-desk — round 1

Reasoning backwards from "IT Service Desk at Nordea Bank" — typical JD expectations cluster into seven theme groups. Compared them to the 6 existing bullets.

### Mental model of a typical Nordea IT Service Desk JD
L1 banking helpdesk for internal employees and/or English-speaking external clients. Expected themes: (a) incident lifecycle — intake → triage → resolve → escalate → close; (b) identity & access — AD account provisioning, password resets, group membership, MFA; (c) endpoint + productivity support — M365 (Outlook, Teams, SharePoint, OneDrive), Windows, VPN, remote-work tooling; (d) operational discipline — SLAs, KPIs, shift handover, knowledge base, runbook adherence; (e) regulated-bank specifics — GDPR, data classification, audit trails, segregation of duties; (f) collaboration — L2/L3 escalation, infra teams, change windows; (g) channel handling — phone, email, chat.

### Covered well
- Incident resolution in regulated banking context: bullets 1, 3
- Multi-priority queue handling: bullet 2
- AD + M365 administration (system-level): bullet 4
- English communication to non-technical users: bullet 5
- Triage / escalation inside Helix: bullet 6

### New bullet candidates (profile-evidenced)

1. **Channel coverage — phone + email.** Profile evidence (verbatim): *"Served English-speaking clients in a banking environment via phone and email"*. The current 6 bullets never name the intake channels even though the profile states them explicitly. Most Nordea JDs list phone + email as explicit requirements.
   - Proposed (EN): "Handled banking client incidents via phone and email, logging resolutions in Helix"
   - Proposed (PL): "Obsługiwałem incydenty klientów bankowych telefonicznie i mailowo, rejestrując rozwiązania w Helix"
   - Caveat: overlaps with bullet 1 and bullet 5 — if added, one of them likely needs reframing.

2. **Security-procedure adherence as a standalone theme.** Profile evidence (verbatim): *"Worked with sensitive data in accordance with security procedures"*. Bullet 3 currently fuses "time pressure" + "sensitive data" into a duty statement; the security-procedure dimension deserves its own line for a regulated-bank JD. (Also helps bullet-critic's issue that bullet 3 is a no-redeem.)
   - Proposed (EN): "Followed Nordea security procedures when handling sensitive customer data during incident resolution"
   - Proposed (PL): "Przestrzegałem procedur bezpieczeństwa Nordea przy obsłudze wrażliwych danych klientów podczas rozwiązywania incydentów"
   - Caveat for profile-warden: profile says "security procedures" generically. Do NOT let this get upgraded to named frameworks (GDPR, ISO 27001, DORA, PSD2) unless Kamil explicitly confirms.

### Open questions for Kamil
(bullet-critic already asked: ticket volume, SLA targets, M365/AD scope, incident categories. I will not duplicate — those four stand. Adding orthogonal ones below.)

**Identity & access — the core of L1 at a bank:**
Q1. Do you handle AD password resets and account unlocks yourself, or does that route elsewhere? (This is the #1 most-requested L1 action at any bank helpdesk — its absence from the pool is conspicuous.)

Q2. Do you handle MFA resets, shared-mailbox access, SharePoint / Teams access requests?
Q3. Do you provision or deprovision accounts or add users to AD security groups / distribution lists?

**Endpoint and connectivity:**
Q4. Do you troubleshoot VPN or remote-connectivity issues for staff working off-site?
Q5. Do you support hardware (laptops, peripherals, printers) or is that a separate field team?
Q6. Do you handle software installation or licence allocation (SCCM, Intune, or Nordea-internal tooling)?

**Remote-support tooling:**
Q7. Do you use any remote-control / remote-session tool at Nordea (Bomgar, TeamViewer, SCCM Remote, Quick Assist)? Which? — not currently anywhere in the pool, and a common JD keyword.

**Operational discipline:**
Q8. Do you take part in shift handovers, end-of-shift written reports, or daily stand-ups on the service desk?
Q9. Do you work on-call, weekend, or 24/7 rota?

**Knowledge management:**
Q10. Have you authored or updated any KB articles, runbooks, or resolution guides at Nordea (Helix KB, Confluence, SharePoint)?
Q11. Do you contribute to post-incident or recurrence documentation?

**Escalation targets:**
Q12. When you escalate out of L1, where does it go (named L2 team, infra team, application team, vendor)? Do you stay on the ticket or fully hand off?
Q13. Any involvement in change management (raising change tickets, supporting change windows, CAB attendance)?

**Frameworks / training:**
Q14. Has Nordea given you any ITIL induction or certificate (even an internal module)? ITIL is a recurring JD keyword for bank service desks.
Q15. Any regulatory or security training explicitly named on your Nordea training record (Nordea Way, GDPR module, DORA, PSD2)? Only things named — do not guess.

**Onboarding:**
Q16. Do you run any part of new-joiner IT onboarding (laptop setup, account creation, day-one login)? Or leaver offboarding?

### Biggest single gap
Zero of the 6 bullets name an actual L1 action — no password reset, no account unlock, no VPN fix, no MFA reset, no remote session. Everything is abstracted to "incidents" and "solutions". Recruiters scanning a Nordea service-desk CV look first for the concrete L1 verbs; Q1–Q7 therefore matter most for unlocking stronger bullets.

## 2026-04-18 15:10 — profile-warden — nordea-it-service-desk — round 2

Profile is narrow. Only four factual claims exist for this role: (a) "Served English-speaking clients in a banking environment via phone and email"; (b) "Managed IT tickets in Helix ticketing system"; (c) "Implemented technical solutions under time pressure"; (d) "Worked with sensitive data in accordance with security procedures". Skills table links Helix, Active Directory, Microsoft 365 to Nordea. That is the entire evidence surface.

### Bullet-critic rewrite verdicts
- id=1: SKIP (not rewritten — agree it is already grounded: phone/email → (a), Helix → (b), banking environment → (a))
- id=2 main version ("...without dropping SLA timing."): REJECT — "SLA timing" is not in profile. Critic's own caveat flagged this; inflation avoided by going with the fallback.
- id=2 fallback ("Worked concurrent Helix ticket queues spanning multiple priority levels."): APPROVE — grounded in (b) + existing pool "multi-priority" framing. 9 words. Nit: "Worked" is neutral but lightly passenger-signal; "Handled" would be stronger and still accurate. Non-blocking.
- id=3 drop recommendation: APPROVE — bullet 3's content is fully covered by bullet 1 (banking/sensitive data) and bullet 2 (time pressure). Dropping it is the correct call pending Kamil answers on specific incident categories.
- id=4 ("Administered Microsoft 365 and Active Directory accounts for banking staff."): REJECT — profile does NOT explicitly say he administers "accounts" (it only lists AD/M365 as skills used at Nordea) and does NOT say the users are "banking staff" (profile says "English-speaking clients"). Two unverified inferences in one bullet. Keep original bullet 4 as-is or, if tightening is wanted, use the non-specific: "Administered Microsoft 365 and Active Directory at Nordea." Critic was right to flag — answer must come from Kamil (see Q3 in questions-for-kamil).
- id=5 ("Translated technical fixes into plain English for non-technical banking clients."): APPROVE with nit — reframe of original bullet 5 at the same inference level (profile supports English + client-facing; "non-technical" is a reasonable reading of service-desk client-facing work already in the pool). 10 words. Nit: "Translated" is fine; "banking clients" is directly supported by (a). OK to use.
- id=6 ("Triaged and escalated incidents in Helix by priority and complexity."): APPROVE — pure tightening of existing pool bullet 6; grounded in (b). 10 words.

### Gap-hunter candidate verdicts
- Phone + email channel ("Handled banking client incidents via phone and email, logging resolutions in Helix"): APPROVE — every clause is quoted verbatim from profile (a) + (b). 12 words. Strongest of the two candidates. Only caveat: as gap-hunter noted, this does overlap bullet 1 and bullet 5 — if added to the pool, one of those needs reworking; that is orchestrator's call, not mine.
- Security-procedure adherence ("Followed Nordea security procedures when handling sensitive customer data during incident resolution"): APPROVE with nit — profile (d) directly supports "followed security procedures" + "sensitive data". Nit 1: profile says "sensitive data", not "sensitive customer data" — adding "customer" is a small inference, but it matches existing pool bullet 3 and is consistent with (a). Acceptable. Nit 2: "Followed" is a weak lead verb; "Adhered to" or "Applied" is stronger and equally accurate. Non-blocking. Hard stop confirmed: the candidate does NOT name frameworks (GDPR / ISO 27001 / DORA / PSD2) — gap-hunter respected this constraint, good.

### Gap-hunter open-question verdicts
All 20 open questions (critic's 4 + gap-hunter's 16) → profile is silent. None can be answered from ground truth.

- "Ticket volume number" → profile silent → keep for Kamil
- "SLA targets — does Helix track them" → profile silent → keep for Kamil
- "M365/AD scope — just accounts, or also groups/licences/MFA/Intune" → profile silent → keep for Kamil (directly blocks id=4 rewrite)
- "Incident categories — recurring 2–3 request types" → profile silent → keep for Kamil
- Q1 AD password resets / account unlocks → profile silent → keep for Kamil
- Q2 MFA resets, shared-mailbox, SharePoint/Teams access → profile silent → keep for Kamil
- Q3 Provision/deprovision accounts, AD security groups → profile silent → keep for Kamil
- Q4 VPN / remote-connectivity troubleshooting → profile silent → keep for Kamil
- Q5 Hardware support (laptops, peripherals, printers) → profile silent → keep for Kamil
- Q6 Software installation / licence allocation (SCCM, Intune) → profile silent → keep for Kamil
- Q7 Remote-session tooling (Bomgar, TeamViewer, Quick Assist) → profile silent → keep for Kamil
- Q8 Shift handovers, end-of-shift reports, stand-ups → profile silent → keep for Kamil
- Q9 On-call, weekend, 24/7 rota → profile silent → keep for Kamil
- Q10 KB articles / runbooks at Nordea → profile silent → keep for Kamil (NOTE: profile DOES attest Kamil did KB-adjacent work at Databroker — "Maintained records of recurring issue patterns for team knowledge base" — but that does NOT answer the Nordea question)
- Q11 Post-incident / recurrence documentation at Nordea → profile silent → keep for Kamil
- Q12 Escalation targets (L2 team, stay on ticket?) → profile silent → keep for Kamil
- Q13 Change management / CAB → profile silent → keep for Kamil
- Q14 ITIL induction / certificate → profile silent → keep for Kamil
- Q15 Named regulatory training (Nordea Way, GDPR, DORA, PSD2) → profile silent → keep for Kamil
- Q16 New-joiner IT onboarding / offboarding → profile silent on Nordea onboarding specifically → keep for Kamil (profile DOES attest onboarding duties at Databroker — "Onboarded and trained new employees" — different role; cannot be transferred)

### Summary
4 rewrites approved (id=2 fallback, id=3 drop, id=5, id=6); 2 rewrites rejected (id=2 main "SLA timing" version, id=4 "accounts/banking staff"). Both gap-hunter candidates approved with nits. 0 open questions answered from profile — 20 remain open for Kamil.

## 2026-04-18 14:32 — bullet-critic — databroker — round 1

General: 6 bullets cover 4 themes. Overlaps: channels (phone/email/chat) named twice (bullets 1 & 5), categorisation said three times (2, 6, and implicitly 3). Bullet 4 (onboarded + trained on Jira) is the strongest — surface it higher in any CV that targets collaboration-heavy JDs. Missing any scale metric — no tickets/day, no team-size onboarded, no CSAT.

- skip: bullet id=1 (strong — "Independently diagnosed and resolved" is two strong verbs with autonomy signal, three channels named, English-speaking noted; profile-warden should confirm "Independently" matches actual working style at Databroker)
- skip: bullet id=4 (strong — "Onboarded and trained new team members on support procedures and Jira workflow" is both a team-collaboration signal AND a concrete artefact. Keep as-is.)
- bullet id=2: duty-speak "all ... with full documentation" describes what any support agent would do; redundant categorisation (dupes bullet 6) → rewrite: "Logged client tickets in Jira with reproduction steps for downstream handoff." (NOTE: "reproduction steps" and "downstream handoff" assume a specific workflow — profile-warden to validate; fallback if unsupported: "Logged and categorised incoming client tickets in Jira with resolution notes.")
- bullet id=3: weak verb "Maintained records", but the team-knowledge-base signal is genuinely valuable for collab-heavy JDs → rewrite: "Documented recurring issue patterns into the team knowledge base for reuse." (stronger lead verb, same facts)
- bullet id=5: no-redeem. Fully overlaps bullet 1 — same three channels (phone, email, chat), and "simultaneously" is a hollow quantifier identical to nordea-bullet-2 pattern. "Managed client queries" adds nothing beyond "diagnosed and resolved" already in bullet 1. Recommend dropping the slot and asking Kamil for a distinct theme (ticket volume? first-contact resolution? Polish + English?).
- bullet id=6: weak lead verb "Categorised"; no tool named even though bullets 2 & 4 establish Jira → rewrite: "Prioritised and categorised Jira incidents by type and severity." (verb swap puts the stronger word first, Jira anchor is safe since already established in this role)

Open questions for profile-warden / Kamil (round 2):
- Ticket volume at Databroker — tickets/day, tickets/week, or backlog size?
- How many new hires did Kamil onboard/train (bullet 4)? Solo trainer or co-trainer?
- Knowledge base platform — Confluence, Notion, Jira wiki, internal doc site? (needed to validate id=3 rewrite specificity)
- Any first-contact resolution %, CSAT, or SLA metric tracked?
- Languages served — English only, or also Polish-speaking clients?
- For bullet 2 rewrite: does the Databroker workflow actually involve reproduction steps + handoff to a higher tier, or is Kamil end-to-end on his tickets?

## 2026-04-18 09:20 — gap-hunter — databroker — round 1

Reasoning backwards from "Technical Customer Support at Databroker, 2025–2026". The company name suggests a data / SaaS product; JD archetype is L1–L2 technical customer support for paying users of a data product. Compared typical JD themes to the 6 current bullets.

### Mental model of a typical Technical Customer Support JD (data/SaaS product)
Theme clusters: (a) ticket lifecycle — intake, logging, categorisation, resolution, escalation, closure; (b) multi-channel coverage — phone, email, chat, forum/community; (c) operational discipline — SLAs (first response, resolution), CSAT, FCR, ticket volume, throughput; (d) escalation & collaboration — L2/engineering handoff, bug reports with repro steps, PM syncs, triage calls; (e) product depth — product knowledge, UAT on new releases, feature testing, admin dashboards, log investigation; (f) technical debugging — API errors, auth/rate limits, data validation, browser/env troubleshooting; (g) documentation — customer-facing KB / FAQ / release notes, internal runbooks; (h) people — team-member onboarding AND customer onboarding (two distinct things).

### Covered well
- Independent diagnosis + multi-channel resolution: bullet 1
- Jira ticket logging + documentation: bullet 2
- Internal KB / recurring-issue records: bullet 3
- New-hire onboarding and training: bullet 4
- Concurrent multi-channel handling: bullet 5 (overlaps bullet 1)
- Categorisation + prioritisation: bullet 6 (overlaps bullet 2)

Bullets 1+5 and 2+6 are overlapping pairs — the pool effectively holds four distinct themes across six slots. Two slots are structurally redundant; that in itself is a coverage gap (theme real estate spent on restating, not expanding).

### New bullet candidates (profile-evidenced)

**None.** Profile states exactly four facts about Databroker — *"Independently diagnosed and resolved technical issues for clients"*, *"Handled English-speaking client queries via phone, email, and chat"*, *"Registered and categorised technical tickets in Jira"*, *"Onboarded and trained new employees"* — and all four are already represented in the current pool. No unused profile surface remains to cleanly turn into a new bullet without asking Kamil first.

Flag for profile-warden (not my lane but worth surfacing): current pool bullet 3 (*"Maintained records of recurring issue patterns for team knowledge base"*) and the word "prioritised" in pool bullet 6 are not verbatim-supported by profile text — soft inferences worth auditing in round 2.

### Open questions for Kamil
(Orthogonal to bullet-critic's six questions — I will not duplicate volume, trainer count, KB platform, FCR/CSAT/SLA, English-vs-Polish, or workflow-handoff. Those stand.)

**SLA nuance (cluster c):**
Q1. If there were SLAs (see bullet-critic Q4), were they differentiated by ticket priority (P1 vs P3) or by customer tier (free vs paid / enterprise)? Even a rough shape helps.
Q2. Average handle time tracked? Backlog size you were expected to keep it under?

**Escalation and cross-team (cluster d):**
Q3. When you could not resolve a ticket, where did it go — named L2, engineering, product, a specific person (small company)? Did you stay on the ticket or fully hand off?
Q4. Did you file bug reports into engineering's Jira yourself — with steps to reproduce, logs, priority, severity? Did you own the repro before engineering picked it up?
Q5. Did you attend any cross-functional meetings — weekly bug triage, support/engineering sync, stand-ups?

**Product depth (cluster e):**
Q6. What does Databroker actually sell? (data marketplace? data APIs? a dashboard / analytics product?) — "Technical Customer Support" at a data company implies very different skills than at a SaaS app company; the rest of my suggestions depend on this.
Q7. Did you run UAT / feature testing on new product releases before they shipped to customers? This is a very common Tech Support JD bullet.
Q8. Did you have access to internal admin / back-office dashboards to investigate customer-specific issues (account lookup, usage logs, data traces)?

**Technical debugging (cluster f) — biggest gap:**
Q9. Any API troubleshooting in your day-to-day (4xx/5xx status codes, authentication, rate limits, webhooks)?
Q10. Any log-diving (application logs, Datadog, Kibana, Splunk, Grafana, equivalent)?
Q11. Any SQL / data queries to answer customer questions about their data?
Q12. Any browser devtools / network-tab work to reproduce front-end issues?

**Tooling beyond Jira (cluster b + e):**
Q13. Which chat platform specifically — Intercom, Zendesk, Crisp, LiveChat, HubSpot? Just "chat" is vague; the named tool is an ATS boost.
Q14. Any remote-session / screen-share tool for live debugging with customers (Zoom, Whereby, TeamViewer, Intercom Inbox)?

**Documentation (cluster g):**
Q15. Did you author customer-facing help articles / FAQ / release notes, or only internal team KB? Pool bullet 3 says "team knowledge base" = internal; external-facing KB is a distinct, stronger theme.
Q16. Did you write runbooks / SOPs for the support team itself (beyond the Jira workflow training in bullet 4)?

**Customer onboarding (cluster h) — distinct from new-hire onboarding:**
Q17. Did you do customer onboarding (first-login setup, account provisioning, product walkthroughs) — or was that handled by a separate implementation / CSM team?

**Leadership signals on onboarding (cluster h):**
Q18. When you onboarded new hires, were you the designated onboarding lead / buddy / mentor, or was it ad hoc? Did you own the onboarding checklist or Jira-workflow training document? (This would strengthen bullet 4 from "did training" → "owned the onboarding process".)
Q19. Any mentoring past week 1 — ticket shadowing, QA review of colleagues' tickets, 1:1 coaching?

**Incident trending / product feedback (cluster d+e):**
Q20. Did you produce any recurring-issue report fed back to product or engineering (weekly top-N, monthly trend)? This would convert pool bullet 3 from passive "maintained records" to active "drove product improvements by surfacing X".

### Biggest single gaps
1. **Pool redundancy** — bullets 1&5 and 2&6 are overlapping pairs; effectively only 4 distinct themes in 6 slots.
2. **Zero technical-debugging specifics** — for a role literally titled *Technical* Customer Support at a data company, there is no API, log, SQL, browser devtool, or dashboard anywhere in the bullets. If Kamil did any of this (Q9–Q12), it is the single biggest stack of unlocked evidence.
3. **Zero escalation-target detail** — "resolved" is passive; recruiters want to know what escalated and to whom (Q3–Q4).
4. **No quantifier anywhere** — no ticket volume, no SLA, no CSAT, no FCR, no number of hires onboarded. Any one real metric would lift every bullet in the role.
5. **Customer-onboarding theme absent** — pool bullet 4 is about new-hire onboarding; a Technical Support JD often also expects end-user onboarding (Q17). Worth separating.

## 2026-04-18 15:45 — profile-warden — databroker — round 2

Profile has exactly four factual claims for Databroker: (a) "Independently diagnosed and resolved technical issues for clients"; (b) "Handled English-speaking client queries via phone, email, and chat"; (c) "Registered and categorised technical tickets in Jira"; (d) "Onboarded and trained new employees". Plus the side-fact that Kamil worked at the same company as Mikolaj Dobrzynski. That is the full evidence surface.

### Bullet-critic rewrite verdicts
- id=1: SKIP (critic correctly flagged; "Independently" is directly grounded in (a))
- id=4: SKIP (critic correctly kept as-is; "on support procedures and Jira workflow" is a light specificity-add beyond profile's generic "trained new employees" but stays inside the ticketing-tool context established in (c). Not flagging.)
- id=2 main version ("Logged client tickets in Jira with reproduction steps for downstream handoff."): REJECT — "reproduction steps" and "downstream handoff" are both profile-silent. Profile says nothing about tiered workflows or repro-step authoring. Critic's own caveat confirms this; inflation avoided by going with the fallback.
- id=2 fallback ("Logged and categorised incoming client tickets in Jira with resolution notes."): APPROVE with nit — "Logged and categorised" is a clean synonym for profile (c) "Registered and categorised"; "client tickets" is supported by (b); "resolution notes" is a light inference but reasonable (you cannot satisfy (a) "resolved technical issues" without leaving some form of note). 11 words. Nit: "resolution notes" is the only non-verbatim element — if Kamil confirms the Databroker workflow actually required resolution documentation, this becomes clean.
- id=3 ("Documented recurring issue patterns into the team knowledge base for reuse."): APPROVE with nit — the underlying claim ("recurring issue patterns" + "team knowledge base") is inherited from the existing pool bullet, which is itself soft-grounded (see existing-pool audit below). "For reuse" is a minor amplification but does not introduce new claims beyond the pool. Nit: "Documented ... into the team knowledge base" requires the KB to exist at Databroker — profile does not name one. Conditional on Kamil confirming (see Q3 in critic's list, Q15 in gap-hunter's list). If Kamil says no KB platform existed, both this rewrite AND the pool bullet need rewording.
- id=5 no-redeem (recommend drop): AGREE. Pool bullet 5 ("Managed client queries simultaneously across phone, email, and chat channels") and pool bullet 1 ("Independently diagnosed and resolved technical issues for English-speaking clients via phone, email, and chat") share the same three-channel claim with no added information. "Simultaneously" is a hollow quantifier — same pattern the critic flagged in nordea bullet 2. Drop is the right call. Replacement needs Kamil's input on a distinct theme (volume, FCR%, English vs Polish — see critic's Q1 and Q5).
- id=6 ("Prioritised and categorised Jira incidents by type and severity."): APPROVE with nit — the rewrite is a pure reorder of pool bullet 6's claims, not a new claim. BUT the underlying "prioritised" and "by type and severity" wording is soft-grounded (see existing-pool audit). The rewrite does not make it worse. Nit: if Kamil did not actually assign priority (versus just categorising by what someone else set as priority), then both pool and rewrite need trimming to "Categorised Jira incidents by type" or similar.

### Gap-hunter candidate verdicts
- **Zero candidates this round.** Gap-hunter correctly noted all four profile facts are already represented in the pool and declined to fabricate candidates. Nothing to verdict. Good discipline.

### Existing-pool grounding audit (gap-hunter-flagged items)
Team-lead asked specifically about two items gap-hunter flagged as not-verbatim-backed by profile. Ruling on each:

- **Bullet 3's "team knowledge base"**: SOFT-GROUNDED, needs Kamil confirmation. Profile says Kamil "Registered and categorised technical tickets in Jira" and "Onboarded and trained new employees". Nothing explicit about a team KB, Confluence, Notion, Jira wiki, or internal doc repository at Databroker. The claim is a natural inference from (c) + (d) — a support agent who categorises tickets AND trains colleagues typically leaves something behind — but the specific phrase "team knowledge base" asserts a platform/artefact that profile does not name. Verdict: not clean inflation, but also not clean grounding. Gap-hunter's flag is valid. Recommend keeping the bullet as-is until Kamil answers critic's Q3 (KB platform name) + gap-hunter's Q15 (internal vs external KB). If Kamil confirms a KB existed, the bullet can be strengthened with the platform name; if not, rewording to "Maintained resolution notes on recurring issue patterns for team reference" (platform-agnostic) is safer.
- **Bullet 6's "prioritised"**: SOFT-GROUNDED, needs Kamil confirmation. Profile (c) says "Registered and categorised technical tickets in Jira" — explicitly "categorised", explicitly not "prioritised". The two verbs often travel together in ticketing workflows but are distinct actions. If Kamil was responsible for setting priority (P1/P2/P3, or severity levels) on incoming tickets, "prioritised" is accurate; if priority was set by the client or auto-assigned by Jira intake rules, "prioritised" overstates Kamil's role. Additionally "by type and severity" assumes severity was a tracked field — profile silent. Gap-hunter's flag is valid. Recommend asking Kamil whether he set priority himself (new Kamil question added below). Until answered, weakest-accurate is "Categorised Jira incidents by type" (pool without "prioritised" and without "severity").

### Gap-hunter open-question verdicts
All 26 open questions (critic's 6 + gap-hunter's 20) → profile is silent. None can be answered from ground truth. Listing each:

Critic's 6:
- "Ticket volume at Databroker" → profile silent → keep for Kamil
- "How many new hires onboarded; solo or co-trainer" → profile silent → keep for Kamil
- "Knowledge base platform (Confluence/Notion/Jira wiki/other)" → profile silent → keep for Kamil (blocks id=3 rewrite)
- "FCR %, CSAT, SLA tracked" → profile silent → keep for Kamil
- "Languages served — English only or also Polish" → profile silent on Polish (profile (b) names English but does not exclude Polish) → keep for Kamil
- "Reproduction steps + handoff workflow for id=2" → profile silent → keep for Kamil (blocks id=2 strong rewrite)

Gap-hunter's 20:
- Q1 SLA differentiation (priority / tier) → profile silent → keep for Kamil
- Q2 Average handle time; backlog cap → profile silent → keep for Kamil
- Q3 Escalation target (L2/eng/product/vendor; stay on or hand off) → profile silent → keep for Kamil
- Q4 Bug reports into engineering Jira with repro + logs → profile silent → keep for Kamil
- Q5 Cross-functional meetings (bug triage, sync, stand-ups) → profile silent → keep for Kamil
- Q6 What does Databroker actually sell → profile silent (only side-fact: same company as Mikolaj Dobrzynski) → keep for Kamil
- Q7 UAT / feature testing on pre-release builds → profile silent → keep for Kamil
- Q8 Internal admin / back-office dashboard access → profile silent → keep for Kamil
- Q9 API troubleshooting (4xx/5xx, auth, rate limits, webhooks) → profile silent → keep for Kamil
- Q10 Log-diving (Datadog/Kibana/Splunk/Grafana) → profile silent → keep for Kamil
- Q11 SQL / data queries at Databroker → profile lists SQL as a confirmed skill but does NOT tie it to Databroker (skill evidence is "Open Mind Property, stated in profile"). Keep for Kamil — cannot transfer unrelated skill evidence to Databroker bullets.
- Q12 Browser devtools / network tab → profile silent → keep for Kamil
- Q13 Chat platform name (Intercom/Zendesk/Crisp/LiveChat/HubSpot) → profile silent → keep for Kamil
- Q14 Remote-session / screen-share tool → profile silent → keep for Kamil
- Q15 Customer-facing KB vs internal-only → profile silent → keep for Kamil (relates to bullet 3 audit)
- Q16 Runbooks / SOPs for support team → profile silent → keep for Kamil
- Q17 Customer onboarding (vs new-hire onboarding) → profile silent on customer onboarding specifically; profile (d) is employee-only → keep for Kamil
- Q18 Designated onboarding lead / buddy / owned checklist → profile silent on formality → keep for Kamil
- Q19 Mentoring past week 1 (ticket shadowing, QA review) → profile silent → keep for Kamil
- Q20 Recurring-issue report fed to product / engineering → profile silent → keep for Kamil

### Summary
4 rewrites approved (id=2 fallback with nit, id=3 with nit, id=5 drop, id=6 with nit); 1 rewrite rejected (id=2 main "reproduction steps for downstream handoff"). id=5 no-redeem verdict: AGREE. Gap-hunter candidates: 0 proposed, nothing to verdict. Existing-pool grounding issues confirmed: bullet 3 "team knowledge base" (soft, needs Kamil) and bullet 6 "prioritised" (soft, needs Kamil). 0 open questions answered from profile — 26 remain open for Kamil (plus 1 new question I am adding on whether Kamil set priority himself).

## 2026-04-18 14:50 — bullet-critic — blockchain-automation — round 1

General: 14 bullets, quite strong on the whole compared to nordea/databroker. This role has three genuine gold bullets (7, 8, 10) with concrete numbers and strong verbs — those are the crown jewels and must not be touched. Main problems cluster in bullets 3, 6, 11, 13, 14 (weak verbs, hollow phrases, or vague outcome). No severe redundancy the way nordea/databroker had — the 14 bullets are well differentiated across six coherent tracks: operations (1), QA (2, 3), infra (4, 5, 6), leadership (7, 8, 9), b2b (10, 13), research/automation (11, 12), and market-making (14).

Separately: CV_Generation.md persistent violation #9 ("self-undermining disclaimers") is already complied with — none of the bullets say "no coding required" or similar. Good.

- skip: bullet id=1 (grounded — "Operated and configured third-party automation software for on-chain Solana transactions" — two verbs, Solana anchor, honest scope. The phrase "third-party automation software" is honest about the fact that Kamil didn't write the automation; that matters for calibration.)
- skip: bullet id=2 (strong — "Designed test cases ... to optimise transaction throughput KPIs" names the QA artefact and the measured outcome)
- skip: bullet id=4 (strong — "dedicated AWS and VPS servers for resource-intensive automation workloads" — two named infrastructures and a concrete reason)
- skip: bullet id=7 (gold — 10-person team, four action verbs, KPI outcome, all in 14 words. Lead bullet for any leadership-weighted CV.)
- skip: bullet id=8 (gold — "Recruited and managed 30-person Solana operations group" — 7 words, team size named, domain anchored, do NOT touch)
- skip: bullet id=9 (good — "Resolved team conflicts and enforced performance standards across both groups" — ties bullets 7 and 8 together with an active verb pair, 10 words)
- skip: bullet id=10 (gold B2B — "Sourced and negotiated limited-supply software licences with business owners" — two strong B2B verbs, scarcity framing, named counterparty type)
- skip: bullet id=12 (strong — "Configured Discord message automation workflows for project whitelisting" — clean noun stack + concrete goal)

- bullet id=3: odd phrasing "Iterated test results" (you iterate ON results, not THE results); "improve outcomes" is hollow → rewrite: "Analysed test results to isolate performance bottlenecks and tune automation throughput." (stronger lead verb "Analysed", "isolate" is more precise than "identify", and "tune automation throughput" ties directly to bullet 2's throughput KPI so the two bullets now form a coherent QA pair rather than restating each other)
- bullet id=5: passive lead verb "Managed"; no node type named → rewrite: "Built and maintained proxy infrastructure and Solana RPC node configuration for automation systems." (NOTE: "Solana RPC node" is a specific inference — the role is Solana-specific per bullet 1, and RPC nodes are the standard node type third-party Solana automation connects to. Profile-warden to confirm Kamil actually configured RPC nodes vs. validator nodes vs. just point-and-click paid RPC endpoints from Helius/QuickNode. If unsupported, fallback: "Configured and maintained proxy infrastructure and on-chain node setup for automation systems.")
- bullet id=6: two-verb stack "Read and applied" is weak; trailing "independently" is awkwardly placed → rewrite: "Self-taught proxies, nodes, bots, and on-chain mechanics from technical documentation without external training." (stronger "Self-taught" lead verb, preserves all four concrete nouns, moves the autonomy claim forward. 13 words.)
- bullet id=11: "eliminate blind spots" sounds self-congratulatory without evidence → rewrite: "Researched NFT projects via structured Twitter search queries for systematic coverage." (10 words — drops the self-praise phrase, keeps the genuinely interesting methodology of structured search queries)
- bullet id=13: "Met with" is a passenger verb; "discuss collaboration and product fit" is soft → rewrite: "Engaged project owners via calls and chat to scope collaboration and assess product fit." (14 words — "Engaged" + "scope" + "assess" is three active verbs replacing one weak one; preserves channels and topics exactly)
- bullet id=14: hollow adjective "carefully" + abstract outcome "protect project market integrity" without method → rewrite: "Paced token sale releases to avoid flooding secondary markets and preserve project integrity." (NOTE: "Paced ... releases ... avoid flooding secondary markets" is an inference about HOW market integrity was protected — the usual lever is drip sales or vesting. Profile-warden must confirm Kamil used timed/partial release rather than, e.g., an OTC arrangement. If unsupported, fallback: "Managed timing of token sale releases to preserve project market integrity." — still more concrete than original but stays abstract on method.)

Open questions for profile-warden / Kamil (round 2):
- Bullet 14: which project(s) exactly? His own, a client's, or as B2B partner? What specific tool/method protected market integrity — drip sale, vesting schedule, OTC, manual timing?
- Bullet 5: was "node configuration" actually setting up RPC nodes, or running validator nodes, or just configuring paid RPC endpoints from Helius/QuickNode/Triton?
- Bullet 2/3: any concrete throughput improvement number — % gain, tx/sec, mint-rate delta?
- Bullet 10: what kind of software — bots, proxy packs, Discord scripts, scanners? Any specific named tools Kamil can now safely identify?
- Bullet 11: approximate number of NFT projects researched/evaluated over the period? (any scale number would unlock this bullet)
- Bullet 12: Discord automation — which tooling? custom Discord.py bots, Autocode, Zapier, third-party bots (MEE6, Dyno)?
- Bullet 6: during what period was the self-teaching concentrated — start of the 2021–2023 run, or ongoing? (helps frame it next to the 2023–2025 trading-education gap role)
- Bullets 7 and 8: did the two groups (10-person testing, 30-person Solana ops) overlap in time or were they sequential? Any product/project names still mentionable now?

## 2026-04-18 09:30 — gap-hunter — blockchain-automation — round 1

Independent-operator framing has no JD archetype — so I reasoned backwards from "what kind of *next role* would cite this experience?". The 14 bullets plausibly feed four distinct target archetypes; gaps differ per target.

### Target-role archetypes this experience feeds into
1. **Junior DevOps / Cloud Ops / Automation Ops** — operates SaaS + infra, configures servers, manages proxies/nodes
2. **Manual QA / Software Testing** — designed test cases, iterated KPI-driven cycles
3. **Operations / Team lead** — 10-person + 30-person groups, recruitment, delegation, KPI enforcement
4. **Web3 community manager or B2B sales for Web3 products** — Discord workflows, project-owner meetings, licence negotiation

A given CV will lean toward one archetype — but the pool should have enough coverage that any of the four can be spun up.

### Covered well (by archetype)
- Archetype 1 (DevOps): bullets 1, 4, 5, 6 (four bullets — solid)
- Archetype 2 (QA): bullets 2, 3 (two bullets — thin but coherent)
- Archetype 3 (Ops lead): bullets 7, 8, 9 (three bullets — this is the strongest track, has the role's only quantified claims)
- Archetype 4 (Web3 B2B / community): bullets 10, 11, 12, 13, 14 (five bullets — widest coverage)

### New bullet candidates (profile-evidenced)

1. **Investment-decision involvement by the 10-person group.** Profile evidence (verbatim): *"Cooperated on software testing **and investment decisions**. Focus: testing and NFT investment research."* Pool bullet 7 compresses the group's role to "software testing" only — the *investment research* dimension is profile-verbatim but lost.
   - Proposed (EN): "Co-led NFT investment research with 10-person group alongside software testing work"
   - Proposed (PL): "Współprowadziłem badania inwestycyjne projektów NFT z 10-osobową grupą obok prac testowych"
   - Caveat: "Co-led" matches "cooperated on ... decisions"; do NOT upgrade to "directed" or "ran the investment thesis".

2. **Hand-picked trusted members received early licences.** Profile evidence (verbatim): *"Hand-picked trusted members and gave them early licences to test and promote the business. Licences were in limited supply."* Not in pool. Distinct from bullet 10 (sourcing licences FROM owners) — this is distributing them TO trusted members (early-access / partner-enablement theme).
   - Proposed (EN): "Granted trusted hand-picked members early access to limited-supply licences for testing and promotion"
   - Proposed (PL): "Przekazywałem zaufanym wybranym członkom wczesny dostęp do limitowanych licencji do testów i promocji"
   - Caveat for profile-warden: "product" / "offering" — profile says "business"; safest wording is to avoid both.

3. **"Hands-off once configured" — the operational outcome of the Discord automation.** Profile evidence (verbatim): *"This was hands-off once configured"*. Pool bullet 12 describes the configuration work but loses the distinctive outcome (ran unattended after setup). Closest thing the role has to a quantifier-adjacent achievement.
   - Proposed (EN): "Configured Discord whitelisting automation to run unattended once deployed"
   - Proposed (PL): "Skonfigurowałem automatyzację whitelistowania na Discordzie do działania bez nadzoru po wdrożeniu"
   - Orchestrator decision: could replace bullet 12 or pair with it. "Unattended" is a direct synonym for profile's "hands-off".

4. **Transaction-count is the specific KPI, not generic "throughput".** Profile evidence (verbatim): *"KPI was number of transactions sent"*. Pool bullet 2 says "transaction throughput KPIs" (plural, abstract). This is a tightening, not a new bullet — flagged for orchestrator synthesis.
   - Proposed tightening (EN): "Designed test cases to optimise the automation's transaction-count KPI on Solana"
   - Value: swaps a generic plural for the single metric the profile actually names.

### Open questions for Kamil
Clustered by archetype; orthogonal to bullet-critic's 8 questions (tool specificity on 14/5/10/12, throughput numbers on 2-3, NFT project count on 11, timing on 6 and 7+8). Not duplicating those.

**Cluster A — DevOps/Cloud Ops archetype:**
Q1. Which AWS services specifically — EC2, Lightsail, S3, CloudWatch — or just generic compute instances? Which Linux distro (Ubuntu, Debian, Amazon Linux)?
Q2. Which VPS provider — Hetzner, DigitalOcean, Contabo, OVH, Vultr? "VPS" alone is vague for ATS.
Q3. Proxy stack — residential vs datacenter vs ISP proxies? Named provider (Bright Data, Smartproxy, IPRoyal, Soax)?
Q4. Any monitoring / alerting in place (Grafana, Datadog, even a simple cron + bash + Discord webhook)?
Q5. Did you ever SSH into your servers for live debugging, or was everything panel-driven? Any shell-scripting for tiny glue tasks (restart-bot.sh, log-rotate, cron)?
Q6. Did you use version control (git) for config files, env files, or scripts? Even a private repo?

**Cluster B — QA / software testing archetype:**
Q7. Did you keep test-case documentation (spreadsheet, Notion table) — any repeatable test-plan format?
Q8. Any regression testing when the tool vendor shipped updates — did you re-run old cases before rolling to production?
Q9. Did you produce written test reports for the vendor ("we found X under condition Y"), or was feedback verbal/chat only?
Q10. Any structured bug reports upstream to the vendor with repro steps, environment details, logs?

**Cluster C — Operations / Team lead archetype:**
Q11. Did you define OKRs / weekly targets / written goals for either group, or was performance assessed informally?
Q12. Onboarding for new group members — written doc, checklist, Loom-style walkthrough — or purely 1:1 mentoring?
Q13. Any weekly/monthly group review — stand-ups, retros, post-mortems when a project under-performed?
Q14. How did you track group-wide performance (shared dashboard, Notion, Google Sheet, pinned Discord channel)?
Q15. Did you delegate specific responsibility domains (one member owned "scouting", another "test-case writing") or was work undifferentiated?

**Cluster D — Web3 community / B2B sales archetype:**
Q16. Any Discord server moderation (not automation — moderating your own group's server: enforcing rules, handling complaints, banning)?
Q17. Written outreach scripts / templates when messaging project owners (cold DM template, one-pager, sales deck)?
Q18. How many project owners did you pitch in total? How many converted? Rough orders-of-magnitude fine.
Q19. Any commercial outcomes you are comfortable citing — total revenue, number of projects closed, total licence deals signed? Even rough ranges ("mid five figures EUR in 2022") would land.

**Cluster E — Risk / custody / commercial hygiene:**
Q20. Wallet security practices — hot/cold segregation, hardware wallet, seed-phrase custody? Any ops-security discipline worth surfacing on a CV?
Q21. Funds / treasury management — group-treasury wallets or personal-only?
Q22. Any compliance / KYC awareness on token-sale buyers (AML, US-persons exclusion)?
Q23. Profile says payment was *"a percentage of the total coins in each project he was responsible for selling"* — that's a commission/sales outcome. Did you handle conversion to fiat, tax reporting in PL, bookkeeping? A sales-compensation angle is entirely absent from the pool.

**Cluster F — Data / analytics (relevant if a Data Ops archetype becomes a fifth target):**
Q24. Any on-chain analytics — Dune Analytics, Flipside, Nansen, Solscan, Solana Explorer — to analyse project performance?
Q25. Any spreadsheet-heavy analysis — tracking wallet P&L, transaction-volume cohort analysis, project-ROI modelling?

**Cluster G — Technical-depth nuance (profile hard rule — carefully):**
Profile explicitly states you did NOT code the automation software or bots. Fully respected. But:
Q26. Did you ever write *any* code — shell glue, Python scripts, JavaScript console snippets, browser extensions? Small scripts matter for ATS; they are not "building bots from scratch".
Q27. Did you read bot source code (open-source or vendor-shared) to understand behaviour, even without modifying it? "Read source" is a softer but legitimate technical-depth signal.

### Biggest single gaps
1. **Zero quantifier across 14 bullets except team sizes.** Volume-first ops (transaction KPI, multiple projects, limited-supply licences) with no number is the single loudest gap. Q18, Q19, and specific throughput (see bullet-critic's Q2/3) would each lift the role materially.
2. **Tool specificity black hole.** "Automation software", "VPS servers", "proxies", "nodes", "Discord automation" are all un-named. Even 1–2 named tools from each category would double the ATS surface of this role (bullet-critic covers this — I echo, not duplicate).
3. **Zero coding / scripting signal despite 2 years of automation work.** The hard rule ("did not build the bots") is respected. But Q5, Q6, Q26 probe the legitimate middle ground — shell scripts, cron, git, small glue code — which a 2-year automation operator typically accumulates. Right now the pool understates technical fluency honestly.
4. **Commission / revenue angle is invisible.** Profile explicitly confirms % -of-coins payment for the memecoin role (see memecoin entry, profile line 124), and this role had licence-sale economics. Concrete sales/commission evidence is nowhere in the pool. Q19, Q23.
5. **Ops-lead artefacts invisible.** Managing 40 people across two groups over 2 years without any usual ops-lead artefacts (onboarding doc, review cadence, shared tracker) would be unusual. Q11–Q15 probe whether real artefacts exist to surface.

### Flags for profile-warden
- Pool bullet 2 "transaction throughput KPIs" (plural) softly overstates profile's single-KPI claim ("KPI was number of transactions sent"). Minor; my proposed candidate #4 tightens this.
- Pool bullet 14 "to protect project **market** integrity" — profile verbatim says "to protect project integrity", without "market". The word "market" adds a financial-hygiene shading that profile does not. Borderline — worth your eye.
- Pool bullet 7 "held members accountable to KPIs": "KPIs" (plural) is supported by profile's "did not underperform on any metric" — reasonable mapping. Clean.
- Pool bullet 11 "eliminate blind spots" matches profile verbatim. Clean. (bullet-critic is rewriting this for style; the claim itself is grounded.)

## 2026-04-18 16:20 — profile-warden — blockchain-automation — round 2

Profile evidence surface is unusually rich for this role (section 3 of profile.md is the longest). Key verbatim facts I will anchor verdicts to: (a) "Used automation software ... he used the software, he did not create or develop it"; (b) "Designed tests for the software himself to optimise KPIs — the KPI was number of transactions sent" (note: plural "KPIs" in clause 1, singular "the KPI" in clause 2); (c) "Iterated through test results to improve outcomes"; (d) "Configured and rented dedicated AWS and VPS servers"; (e) "Read technical documentation on proxies, nodes, bots, and on-chain transaction mechanics independently"; (f) 10-person group "Cooperated on software testing and investment decisions. Focus: testing and NFT investment research"; (g) 30-person group "the best batters on Solana ... operations group"; (h) Discord automation "This was hands-off once configured"; (i) Research "structured search queries in advance to eliminate blind spots — ensured comprehensive project discovery"; (j) "Hand-picked trusted members and gave them early licences to test and promote the business. Licences were in limited supply"; (k) "Met with project owners via calls and chat"; (l) "Managed token sale strategy carefully to protect project integrity" — NOTE: profile says "project integrity", NOT "project market integrity"; (m) "Resolved conflicts within teams. Delegated tasks. Ensured team members did not underperform on any metric"; (n) hard rule: "Did not build or code the automation software. Did not create the bots from scratch". Skills table adds "Proxies & node infrastructure: hands-on configuration".

### Bullet-critic rewrite verdicts
- id=1: SKIP (honest scope on third-party software — critical for compliance with profile rule (n))
- id=2: SKIP (critic kept — but see existing-pool flag 1 below: "KPIs" plural vs singular)
- id=4: SKIP (grounded in (d))
- id=7, 8, 9, 10, 12: SKIP (critic kept as gold/strong — all grounded; bullet 10 grounded in licence B2B discussions in (j) context; bullet 12 grounded in Discord automation section)

- id=3 ("Analysed test results to isolate performance bottlenecks and tune automation throughput."): APPROVE with nit — "Analysed" is a clean synonym for (c) "Iterated through". "Isolate performance bottlenecks" is retained from pool (was "identify") — defensible since profile flags software as "resource-intensive" in (d). 12 words. Nit: "tune automation throughput" echoes the same "throughput" framing I'm flagging as soft in bullet 2 (see existing-pool flag 1). If orchestrator accepts gap-hunter's candidate #4 and tightens bullet 2 to "transaction-count KPI", this rewrite should similarly read "tune automation transaction count" or "tune transaction output". Non-blocking.
- id=5 main ("Built and maintained proxy infrastructure and Solana RPC node configuration for automation systems."): REJECT — "Solana RPC node" is a specific node-type inference not in profile. Profile mentions "nodes" generically in (e) + Discord section, and skills table says "Proxies & node infrastructure: hands-on configuration". Node type (RPC vs validator vs paid endpoint like Helius/QuickNode/Triton) is unknown. Critic's own caveat confirms; must wait for Kamil's answer (critic's Q2).
- id=5 fallback ("Configured and maintained proxy infrastructure and on-chain node setup for automation systems."): APPROVE — "Configured" is verbatim from profile skills table. "On-chain node setup" is the right level of abstraction — honest about node work without over-specifying type. 12 words. No nit.
- id=6 ("Self-taught proxies, nodes, bots, and on-chain mechanics from technical documentation without external training."): APPROVE — "Self-taught" is a clean verb for (e) "Read technical documentation ... independently". Noun list is verbatim. "Without external training" is reasonable paraphrase of "independently". 13 words. Good.
- id=11 ("Researched NFT projects via structured Twitter search queries for systematic coverage."): APPROVE — all clauses grounded in (i). "Systematic coverage" is a clean paraphrase for "comprehensive project discovery". 10 words. Nit (non-blocking): I note that "eliminate blind spots" IS verbatim profile wording — critic swapped it for style reasons, not for grounding reasons. Either version would pass profile-warden; this is orchestrator's pick.
- id=13 ("Engaged project owners via calls and chat to scope collaboration and assess product fit."): APPROVE — "project owners via calls and chat" is verbatim from (k). "Scope collaboration and assess product fit" is a reasonable reframe of pool's "discuss collaboration and product fit" (itself already in the pool, not a new claim). 14 words — at cap. Good. Nit: "Engaged" is a light upgrade from profile's "Met with" — within acceptable reframe range.
- id=14 main ("Paced token sale releases to avoid flooding secondary markets and preserve project integrity."): REJECT — "Paced ... releases" implies a specific drip / timed-release method; "avoid flooding secondary markets" implies a specific market-making concern. Profile (l) says ONLY "Managed token sale strategy carefully to protect project integrity" — method is unspecified. Critic's caveat confirms; wait for Kamil's Q1 answer.
- id=14 fallback ("Managed timing of token sale releases to preserve project market integrity."): REJECT — two problems. (1) "Timing of ... releases" is still a specific method inference beyond profile's "strategy"; profile does not state timing as the lever. (2) "Project market integrity" adds "market" to profile's "integrity" — this is gap-hunter's existing-pool flag #2. The fallback imports the very inflation flag I'm confirming in the existing-pool audit. If critic drops "market" AND softens "timing of ... releases" back to "strategy", the version "Managed token sale strategy to preserve project integrity." (9 words) would APPROVE. That minor tightening of the pool (removing "carefully" which is indeed hollow) is the safe landing spot. Both rewrite attempts blocked until Kamil answers critic's Q1 on method (drip/vesting/OTC/manual timing).

### Gap-hunter candidate verdicts
- Investment-decision dimension ("Co-led NFT investment research with 10-person group alongside software testing work"): APPROVE — (f) directly supports both legs: "Cooperated on software testing and investment decisions. Focus: testing and NFT investment research". "Co-led" is a defensible reframe of "cooperated on ... decisions" + group hand-picked-by-Kamil framing. Gap-hunter's own constraint respected (no "directed" / "ran the thesis"). 12 words. Good.
- Hand-picked early-licence distribution ("Granted trusted hand-picked members early access to limited-supply licences for testing and promotion"): APPROVE — every clause traces to (j). "Granted" = "gave"; "trusted hand-picked members" = profile verbatim (reordered); "early access to limited-supply licences" = "early licences" + "limited supply"; "for testing and promotion" = "to test and promote the business". Gap-hunter's caveat respected ("product"/"offering" avoided). 13 words. Clean.
- Hands-off once configured ("Configured Discord whitelisting automation to run unattended once deployed"): APPROVE — pool bullet 12 + (h) directly support. "Unattended" is a direct synonym for "hands-off" as gap-hunter noted. "Once deployed" is a light shift from profile's "once configured" but both point to the operational cut-over; acceptable. 9 words. Good. Orchestrator call whether to replace or pair with bullet 12 — not my lane.
- Transaction-count tightening of bullet 2 ("Designed test cases to optimise the automation's transaction-count KPI on Solana"): APPROVE — directly resolves the existing-pool flag on bullet 2. (b) clause 2 explicitly names "the KPI was number of transactions sent" (singular, count). "Transaction-count KPI on Solana" captures both the singular metric and the chain. 11 words. Strongly recommend orchestrator adopt this tightening.

### Existing-pool grounding audit (gap-hunter-flagged items)
- **Bullet 2 "throughput KPIs" (plural)**: SOFT OVER-CLAIM, confirm gap-hunter's flag. Profile (b) has split language — clause 1 says "optimise KPIs" (plural), clause 2 says "the KPI was number of transactions sent" (singular, definite). The definite singular in clause 2 is the more specific claim; clause 1 is the looser framing. "Throughput" further reframes count as rate — profile uses neither "throughput" nor "rate". Gap-hunter's candidate #4 tightens this correctly to "transaction-count KPI". Recommend orchestrator adopt.
- **Bullet 14 "project market integrity"**: CONFIRMED INFLATION, confirm gap-hunter's flag. Profile (l) verbatim: "protect project integrity" — no "market". Adding "market" shifts meaning toward specific financial-hygiene concerns (secondary-market flooding, price impact) that profile does not name. This is a clean grounding failure, not a borderline case. Recommend removing "market" from pool bullet 14 regardless of whether a rewrite lands. Weakest-accurate pool wording: "Managed token sale strategy carefully to protect project integrity" (verbatim profile with existing pool structure).
- **Bullet 7 "accountable to KPIs" (plural)**: CLEAN, confirm gap-hunter's assessment. Profile (m) says "did not underperform on any metric" — "any" implies multiple metrics existed. Profile (f) confirms the 10-person group had two focus areas (testing + NFT investment research), so multiple KPIs across those domains is consistent. Clean mapping.

### Gap-hunter open-question verdicts
All 35 open questions (critic's 8 + gap-hunter's 27) → profile is effectively silent on all of them. Detail below.

Critic's 8:
- "Bullet 14: which project(s)? tool/method for market integrity?" → profile silent on method → keep for Kamil (blocks id=14)
- "Bullet 5: RPC vs validator vs paid endpoint?" → profile silent → keep for Kamil (blocks id=5 strong version)
- "Bullet 2/3: concrete throughput %, tx/sec, mint-rate delta" → profile silent on numbers → keep for Kamil
- "Bullet 10: what kind of software — bots/proxy packs/Discord scripts/scanners; named tools?" → profile silent on specific tool names → keep for Kamil
- "Bullet 11: approximate number of NFT projects researched" → profile silent → keep for Kamil
- "Bullet 12: Discord automation tooling name" → profile silent on specific tool → keep for Kamil
- "Bullet 6: when within 2021–2023 was self-teaching concentrated" → profile gives the full period but not within-period timing → keep for Kamil
- "Bullets 7 and 8: did groups overlap temporally; any project names" → profile silent on temporal ordering and project names → keep for Kamil

Gap-hunter's 27:
- Q1 AWS services (EC2/Lightsail/S3/CloudWatch); Linux distro → profile silent → keep for Kamil
- Q2 VPS provider named (Hetzner/DigitalOcean/Contabo/OVH/Vultr) → profile silent → keep for Kamil
- Q3 Proxy stack (residential/datacenter/ISP; provider name) → profile silent → keep for Kamil
- Q4 Monitoring/alerting (Grafana/Datadog/cron+webhook) → profile silent → keep for Kamil
- Q5 SSH debugging / shell scripting → profile silent → keep for Kamil
- Q6 Version control (git) → profile silent → keep for Kamil
- Q7 Test-case documentation format → profile silent on format → keep for Kamil
- Q8 Regression testing on vendor updates → profile silent → keep for Kamil
- Q9 Written test reports to vendor → profile silent → keep for Kamil
- Q10 Structured bug reports upstream → profile silent → keep for Kamil
- Q11 OKRs / weekly targets / written goals → profile silent → keep for Kamil
- Q12 Onboarding documentation for new group members → profile silent → keep for Kamil
- Q13 Weekly/monthly group reviews, stand-ups, retros → profile silent → keep for Kamil
- Q14 Group-wide performance tracking tool → profile silent → keep for Kamil
- Q15 Delegation of responsibility domains → PARTIAL ANSWER: profile (m) confirms "Delegated tasks" and profile (f)+(g) confirms the two groups had distinct focus areas ("testing + NFT investment research" vs "operations group"). This CONFIRMS group-level domain separation but is silent on intra-group role differentiation. Cannot be converted to a clean candidate without Kamil's input on intra-group specifics; keep for Kamil with note that group-level delegation is already evidenced.
- Q16 Discord server moderation (own server) → profile silent → keep for Kamil
- Q17 Written outreach scripts / cold DM templates → profile silent → keep for Kamil
- Q18 Pitch count / conversion rate → profile silent → keep for Kamil
- Q19 Commercial outcomes (revenue, deals closed, licence count) → profile silent on numbers → keep for Kamil
- Q20 Wallet security practices (hot/cold, hardware wallet, seed custody) → profile silent → keep for Kamil
- Q21 Treasury management (group vs personal) → profile silent → keep for Kamil
- Q22 Compliance / KYC / AML awareness → profile silent → keep for Kamil
- Q23 Fiat conversion / tax / bookkeeping (profile confirms commission structure in memecoin role only) → profile silent for blockchain-automation role; memecoin role has separate % -of-coins claim → keep for Kamil (blockchain-automation-scoped)
- Q24 On-chain analytics (Dune/Flipside/Nansen/Solscan/Solana Explorer) → profile silent → keep for Kamil
- Q25 Spreadsheet-heavy analysis (P&L / cohort / ROI) → profile silent → keep for Kamil
- Q26 Any code written (shell/Python/JS/browser extension/small scripts) → profile rule (n) bans "build bots from scratch" and "code the automation software"; SILENT on small glue scripts → keep for Kamil (careful framing required — see note)
- Q27 Reading bot source code without modifying → profile (e) mentions reading "technical documentation"; profile SILENT on reading "source code" specifically → keep for Kamil

### Summary
5 rewrites approved (id=3 with nit, id=5 fallback, id=6, id=11, id=13); 3 rewrite versions rejected (id=5 main "Solana RPC node", id=14 main "paced / avoid flooding secondary markets", id=14 fallback "timing / project market integrity"). All 4 gap-hunter candidates approved clean. Existing-pool grounding issues: bullet 2 "throughput KPIs" plural CONFIRMED soft (use candidate #4 tightening); bullet 14 "project **market** integrity" CONFIRMED inflation (drop "market"); bullet 7 "KPIs" plural CONFIRMED clean (gap-hunter's own read was right). 0 open questions fully answered from profile — 35 remain open for Kamil (1 of which, gap-hunter Q15, is partial-answered at group level only).

## 2026-04-18 15:10 — bullet-critic — memecoin-b2b — round 1

General: 6 bullets, moderate quality. One real anchor ("5-person specialist team" in bullet 1) — every other bullet is generic B2B sales language that could apply to anyone in any industry. No crypto-specific framing, no deal count, no revenue, no named product. The role description says "Crypto Venture (Independent)" but zero bullets reflect the crypto/memecoin context. Two bullets (4 and 5) both cover "client communication during delivery" with slightly different angles — borderline redundant.

Critical observation for profile-warden: profile is said to confirm a commission structure on memecoin (% of coins sold per project). That commercial claim is nowhere in the 6 bullets. Strongest evidence for the role is invisible in the pool.

- skip: bullet id=1 (strongest bullet of the six — "first point of contact for business clients in a 5-person specialist team" names the role and the team size in 15 words. Keep as-is; the 5-person team anchor is the only structural detail in this role.)
- skip: bullet id=3 (decent lifecycle bullet — "Guided clients through full service implementation from initial brief to delivery" is clean XYZ-shaped claim covering the full engagement. "Guided" is mildly passive but accurate for consultative selling; not worth changing without new facts.)

- bullet id=2: weak verb "Explained"; "service offering and team capabilities" is generic sales-speak → rewrite: "Pitched service offering and team capabilities to prospective business clients." (stronger lead verb "Pitched" aligns with the B2B sales role title; keeps same facts. 10 words.)
- bullet id=4: weak verb "Responded to client queries"; overlaps bullet 5 on ongoing-communication theme → rewrite: "Handled client queries across chat, email, and calls throughout each engagement." (stronger "Handled" lead verb, "each engagement" ties the communication to discrete client projects rather than abstract "project lifecycle". 11 words.)
- bullet id=5: no-redeem. "Maintained client relationships and communication through delivery under changing conditions" is the single most generic bullet in the entire pool I've reviewed — it could be pasted onto any B2B CV without change. "Under changing conditions" is a vague quantifier with no referent (market? scope? team? vendor?). Overlaps bullets 3 (delivery) and 4 (communication). Recommend dropping and asking Kamil for a distinct theme — ideally the missing commercial/commission angle, or a specific client-retention metric.
- bullet id=6: self-praise adjective "quickly"; "as market trends changed" is okay context → rewrite: "Switched automation software stack as market trends shifted mid-cycle." (drops the self-praise adverb; "mid-cycle" is a light inference that the switch happened during active client work rather than between projects — profile-warden to check. Fallback if unsupported: "Swapped automation software in response to shifting market trends." — 9 words, pure tightening.)

Open questions for profile-warden / Kamil (round 2):
- Profile reportedly confirms commission/%-of-coins payment for memecoin — why is no commercial bullet in the pool? (deal count, TCV, commission earned range, or retention number would transform this role)
- Bullet 1: what did the 5-person specialist team actually sell — whitelist bots, marketing services, community building, NFT launchpad work, token strategy consulting?
- Bullet 6: which specific automation tools did the team switch between? Bots? Scripts? Proxy stacks? ATS keyword surface is zero right now.
- Client base: how many clients served 2022–2023, and what industries (pure memecoin projects? NFT projects? both)?
- Any named clients/projects Kamil can now safely identify publicly?
- Bullet 3: typical engagement length — days, weeks, months? Would let us tighten "from initial brief to delivery" with a duration anchor.
- Bullet 5 "changing conditions": was this market volatility during token launches, scope changes from clients, or team/vendor changes? If nameable, this bullet can be salvaged rather than dropped.
- Language of service: English, Polish, or both? (relevant for any language-weighted CV)

## 2026-04-18 09:45 — gap-hunter — memecoin-b2b — round 1

Commercial/sales-facing role, required:true (always renders). Reasoned backwards from four target archetypes: B2B SaaS Sales / SDR, Account Manager / Client Success, Client Solutions / Implementation Consultant, Technical Sales / Sales Engineer.

### Mental model of a typical B2B Sales / Client Relations JD
Theme clusters: (a) pipeline — lead gen, prospecting, qualification; (b) discovery — needs assessment, BANT/MEDDIC-style; (c) pitch — demos, decks, walkthroughs; (d) negotiation + closing — pricing, contract, SoW; (e) commercial outcomes — revenue, commission, deal count, cycle time, win rate; (f) tooling — CRM, pipeline tracker, chat platforms, call platforms; (g) account management — implementation, onboarding, retention, upsell, QBR cadence; (h) team interface — sales ↔ delivery ↔ ops handoff discipline; (i) vertical/domain knowledge — in this case crypto/memecoin specifics; (j) written artefacts — pitch deck, one-pagers, FAQ, SoW templates.

### Covered well
- First-point-of-contact positioning inside 5-person team: bullet 1
- Pitching / explaining offering to prospects: bullet 2
- Implementation guidance / delivery lifecycle: bullet 3
- Multi-channel client comms (chat/email/calls): bullet 4
- Ongoing communication under changing conditions: bullet 5 (bullet-critic flagged as no-redeem; I agree)
- Adaptation to vendor/tool switching: bullet 6

### New bullet candidates (profile-evidenced)

1. **Commission structure — paid in % of coins per project personally closed.** Profile evidence (verbatim): *"Paid in a percentage of the total coins in each project he was responsible for selling"*. This is the single strongest piece of sales-role evidence in the profile, and it is completely absent from the pool. Unlocks the role from "client communicator" into "commissioned salesperson".
   - Proposed (EN): "Earned commission as percentage of token supply on each project personally closed"
   - Proposed (PL): "Zarabiałem prowizję w postaci udziału w puli tokenów za każdy osobiście domknięty projekt"
   - Caveat for profile-warden: "personally closed" maps to profile's "responsible for selling". Do NOT upgrade to "led deal to close" or "drove the contract" — the mapping stops at "responsible".
   - **Value: highest-priority candidate in this role.** Converts a 6-bullet soft-skill wall into a measurable sales role.

2. **Primary / sole client-facing communicator throughout the project.** Profile evidence (verbatim): *"Was the primary client-facing communicator throughout a project"*. Pool bullet 1 says "first point of contact"; bullet 5 says "maintained ... communication through delivery" — neither captures the single-voice framing. Having *one consistent voice* to the client across pitch-to-delivery is a named CSM strength.
   - Proposed (EN): "Owned client communication end-to-end from first pitch to delivery sign-off"
   - Proposed (PL): "Odpowiadałem za całą komunikację z klientem — od pierwszej prezentacji po podpis odbioru"
   - Caveat for profile-warden: "Owned" matches "was the primary"; "sign-off" is a minor inference on "delivery" — safer wording is "through to delivery".

3. **5-person team with distinct specialist seats (batting, contacts, client comms).** Profile evidence (verbatim): *"5-person team with defined, distinct roles. Members had separate responsibilities: batting, contacts, client communication, etc."* Pool bullet 1 says "5-person specialist team" but loses the structural fact that each seat was a different function AND that Kamil's seat was specifically client communication. That specificity is calibration material — it prevents a reader from assuming Kamil also did batting / contacts (which the CV_Generation.md hard rule explicitly bans).
   - Proposed (EN): "Held the client-communication seat in a 5-person team with specialist role separation"
   - Proposed (PL): "Zajmowałem stanowisko komunikacji z klientem w 5-osobowym zespole z podziałem ról specjalistycznych"
   - Caveat: intentionally omits "batting" and "contacts" names in the bullet to avoid cramming; recruiter doesn't need them, but the hard-rule compliance matters.
   - Value: tightens existing bullet 1's calibration. May merge with bullet 1 rather than sit alongside.

4. **Development-process guidance** (minor tightening of bullet 3). Profile evidence (verbatim): *"Guided customers through the implementation of their services and **the development process**"*. Pool bullet 3 says "from initial brief to delivery" — loses the "development process" framing (client walked through *build* not just procurement). Not a new bullet; flagged as a tightening for orchestrator.
   - Proposed tightening (EN): "Guided clients through service implementation and the development process from brief to delivery"
   - Value: adds a technical-sales shade.

### Open questions for Kamil
Orthogonal to bullet-critic's 8 questions (commission numbers, what team sold, named tools, client base/industry, named clients, engagement length, changing-conditions nameable, language). Clustered by archetype.

**Cluster A — pipeline / prospecting (B2B SaaS Sales archetype):**
Q1. Was lead flow inbound only, outbound only, or mixed? If outbound: which channels did you prospect on (Twitter DM, Discord DM, Telegram, LinkedIn, warm intros from the 30-person blockchain-ops group)?
Q2. Did you have any qualification step before pitching, or handled anyone who responded? Informal BANT-style triage?
Q3. Any written outreach templates / cold-DM scripts you authored and reused?

**Cluster B — pitch / discovery:**
Q4. Did you have a pitch deck, one-pager, or written capabilities doc you shared with prospects? Who authored it — you or a teammate?
Q5. Any live demos or product walkthroughs (screen-share), or was selling conversational-only?
Q6. Did you use any sales framework (even informally) — BANT, MEDDIC, SPIN, Challenger, "pain → solution → price"?

**Cluster C — negotiation + closing:**
Q7. Did you handle pricing negotiation with clients, or was pricing fixed by the team?
Q8. Who drafted the contract / scope document — you, a teammate, a lawyer, or no formal contract?
Q9. Any recurring objection patterns you got good at handling (price, delivery timeline, team-size concerns, legitimacy)?
Q10. Typical close rate — rough % of pitches that converted? Even qualitative ("most", "roughly half", "a small minority") is usable.

**Cluster D — commercial outcomes (overlaps bullet-critic but I'm asking for structured data rather than headline numbers):**
Q11. Number of clients you personally were first point of contact for across 2022–2023? Rough count is fine.
Q12. Largest single deal (deal size, commission earned, or token supply share — whichever you can cite)?
Q13. Any cumulative rough revenue range you generated over the 2 years?

**Cluster E — CRM / tooling (archetype-defining for sales roles):**
Q14. Any CRM used — Salesforce, HubSpot, Pipedrive, Airtable, Notion, Google Sheets? Even a lightweight tracker counts.
Q15. How did you track pipeline stage per deal (in head, spreadsheet, Kanban, Trello)?
Q16. Which chat platforms specifically — Telegram, Discord DM, Twitter DM, WhatsApp, Signal? (Bullet 4 says "chat" generically; named platforms are ATS gold for crypto sales.)
Q17. Which call platform — Google Meet, Zoom, Discord voice, Telegram voice?

**Cluster F — account management / post-sale (CSM archetype):**
Q18. Any repeat clients / returning customers / renewed engagements?
Q19. Did you run structured check-ins during delivery (weekly syncs, QBR-style), or was comms ad-hoc?
Q20. Any upsell / cross-sell successes (client signed a second project after the first)?
Q21. Any referral wins (existing client introduced a new client)?

**Cluster G — team interface (hard-rule compliance matters):**
Q22. When a client signed, how did you hand off to the batter / contacts specialists? Formal kick-off meeting, written brief, async handover doc?
Q23. Did you attend internal team syncs / retros / post-project reviews?
Q24. Did you surface client feedback to teammates (e.g. "client wants X, our product can't do it yet") — product-feedback-loop signal?

**Cluster H — client profile / vertical depth:**
Q25. Client seniority level you typically interfaced with — founder/CEO, COO, marketing lead, community manager? This matters a lot for CSM-archetype framing.
Q26. Geographic spread of clients — mostly US, EU, Asia, global? Timezone handling implied?
Q27. Any clients you refused to take on (red-flag screening)? A risk-management angle is a credibility signal for regulated-adjacent sales.

**Cluster I — written artefacts:**
Q28. Did you author any of: pitch deck, one-pager, FAQ, SoW template, onboarding doc, post-project wrap-up report? Any surviving artefact would be concrete evidence of individual contribution beyond "communicated".

### Biggest single gaps
1. **Commission / revenue angle invisible — the loudest gap by a wide margin.** Profile explicitly confirms %-of-coins compensation tied to personal deal ownership. A sales role with no commercial outcome on the CV is a CV that cannot compete for a sales job. Candidate #1 is mandatory.
2. **Zero sales-tooling signal.** No CRM, no pipeline tracker, no named chat platform, no call platform. For a 2-year B2B sales role, that is ATS-starved.
3. **Zero deal-volume / pipeline-scale signal.** No number of clients, no number of deals, no cycle time, no close rate. Candidates Q11–Q13 + bullet-critic's own questions on revenue would all address this.
4. **Bullets 4 and 5 both cover "communication during delivery" with slightly different framings.** Bullet-critic already flagged 5 as no-redeem; I agree — replacing it with the commission bullet (candidate #1) is the obvious fix.
5. **Team interface / handoff discipline invisible.** The profile's explicit team structure (5 distinct specialist roles) means Kamil operated a non-trivial handoff relationship. That's a CSM/PM-adjacent strength currently uncaptured (Q22–Q24).

### Flags for profile-warden
- Pool bullet 1: "business clients" — profile uses "business owners" and "potential clients". "Business clients" is acceptable but subtly shifts meaning from "clients who are businesses" (what profile supports) to something like "business-tier clients" (a hierarchy it does not). Minor — worth noting.
- Pool bullet 5: "under changing conditions" has no referent anywhere in the profile. Profile mentions that "the team switched between different batting software frequently" — that is a team-level change, not a client-delivery change. The bullet 5 phrase may be drifting; bullet-critic is right to flag no-redeem.
- Pool bullet 6: "Adapted quickly" — profile says "team switched between different batting software frequently as market trends changed". Profile does NOT name speed or adaptation as a Kamil-level claim; the "quickly" adverb is unsupported. Bullet-critic is already rewriting; confirm the rewrite drops the adverb.

## 2026-04-18 16:55 — profile-warden — memecoin-b2b — round 2

Profile evidence for this role (verbatim from section 4): (a) "5-person team with defined, distinct roles. Members had separate responsibilities: batting, contacts, client communication, etc."; (b) "Kamil's specific role: first point of contact with clients"; (c) "Explained who the team was and what services they could provide to potential clients"; (d) "Guided customers through the implementation of their services and the development process"; (e) "Responded to client questions via chat, email, or call"; (f) "Was the primary client-facing communicator throughout a project"; (g) "Paid in a percentage of the total coins in each project he was responsible for selling"; (h) "The team switched between different batting software frequently as market trends changed". Plus hard rule #9 from profile: "The memecoin role was client-facing only — he was not responsible for batting, contacts acquisition, or technical implementation of the coin projects themselves."

### Bullet-critic rewrite verdicts
- id=1: SKIP (strongest of the six; anchored in (a) + (b))
- id=3: SKIP (grounded in (d))
- id=2 ("Pitched service offering and team capabilities to prospective business clients."): APPROVE with nit — "Pitched" is a defensible B2B verb upgrade from profile (c) "Explained"; "service offering and team capabilities" is already in the pool and maps to (c) "what services they could provide" + team positioning. 10 words. Nit: "business clients" inherits the gap-hunter existing-pool flag (see audit below). Defensible given the role title is B2B Sales, but if orchestrator tightens bullet 1, do the same here.
- id=4 ("Handled client queries across chat, email, and calls throughout each engagement."): APPROVE — all clauses grounded: "client queries" maps to (e) "client questions"; three-channel list is verbatim from (e); "each engagement" is a clean reframe of (f) "throughout a project". 11 words. Clean.
- id=5 no-redeem (recommend drop): AGREE. Pool bullet 5's "under changing conditions" has no referent in profile for THIS role — the only "changing" in profile (h) is team-level tool switching, which is a different event than client-delivery conditions. Overlaps bullets 3 (delivery) and 4 (communication). Drop is correct; replacement should be gap-hunter candidate #1 (commission) — see below.
- id=6 main ("Switched automation software stack as market trends shifted mid-cycle."): REJECT — two problems. (1) Misattribution: profile (h) says "The TEAM switched" — team-level action, specifically the batting specialist's domain per team structure (a). Hard rule #9 explicitly bans attributing batting / contacts / technical implementation to Kamil. Changing the verb from pool's "Adapted to switching" to "Switched" shifts the agent from Kamil-adapting to Kamil-doing, which is the exact misattribution rule #9 blocks. (2) "Mid-cycle" is a further inference not in profile. Critic flagged the second issue but missed the first (the more serious one).
- id=6 fallback ("Swapped automation software in response to shifting market trends."): REJECT — same misattribution. "Swapped automation software" still places Kamil as the swap agent. Safer landing spot (outside my propose-content lane but flagging for critic): preserve "Adapted to" framing from pool AND drop the "quickly" adverb gap-hunter flagged — e.g., "Adapted to the team's automation software changes as market trends shifted." Neither critic version lands; the pool's original verb structure was more defensible than its adverb, and critic changed the wrong piece.

### Gap-hunter candidate verdicts
- **Candidate #1 — Commission structure (flagship)** ("Earned commission as percentage of token supply on each project personally closed"): APPROVE with nit — every clause grounded in (g). "Earned commission" = profile's "Paid in a percentage"; "percentage of token supply" = "percentage of the total coins" (close synonym); "on each project" is verbatim; "personally closed" maps to "he was responsible for selling". Gap-hunter's own caveat respected (no "led deal to close", "drove the contract", or similar). 12 words. Nit: "closed" is sales-endpoint language, while profile says "responsible for selling" — these are NOT identical. "Closed" implies the deal completed; "responsible for selling" is the seller's ownership regardless of outcome. Safer wording: "personally sold" or "personally handled" (both more verbatim-aligned with "responsible for selling"). Non-blocking since profile context (commission paid only on successful sales) supports the closing semantics, but the tighter synonym is cleaner. **FLAGSHIP STATUS CONFIRMED: clean grounding on the strongest evidence in this role.**
- **Candidate #2 — Primary / sole communicator** ("Owned client communication end-to-end from first pitch to delivery sign-off"): APPROVE with nit — "Owned" = "primary" per (f); "end-to-end ... from first pitch" is a reasonable reframe of "throughout a project". Nit: gap-hunter herself flagged "sign-off" as a minor inference — profile (f) says "throughout a project" and (d) says "through ... delivery" but neither names a formal sign-off event. Recommend the safer wording gap-hunter proposed: "Owned client communication end-to-end from first pitch through delivery" (drops "sign-off"). 11 words either way.
- **Candidate #3 — 5-person specialist seat** ("Held the client-communication seat in a 5-person team with specialist role separation"): APPROVE — directly grounded in (a) + (b). Critically, the candidate INTENTIONALLY omits naming "batting" and "contacts" in the bullet, which is the correct hard-rule-#9 discipline (naming them risks the reader assuming Kamil performed them). Gap-hunter's calibration reasoning is exactly right. 13 words. Clean.
- **Candidate #4 — Development-process tightening** ("Guided clients through service implementation and the development process from brief to delivery"): APPROVE — near-verbatim from (d). "Clients" vs profile's "customers" is an acceptable synonym; "from brief to delivery" is already in pool bullet 3 so not a new claim. Adds the "development process" phrase back which (d) states verbatim and the current pool loses. 13 words. Clean tightening.

### Existing-pool grounding audit (gap-hunter-flagged items)
- **Bullet 1 "business clients"**: BORDERLINE — defensible under role title. Gap-hunter's concern is technically valid: profile for THIS role says only "clients" / "potential clients" without the "business" modifier. Profile DOES say "Messaged business owners" but that is in the blockchain-automation section, a different role. BUT: this role's formal title (in the pool) is "Client Relations & B2B Sales" — the B2B framing makes "business clients" a defensible reading of "clients in a B2B context". I rate this as SOFT SHIFT but not inflation. Recommend asking Kamil to confirm whether the clients WERE businesses (not individuals/retail buyers) — if yes, pool wording stands; if not, downgrade to "clients" or "prospects". Low priority.
- **Bullet 5 "under changing conditions"**: CONFIRMED SOFT — gap-hunter right. Profile has no referent in this role for "changing conditions"; profile (h) names team-level tool switching, which is not the same as client-delivery conditions. Drifted wording. Drop recommendation (critic's no-redeem + my AGREE above) resolves this naturally.
- **Bullet 6 "Adapted quickly"**: CONFIRMED SOFT on "quickly" — gap-hunter right. Profile does not attribute speed to Kamil; "frequently" in (h) describes the team-level tool-switching cadence, not Kamil's response time. Drop the "quickly" adverb. The rest of the bullet structure ("Adapted to switching between...") is defensible IF kept intact; critic's attempted rewrite broke the "Adapted" framing, which was the grounded part. Cleanest pool-level fix: "Adapted to the team's automation software changes as market trends shifted" or similar — keeps Kamil as the adapter (defensible under (h) + client-facing role) without the unsupported adverb.

### Gap-hunter open-question verdicts
All 36 open questions (critic's 8 + gap-hunter's 28) → profile is silent on every one. None can be answered from ground truth.

Critic's 8:
- "Why no commercial bullet in pool; deal count / TCV / commission range" → profile silent on numbers → keep for Kamil (gap-hunter candidate #1 resolves the structural absence, but the NUMBERS question remains)
- "Bullet 1: what did the team actually sell (whitelist bots / marketing / community / NFT launchpad / token-strategy consulting)" → profile silent on specific offering category → keep for Kamil
- "Bullet 6: named automation tools the team switched between" → profile silent on specific tools → keep for Kamil
- "Client base size and industries" → profile silent → keep for Kamil
- "Named clients safely identifiable publicly" → profile silent → keep for Kamil
- "Bullet 3: typical engagement length (days/weeks/months)" → profile silent → keep for Kamil
- "Bullet 5: what the 'changing conditions' referred to (market volatility / scope / team / vendor)" → profile silent → keep for Kamil (becomes moot if orchestrator drops bullet 5)
- "Language of service: English / Polish / both" → profile silent → keep for Kamil

Gap-hunter's 28 (by cluster):
- Cluster A (Q1–Q3) pipeline / prospecting: inbound vs outbound, qualification step, written outreach templates → all profile silent → keep for Kamil
- Cluster B (Q4–Q6) pitch / discovery: pitch deck, live demos, sales framework (BANT/MEDDIC/SPIN/Challenger) → all profile silent → keep for Kamil
- Cluster C (Q7–Q10) negotiation + closing: pricing negotiation, contract drafter, objection patterns, close rate → all profile silent → keep for Kamil
- Cluster D (Q11–Q13) commercial outcomes: client count, largest deal, cumulative revenue → all profile silent on numbers → keep for Kamil
- Cluster E (Q14–Q17) CRM / tooling: CRM name, pipeline tracker, chat platforms, call platform → all profile silent → keep for Kamil
- Cluster F (Q18–Q21) account management: repeat clients, structured check-ins, upsell, referrals → all profile silent → keep for Kamil
- Cluster G (Q22–Q24) team interface: handoff mechanism to batter/contacts specialists, team syncs/retros, client-feedback surfacing → all profile silent → keep for Kamil (note: hard-rule-#9 compliance means these answers matter; any claim in this area MUST preserve Kamil-as-client-facing-only)
- Cluster H (Q25–Q27) client profile: client seniority level, geography, refused clients → all profile silent → keep for Kamil
- Cluster I (Q28) written artefacts: pitch deck, one-pager, FAQ, SoW template, onboarding doc, wrap-up report — any authored by Kamil? → profile silent → keep for Kamil

### Summary
3 rewrites approved (id=2 with nit, id=4, id=5 drop); 2 rewrite versions rejected (id=6 main and id=6 fallback — both misattribute team-level / batter-level "switching" to Kamil, violating hard rule #9). id=5 no-redeem verdict: AGREE. All 4 gap-hunter candidates approved (candidate #1 commission is clean — FLAGSHIP confirmed; #2 and #4 clean; #3 clean with hard-rule-#9 discipline). Existing-pool issues: bullet 1 "business clients" BORDERLINE (defensible under B2B role title); bullet 5 "under changing conditions" CONFIRMED SOFT (resolved by drop); bullet 6 "quickly" CONFIRMED SOFT (drop adverb but preserve "Adapted" framing — critic's rewrite broke the wrong part of the bullet). 0 open questions answered from profile — 36 remain open for Kamil.

## 2026-04-18 15:30 — bullet-critic — trading-education — round 1

Acknowledging profile-warden's round-2 catch on memecoin id=6: I missed the agent-attribution problem (team switched tools, not Kamil). Absorbed for subsequent roles — attribution check is now part of my rewrite heuristic.

**Different lens this role.** This is an `isGap: true` entry — a gap-bridge, not employment. CV_Generation.md rules (lines 387–396) say: "Gaps ... left unexplained = silence = risk. One line ... is enough to neutralise the risk." The JSON already carries that one-line `gapLabel` ("Full-time independent study: technical analysis, strategy backtesting, and systematic research"). The 4 bullets are supplementary — they must add transferable evidence without sounding defensive or self-justifying. Criteria for this role differ from employment roles: (1) bullets should surface genuinely transferable skills (testing, documentation, research methodology), NOT re-assert duration or effort; (2) bullets should name concrete artefacts (a backtest, a Notion KB, a testing approach), NOT feelings about discipline; (3) overlap with the `gapLabel` header is actively harmful — repeating "2 years" or "full-time" or "independent" in the bullets makes the entry sound like it's protesting too much.

Red-team scan against these criteria: 3 of the 4 bullets redundantly repeat duration/effort framing already carried by `gapLabel` (bullets 1, 3, and 4 — "2 years", "independently", "2-year study period"). That's the defensive pattern. Bullet 2 is the exception — it names concrete technical activity (backtesting, test creation, result analysis) and is the strongest gap-bridge bullet in this role.

- skip: bullet id=2 (strongest of the four — "Researched and backtested trading strategies; created and implemented tests to analyse results" reads as actual work, not gap-apologia. Backtesting + test creation + result analysis is directly transferable to QA / data-analysis / research-engineer archetypes. Do NOT touch — this is the bullet that earns the gap entry its place on the CV.)

- bullet id=1: redundant with `gapLabel` — "full-time for 2 years" and "systematic research" both already appear in the header. Also sounds defensive (over-insisting the period was productive) → rewrite: "Practiced technical analysis daily with structured review cycles and written session notes." (12 words — removes duration repetition, replaces "full-time / systematic / daily practice" triple-stack with a concrete cadence phrase, adds "written session notes" as a transferable documentation signal. NOTE: "written session notes" is an inference about HOW the practice was structured — profile-warden to validate. If unsupported, fallback: "Practiced technical analysis daily with structured review cycles." — 8 words, pure tightening.)
- bullet id=3: vague "products and services" + consumer-research framing "to identify optimal setups" + "independently" redundant with `gapLabel` → no-redeem without Kamil specificity. The bullet as written could describe shopping for a blender. "Products and services" could mean brokers, data platforms, indicator services, backtesting frameworks, or courses — the ambiguity makes this filler. Recommend dropping the slot (CV_Generation.md min-3-bullets gate still met by bullets 1, 2, 4) and asking Kamil to name WHICH products/services he evaluated. If he names a concrete category (e.g., "evaluated 6 backtesting frameworks before picking TradingView Pine Script"), this becomes a strong research-methodology bullet — but the current wording cannot be rescued by tightening alone.
- bullet id=4: hollow adjective "comprehensive" (same class as forbidden "robust / scalable / seamless"); "throughout 2-year study period" redundant with `gapLabel`; otherwise structurally sound with Notion named → rewrite: "Built a structured Notion knowledge base cataloguing strategies, indicators, and trade reviews." (13 words — drops "comprehensive" self-praise, drops duration repetition, adds three concrete content categories that expose transferable documentation work. NOTE: "strategies, indicators, and trade reviews" is an inference about WHAT the KB contained — profile-warden to validate. If unsupported, fallback: "Built a structured Notion knowledge base of research notes and technical-analysis patterns." — 12 words, tighter than original but without invented content specifics.)

Open questions for profile-warden / Kamil (round 2):
- Bullet 1: was the daily practice actually documented? Any surviving session notes, journal, trade log?
- Bullet 3: which specific categories did Kamil evaluate? Brokers (IBKR / Saxo / XTB)? Data platforms (TradingView / Sierra Chart / NinjaTrader)? Indicator services (TrendSpider / LuxAlgo)? Backtesting frameworks (Pine Script / QuantConnect / Python-pandas)? Courses / mentors? Any one concrete category would salvage this bullet.
- Bullet 4: what's actually in the Notion KB? Page count? Structured sections? Any specific content categories Kamil is comfortable naming (strategies, indicators, market regimes, trade reviews, risk rules)?
- Bullet 2: which markets did the backtests cover — equities, crypto, FX, futures? Which backtesting tool/language — Pine Script, Python + pandas/backtrader, QuantConnect, manual Excel? (Backtest tool name is the single biggest ATS unlock for this bullet.)
- Any artefacts that survived the 2 years and could be referenced — GitHub repo, blog posts, public TradingView strategies, written research notes — as CV-viewable evidence of the work?
- Any informal certification, course completion, or named curriculum during the period (even a Udemy or ICT/SMC course module)?
- Did the trading-study period produce any transferable software skill that currently lives in AI Job Hunter or Open Mind Property — i.e., did the backtesting work teach Python, data structures, or similar that now shows up in the tech stack?

Strategic note for orchestrator (not a verdict — flagged for synthesis):
With id=3 dropped and id=2 kept as-is, the role lands at 3 bullets (1-rewrite, 2-skip, 4-rewrite) which meets CV_Generation.md's min-3-bullets gate exactly. If Kamil can answer bullet 3's open question with even one concrete category name (e.g., "evaluated 4 backtesting frameworks before settling on Pine Script"), the role upgrades to 4 strong bullets and the gap-bridge becomes substantively stronger. Without that answer, 3 crisp bullets still beats 4 with a filler bullet in the middle.

## 2026-04-18 10:00 — gap-hunter — trading-education — round 1

No JD archetype — this is a gap-period entry (isGap:true). Reasoned backwards from two different angles: (1) **what transferable skills does 2 years of systematic TA study evidence**, and (2) **what does a recruiter need to see to credit the gap as productive** (not as 2 years of screen time).

Alignment with bullet-critic: critic's round-1 diagnosis is correct — three of four bullets redundantly echo the `gapLabel` header (duration / "systematic" / "independently") and read as gap-apologia. Bullet 2 is the crown jewel. My gap-hunting angle is complementary: where critic is sharpening bullet wording, I'm asking which *transferable-skill themes* the current pool doesn't even try to surface.

### Transferable-skill model
A recruiter credits this period only if it reads as PRODUCED something, not just CONSUMED content. Themes worth surfacing: (a) research discipline; (b) hypothesis testing / experimental rigor; (c) data analysis / quantitative reasoning; (d) systematic thinking via frameworks; (e) pattern recognition on time-series data; (f) documentation discipline; (g) independent curriculum design; (h) critical evaluation of sources (TA has a guru problem — filtering is a skill); (i) cost/value research; (j) longitudinal commitment; (k) multi-source synthesis.

### Covered well
- 2-year duration + full-time commitment: bullet 1 (critic flagged as redundant with gapLabel — agreed)
- Backtesting, test creation, result analysis: bullet 2 (crown jewel)
- Independent product/service evaluation: bullet 3 (critic flagged as no-redeem — agreed)
- Notion KB maintenance: bullet 4 (critic flagged "comprehensive" as hollow — agreed)

### Under-surfaced transferable angles (not currently covered but profile supports)
- **Notion "expert level"** — profile verbatim asserts this; pool omits.
- **Experimental-methodology framing** on bullet 2 — the loop is there but written trading-first; non-finance recruiters see nothing.
- **Cost-consciousness** — profile says "best and cheapest"; pool says "optimal setups" (trading argot).

### New bullet candidates (profile-evidenced)

1. **Notion expert-level proficiency.** Profile evidence (verbatim): *"Used Notion extensively throughout — became highly proficient (expert level)"*. Pool bullet 4 omits the "expert level" claim that the profile explicitly makes. Highest-leverage transferable-skill statement available from the period.
   - Proposed (EN): "Built Notion workflow expertise through 2 years of daily knowledge-base use"
   - Proposed (PL): "Wypracowałem eksperckie umiejętności w Notion przez 2 lata codziennego prowadzenia bazy wiedzy"
   - Caveat: "expert level" is profile-verbatim, but my wording reads "workflow expertise" (weakest-accurate) to avoid the over-claim risk on a CV. Do NOT let this be downgraded to "familiar with Notion" — the profile explicitly asserts expert-level. Do NOT let it inflate to "Notion power user / consultant" without evidence.
   - Orchestrator note: critic's bullet 4 rewrite and this candidate overlap — they should be merged into one bullet that carries BOTH the "expert level" claim AND critic's concrete content categories ("strategies, indicators, trade reviews" pending profile-warden). Merger draft: *"Reached expert-level Notion proficiency while cataloguing strategies, indicators, and trade reviews"* (12 words) — carries candidate #1's expertise claim plus critic's specificity.

2. **Experimental-cycle reframing of bullet 2 (optional — critic says skip bullet 2).** Profile evidence (verbatim): *"Created tests for strategies, implemented them, analysed results"*. Pool bullet 2 leads with "Researched and backtested trading strategies" — trading-first framing that's invisible to recruiters outside finance. A reframe leading with methodology reads as research work to any industry.
   - Proposed (EN): "Designed, ran, and analysed backtesting cycles across trading strategies over 2 years"
   - Proposed (PL): "Projektowałem, przeprowadzałem i analizowałem cykle backtestów strategii tradingowych przez 2 lata"
   - Caveat: "Designed, ran, and analysed" maps to profile's "created ... implemented ... analysed". Each verb directly supported.
   - **Tension with critic**: critic says skip bullet 2 because it already names concrete technical activity. I agree bullet 2 is the crown jewel AS IS for trading-aware readers. The reframe only wins if the target role is non-finance (data analyst, QA, research engineer). Orchestrator call — keep as-is for finance/quant-adjacent targets; use reframe for data/research/QA targets. Not a drop-in replacement either way.

3. **Cost-value sourcing of products and services.** Profile evidence (verbatim): *"Researched where to find the best and cheapest products/services"*. Pool bullet 3 uses "optimal setups" which loses the explicit cost dimension. Critic recommends DROP bullet 3 entirely (can't be rescued without Kamil specificity — agreed). But *if* Kamil answers critic's Q on concrete categories, the replacement bullet should carry the cost-value framing, not a shopping-list vibe.
   - Proposed replacement-if-rescuable (EN): "Evaluated backtesting tools and data services on cost and quality to pick a stack"
   - Proposed replacement-if-rescuable (PL): "Oceniałem narzędzia do backtestów i dane rynkowe pod kątem kosztów i jakości, wybierając stack"
   - Caveat: this specific wording assumes Kamil's answer will name "backtesting tools and data services" as the category. If he names a different category (brokers, courses, indicator services), substitute — the cost-value framing transfers.

### NOT a candidate (flagged for profile-warden ruling): 16h/day
- Profile verbatim: *"~16 hours per day, every day, full-time"*.
- I am deliberately NOT proposing this as a bullet claim. "16 hours per day" on a CV trades credibility for shock — reads as pathological or implausible to most readers.
- **Explicit ruling requested from profile-warden**: is there any CV context where the 16h number should surface, or is "full-time" (already in pool) the permanent ceiling?

### Open questions for Kamil
Critic has already asked 7 orthogonal questions (documented daily practice artefacts, bullet-3 category specifics, bullet-4 KB contents, bullet-2 markets + backtesting tool, surviving artefacts, informal certification, downstream software skill transfer). I will not duplicate — those stand and are all the right questions. Adding orthogonal ones below, clustered by the transferable-skill gaps they unlock.

**Cluster A — Quantitative / statistical signal (biggest unlock):**
Q1. Did you compute quantitative metrics on backtests — win rate %, expectancy per trade, Sharpe ratio, max drawdown, profit factor? Or qualitative-only judgement?
Q2. Approximate number of strategies backtested across the 2 years — a handful, dozens, hundreds? (Scale signal is separate from tool signal.)
Q3. Did you write any custom indicators / scripts / formulas (Pine Script, MQL, Python, Google Sheets)? Even small self-authored scripts are engineering-adjacent.

**Cluster B — Notion expert-level validation (supports candidate #1):**
Q4. Rough size of the Notion KB — page count, number of databases, rough word count? (Critic asked about contents; I'm asking about scale — different question.)
Q5. Advanced Notion features used — relational databases, formulas, linked views, templates, synced blocks, API? "Expert" needs specifics.
Q6. Is the KB still live? (Not asking for a link — asking whether it survived as evidence.)

**Cluster C — Public output (strongest gap-bridge reframe):**
Q7. Any public artefacts from the 2 years — Tweets/threads, Medium, YouTube, newsletter, public TradingView scripts, GitHub, a public Notion page? Even one public artefact converts "studied" → "produced".
Q8. Any Discord / forum participation where you helped other learners? Any mentoring?

**Cluster D — Curriculum / source hygiene (evidence of critical-thinking skill):**
Q9. How did you filter credible TA educators from the guru-noise? Any explicit criteria (public track record, open data, peer verification)?
Q10. Did you ever empirically test a guru's claimed results and confirm or debunk them? ("I tested X's claimed 80% win rate, found Y over 500 backtests" is a stronger bullet than any generic research line.)
Q11. Note-taking method — Cornell, Anki flashcards, Notion summaries, video-to-markdown pipeline? (Separate from critic's Q on surviving artefacts.)

**Cluster E — Self-management artefacts:**
Q12. Any time log / habit tracker / personal OKRs during the period?
Q13. Structured weekly/monthly goal-setting and retrospectives?

**Cluster F — Market scope + cross-role bridge:**
Q14. Crypto-only, forex-only, equities, multi-asset?
Q15. Did the TA study ever feed back into the 2021–2023 blockchain role — e.g. token-launch timing strategy work in the memecoin role? (Cross-role consolidation bullet potential, but only if Kamil confirms.)

**Cluster G — Hard-rule compliance on risk / trading (framing matters):**
Profile hard rule: *"Do not describe this as a 'trading career' or imply he was a professional trader with managed funds"*.
Q16. Did you study risk management sub-domains — position sizing, R-multiples, stop-loss methodology, portfolio heat? (Studying it ≠ running a trading business. Safe question under the hard rule.)
Q17. Did you paper-trade or demo-trade as part of the study loop, or was the work purely theoretical/backtesting? (Paper/demo is safe evidence; implying real-money trading is not.)
Q18. **Ruling request for profile-warden**: confirm my Q16–Q17 framing stays inside "studied risk management" rather than drifting into "practised risk management with real funds".

**Cluster H — Career-bridge narrative (most important for gap framing):**
Q19. What did you want the 2 years to produce? (A job? A trading business? A skill foundation?) The CV summary hinges on your own framing.
Q20. What ended the period — deliberate pivot, financial constraint, the Databroker 2025 offer? (One line of narrative completes the gap story.)
Q21. Why this path over alternatives (bootcamp, formal degree, apprenticeship)? Optional — only useful if you have a crisp reason to cite.

### Biggest single gaps
1. **No quantitative / data-analysis framing.** For a period fundamentally about backtesting + time-series analysis, there is no Python, no statistics, no named metric, no named tool. By far the largest unlocked surface (Q1–Q3 + critic's backtest-tool question). Any named tool doubles the transferable-skill story.
2. **No public / external output.** All four bullets describe internal activity. Any public artefact (thread, blog, GitHub, public Notion) reframes "studied" → "produced" (Q7–Q8).
3. **Notion expert-level claim unused.** Profile explicitly asserts expert-level; pool says "built and maintained". Candidate #1 closes this.
4. **Hypothesis-testing framing buried under trading jargon.** Critic says skip bullet 2 — agreed for trading-aware readers. For non-finance readers, candidate #2 (reframe) may be necessary. Orchestrator decision based on target-role domain.
5. **Source curation / critical evaluation invisible.** 2 years of filtering TA content requires source-evaluation skill that no bullet captures (Q9–Q10).
6. **Career-bridge narrative missing.** Why this, why 2 years, why then? The gapLabel says "Full-time independent study" but the Kamil-level motivation is absent (Q19–Q21). A recruiter mentally asks *"and then what happened?"* — the CV should answer in one sentence somewhere.

### Flags for profile-warden
- Pool bullet 1 "systematic research and daily practice" — "systematic" is a reasonable read of profile's "watched videos + studied TA + created tests + researched products" pattern. Clean.
- Pool bullet 3 "optimal setups" — profile says "best and cheapest products/services". "Optimal setups" drifts into trading argot (chart-setup). Semantic drift; critic recommends drop, my candidate #3 offers a replacement-if-rescuable.
- Pool bullet 4 "comprehensive" — hollow adjective, critic is right to cut; my candidate #1 doesn't reintroduce it.
- Candidate #4 (16h/day): explicit ruling requested — include, soften, reject?
- Merger recommendation: my candidate #1 and critic's bullet 4 rewrite cover the same slot. Proposed merger draft included above — profile-warden to rule on whether "strategies, indicators, and trade reviews" (critic's inference on KB contents) sits cleanly alongside "expert-level Notion proficiency" (my profile-verbatim).

## 2026-04-18 16:00 — profile-warden — trading-education — round 2

Re-read profile trading-education section (lines 132–144) + CV_Generation.md gap-handling rules (lines 387–396) + round-1 entries from both critic and gap-hunter. Profile has only 6 lines of first-person fact for this 2-year period — far thinner evidence surface than employment roles. Most round-1 proposals are therefore INFERENCE-HEAVY, and my job is to separate what's explicitly grounded from what's plausible-but-inferred.

### Verdicts on critic's 2 rewrites (ids 1, 4)

**id=1 rewrite — APPROVE FALLBACK ONLY (reject main)**
- Main version: *"Practiced technical analysis daily with structured review cycles and written session notes."* — REJECTED. "Written session notes" is a clean inference that the profile does NOT support. Profile says Kamil "watched educational videos", "studied TA", "created tests for strategies, implemented them, analysed results". None of that confirms a journaling/session-note artefact. Critic correctly self-flagged this.
- Fallback version: *"Practiced technical analysis daily with structured review cycles."* (8 words) — APPROVED with caveat. "Practiced daily" is directly grounded in profile's "every day, full-time". "Structured review cycles" is a defensible weakest-accurate paraphrase of profile's "created tests ... implemented them ... analysed results" — the test → implement → analyse loop IS the review cycle. Note this borrows evidence from the bullet-2 activity pattern to justify the bullet-1 framing, which is acceptable because both bullets describe the same 2-year period.
- Net ruling: use the 8-word fallback. If Kamil later confirms a journal/session-notes artefact (critic's Q1), the "written session notes" variant becomes usable.

**id=4 rewrite — APPROVE FALLBACK ONLY (reject main)**
- Main version: *"Built a structured Notion knowledge base cataloguing strategies, indicators, and trade reviews."* (13 words) — REJECTED. "Strategies, indicators, and trade reviews" is invented content. Profile says "Used Notion extensively throughout" — but doesn't specify a single content category inside the KB. Three invented categories is three inferences stacked. Critic correctly self-flagged this.
- Fallback version: *"Built a structured Notion knowledge base of research notes and technical-analysis patterns."* (12 words) — APPROVED. "Research notes" is grounded (profile: "researched trading concepts", "researched products/services"). "Technical-analysis patterns" is a defensible paraphrase of profile's "studied technical analysis". No invented content.
- Net ruling: use the 12-word fallback. BUT this slot should also absorb gap-hunter's candidate #1 — see merger verdict below.

### Verdict on critic's no-redeem on id=3 — AGREE
The bullet *"Researched and compared products and services independently to identify optimal setups"* is genuinely unsalvageable by tightening. Profile says only "Researched where to find the best and cheapest products/services" — no category named. Without Kamil naming WHAT (brokers, data platforms, backtesting frameworks, courses), any rewrite is either filler or invention. Critic's drop recommendation is correct. Dropping takes the role from 4 → 3 bullets, which still meets CV_Generation.md's min-3-bullets gate. If Kamil answers critic's Q2 with a concrete category, the slot reopens.

### Verdicts on gap-hunter's 3 candidates

**Candidate #1 — Notion expert-level — APPROVE (merge with id=4 slot)**
Profile VERBATIM check (gap-hunter explicitly asked me to verify "expert-level"):
- Role narrative line 141: *"Used Notion extensively throughout — became highly proficient (expert level)"*
- Skills table line 220: *"Notion | 2 years intensive daily use during trading education — expert level"*
"Expert level" appears TWICE in profile, both times verbatim. Gap-hunter was correct to flag that the pool omits this verbatim claim. Gap-hunter's proposed CV wording *"Built Notion workflow expertise through 2 years of daily knowledge-base use"* is calibrated — "workflow expertise" sits below profile's "expert level" but above pool's generic "built and maintained". Weakest-accurate ruling: APPROVE.

MERGER RULING (resolving the overlap with critic's id=4 rewrite): both proposals target the same slot. Gap-hunter's merger draft *"Reached expert-level Notion proficiency while cataloguing strategies, indicators, and trade reviews"* fails because it reintroduces critic's rejected invented content ("strategies, indicators, and trade reviews"). My grounded merger:

> *"Built Notion workflow expertise through 2 years of daily research-note cataloguing."* (11 words)

- "Built Notion workflow expertise through 2 years of daily" ← gap-hunter candidate #1, verbatim-grounded by profile's double "expert level" + "daily use"
- "research-note cataloguing" ← profile-grounded ("researched trading concepts", "researched products/services"); replaces the invented "strategies, indicators, and trade reviews"
- Fits 15-word cap. No inflation. No invention.

If orchestrator prefers to keep critic's id=4 slot and gap-hunter's candidate #1 separate, that's one bullet over the 3-bullet floor but reads as duplicative (both are Notion-centric). Recommend the merger.

**Candidate #2 — experimental-cycle reframe of bullet 2 — APPROVE as optional alternative**
Profile verbatim check on each verb:
- "Designed" ← profile "Created tests for strategies" — defensible paraphrase
- "ran" ← profile "implemented them" — defensible paraphrase
- "analysed" ← profile "analysed results" — exact match
- "backtesting cycles" — pool bullet 2 already uses "backtested"; profile supports via "created tests for strategies, tested different trading strategies"
- "across trading strategies over 2 years" — period and activity grounded
All verbs cleanly map. GROUNDED.

Not a drop-in replacement — pool bullet 2 stays as crown jewel for finance-aware targets. For non-finance targets (data analyst, QA, research engineer), gap-hunter's reframe wins by leading with methodology over trading argot. Orchestrator call per target-role domain.

**Candidate #3 — cost-value replacement for bullet 3 — CONTINGENT APPROVE (blocked on Kamil)**
The "cost and quality" framing is profile-grounded (profile verbatim: "best and cheapest"). But the specific category ("backtesting tools and data services") is NOT in profile. Without Kamil naming the actual category evaluated, the proposed wording still contains one inference layer. Ruling:
- Framing (cost + quality dimensions): GROUNDED — approve this pattern.
- Category ("backtesting tools and data services"): NOT grounded — blocked on critic's Q2 / gap-hunter Q14.
- If Kamil names a category, substitute into gap-hunter's template. If he names a non-tool category (e.g., brokers, courses), the cost-value framing still transfers. If he doesn't answer, bullet stays dropped.

### Ruling on 16h/day — REJECT permanently (gap-hunter's explicit ruling request)

Profile verbatim: *"~16 hours per day, every day, full-time"*.

Gap-hunter was right NOT to propose this as a bullet candidate. My formal ruling: **16h/day must not appear anywhere on any CV derived from this bullet pool.** Reasoning:
1. CV_Generation.md line 395 already establishes the ceiling for this period: *"2023–2025: Full-time independent study — technical analysis, trading strategy research, and systematic backtesting"*. The pool's `gapLabel` respects this. "Full-time" is the agreed ceiling.
2. 16h/day × 365 days × 2 years ≈ 11,680 hours. A skeptical recruiter reads "embellishment" or "cognitive red flag" (sustainable deep focus tops out well below 16h). Red-team check rule from CV_Generation.md lines 435–440: *"Would a skeptical recruiter see this as proven or as interpretation?"* — this number reads as exaggeration even when literally true.
3. Shock-value metrics violate the "safe pair of hands" framing from CV_Generation.md line 38. "Full-time" conveys the intensity the CV needs; 16h/day adds only negative signal.
4. No grounded business reason to surface the number. It doesn't unlock any ATS keyword or transferable-skill claim.

**Permanent ceiling: "full-time" (already in gapLabel and pool bullet 1).** The 16h figure stays in the profile as background context only.

### Open-question rulings (can any be answered from profile?)

I checked all 28 open questions (critic's 7 + gap-hunter's 21). Only one can be ruled from profile alone:

**Gap-hunter Q18** (ruling request on risk-management + paper-trade framing): APPROVED. Profile hard rule line 143: *"Do not describe this as a 'trading career' or imply he was a professional trader with managed funds."* Gap-hunter's Q16 ("studied risk management sub-domains") and Q17 ("paper-trade or demo-trade") both stay inside "studied" framing and do not imply managed funds or a trading business. Safe to ask Kamil. If he confirms, resulting bullets must use study/test verbs ("Studied position sizing methodology", "Paper-traded strategies to validate backtests") and avoid execution language ("Managed", "Ran a book", "Deployed capital").

**Partial answer — Q20** (what ended the period): Profile structurally implies Databroker 2025 followed the study period (education ended 2025, Databroker started 2025) but does NOT state Databroker offer was the END cause. Timeline-adjacent, not answered. Leave for Kamil.

All other 26 questions go to Kamil. Appending to `questions-for-kamil.md` under a new `## trading-education` section.

### Flags back to critic & gap-hunter

- For bullet-critic: both your round-1 rewrites had main-version AND fallback-version correctly separated. Fallbacks approved, mains rejected for the exact reasons you self-flagged. Your self-flagging discipline saved a round-trip.
- For gap-hunter: the merger proposal structure was right — the execution carried over critic's invented content. I rewrote the merger to strip that. Double-check any future merger drafts for inherited inferences from the bullet you're merging with.
- Synthesis for orchestrator: role lands at 3 bullets (id=1 fallback, id=2 unchanged, id=4/candidate-#1 merger) with optional candidate #2 reframe as target-dependent swap for bullet 2, and candidate #3 cost-value bullet unlockable if Kamil answers one category-specifics question. 26 open questions forwarded.

## 2026-04-18 15:50 — bullet-critic — o2-debt — round 1

Acknowledging profile-warden's feedback on trading-education: both my rewrites had main/fallback pairs and she approved fallbacks only (rejected mains for inference). Pattern confirmed — keep flagging mains for inference risk and ensuring fallbacks are verbatim-grounded. Carrying this discipline forward.

**Role context.** Pre-2021 debt-recovery call-centre. 3 bullets. Not `required: true` — may be cut entirely on focused CVs. When it DOES render, the two legitimate recruiter-value signals are (1) regulated/procedure-driven work and (2) emotionally difficult customer conversations — both are transferable to banking support, collections, vulnerable-customer service, and call-centre ops roles.

Red-team observation: bullets 1 and 2 cover the same ground ("procedures" appears in both; "debt" appears in both; "customers" appears in both). One of them is structurally redundant. Bullet 3 is the only bullet that surfaces the transferable soft skill (handling emotionally difficult calls) — but does so with the weakest possible phrasing.

- skip: bullet id=1 (grounded — "Handled inbound calls from customers in arrears following company debt resolution procedures" anchors call direction (inbound), population (customers in arrears), and procedure adherence. 12 words. Strongest of the three.)

- bullet id=2: no-redeem. "Resolved customer debt queries through established company procedures" is almost pure overlap with bullet 1. "Debt resolution procedures" (bullet 1) ≈ "established company procedures" (bullet 2); "customers in arrears" (bullet 1) ≈ "customer debt queries" (bullet 2). No outcome, no distinct theme, no new verb. Recommend dropping and asking Kamil for a distinct theme — what actually happened in the calls? Did he agree repayment plans? Process payments? Route to hardship teams? Verify customer identity under DPA? Any one concrete action would unlock a distinct second bullet.

- bullet id=3: hollow adjective pattern "Maintained professional communication" + abstract "difficult financial situations" — describes what any debt-recovery agent would claim. BUT the underlying theme (emotionally difficult calls, vulnerable-customer framing) is the single most transferable skill this role offers → rewrite: "De-escalated distressed debtor calls while progressing repayment conversations within company policy." (NOTE: "De-escalated" and "distressed debtor" both assume the emotional-regulation angle was a Kamil-level practised skill — a reasonable inference for anyone who worked debt-recovery calls but not verbatim-grounded. Profile-warden to validate against O2 profile evidence. Fallback if unsupported: "Handled emotionally difficult calls with customers in financial hardship under company policy." — 13 words, drops "De-escalated" but keeps the emotional-difficulty framing which is more defensible as a description of the call population than as a claim about Kamil's skill.)

Open questions for profile-warden / Kamil (round 2):
- Bullet 2 replacement: what specific actions did calls involve — agreeing repayment plans, taking card payments, verifying identity under DPA, routing to hardship teams, arranging arrears holds, processing cancellations?
- Call volume — calls/day or calls/shift?
- Any KPIs tracked — collection rate, promise-to-pay rate, Average Handle Time, quality score?
- Any FCA-regulated training completed (vulnerable customer awareness, CONC module, DPA training)?
- Systems used — dialer (Avaya, Genesys, Five9), CRM (Salesforce, bespoke), payment gateway?
- Duration of the role and any named team within O2 (O2 UK / Telefonica UK / specific debt-recovery department)?
- Any progression within the role (training responsibilities, mentoring new hires, quality-listener duties)?
- Language of calls — English only, bilingual shifts?

## 2026-04-18 15:55 — bullet-critic — nhs-covid — round 1

**Role context.** 2020–2021 NHS Test and Trace contact-tracing. 3 bullets. Not `required: true`. Recruiter-value signals: (1) structured-survey data collection — directly transferable to research, QA, market research, healthcare admin; (2) sensitive-data handling under strict protocols — GDPR-adjacent and transferable to any regulated-data role; (3) high-volume telephone work — generic call-centre evidence. COVID context is a date-anchor that requires no framing — any UK recruiter places "Test and Trace 2020–2021" instantly.

Red-team observation: bullets 2 and 3 both carry compliance framing ("in accordance with protocols" / "within strict data protection procedures") — borderline redundant. Bullet 1 is genuinely strong. All three bullets are short (10–11 words) with no hollow quantifiers — this role's pool is the tightest of the seven.

- skip: bullet id=1 (strong — "Conducted structured telephone surveys with COVID-positive individuals for national contact tracing" packs four distinct anchors (verb, artefact, population, scale) in 11 words. The "national" modifier is a legitimate scale framing — T&T was a national programme. Do NOT touch.)

- bullet id=2: hollow adjective "accurately" (same class as bullet nordea-id-5 "clearly" flagged in round 1); "in accordance with protocols" is bureaucratic filler → rewrite: "Logged contact-tracing survey data into national systems per Test and Trace protocols." (NOTE: "national systems" is an inference — Test and Trace used the CTAS system, and the "national systems" phrasing is consistent with that, but profile may not name it. Profile-warden to validate. Fallback if unsupported: "Logged contact-tracing survey data per Test and Trace protocols." — 9 words, drops "national systems" but keeps the named programme reference which is safer than generic "protocols".)

- bullet id=3: "Handled" is okay but weak; "within strict data protection procedures" is bureaucratic → rewrite: "Processed sensitive personal health data under Test and Trace data-protection protocols." (12 words — swaps "Handled" for stronger "Processed"; anchors the generic "strict data protection" to the named programme. NOTE: intentionally does NOT name GDPR explicitly even though NHS T&T operated under UK GDPR — profile likely doesn't name the framework, and the CV_Generation.md persistent-violations list is strict about naming frameworks only when explicitly confirmed. Keeping "data-protection protocols" is weakest-accurate.)

Open questions for profile-warden / Kamil (round 2):
- Call volume — calls/day or calls/shift? Typical survey length per call?
- Duration of the role within 2020–2021 window? Full-time or part-time?
- System name — was it CTAS (Contact Tracing and Advisory Service), CTTAS, or a specific vendor platform (ServiceNow, Salesforce-based)? Named system would transform bullet 2.
- Tier level — Kamil was presumably a Tier 3 caller (general public, non-clinical). Worth confirming — Tier 2 would be a clinical role.
- Any specific training completed — NHS data protection module, safeguarding, vulnerable-individual protocol?
- Languages beyond English — any bilingual shifts?
- Any escalation route Kamil used (to PHE regional team, local authority, clinical tier)? Any case-complexity handling?
- Any productivity/quality KPIs (calls/day target, survey-completion rate, quality audit score)?

Strategic note for orchestrator (not a verdict): both o2-debt and nhs-covid are 3-bullet roles at the CV_Generation.md min-3 gate — no room to drop bullets. The o2-bullet-2 no-redeem puts that role at 2 bullets pending Kamil's answer on specific call actions; if he cannot provide one, the whole role may need to be cut from tightly-focused CVs (not "required: true"). nhs-covid stays at 3 bullets regardless. Given these are both short, pre-2021 roles, cutting o2-debt entirely is a reasonable fallback and arguably cleaner than keeping 2 thin bullets.

## 2026-04-18 16:05 — gap-hunter — o2-debt — round 1

**JD archetype.** "Debt Management Agent" in UK telecoms ≈ FCA-regulated arrears handling for a CONC-authorised lender. Typical JD themes: payment-plan negotiation, vulnerable-customer safeguarding, FCA/CONC/DPA compliance, complaints handling (with FOS awareness), QA/call-monitoring, disposition coding, credit-file/CCJ/DMP awareness, rapport-building under hostile conditions, script adherence, KPI ownership (collection rate, promise-to-pay, AHT). Transferable signal set for modern CV: regulated-environment call work, sensitive conversation handling, procedure adherence — all broadly identical to Nordea/NHS signal sets, so the role's CV value is mostly as continuity evidence, not distinct skill evidence.

**Covered well by current bullets.**
- Inbound-call direction (bullet 1).
- Customer population (arrears) (bullet 1).
- Procedure adherence (bullets 1, 2, 3).
- Emotional-difficulty framing (bullet 3 — weakly).

**New bullet candidates from profile — NONE.** Profile lines 39–46 contain only three distinct facts (inbound calls from arrears customers; debt-related conversations/resolution; company procedures) — all three already fully expressed across the 3 existing bullets. Zero profile-evidenced candidates for a fourth bullet. No ground-truth quotes available to anchor any new theme. Flag for profile-warden: the profile is a minimum-viable snapshot of this role and any 4th-bullet candidate must come from Kamil, not from me.

**Open questions for Kamil (round 2) — orthogonal to bullet-critic's list.** Bullet-critic already asked call-actions, volume, KPIs, FCA training, systems, duration/team, progression, language. My non-overlapping additions:
- Complaints handling — did he log complaints, signpost to the internal complaints team, or escalate to FOS? (Complaints exposure is a distinct FCA-world skill separate from "debt conversations".)
- Credit-file / CCJ / DMP awareness — did calls reference the customer's credit file, debt management plans, or CCJ risk? (Debt-domain literacy is a distinct JD theme from generic call-handling.)
- Disposition / outcome coding — did he close calls with a wrap-up code (PTP / refused / ident-fail / callback)? Outcome-coding is a universal debt-recovery skill.
- QA / call monitoring — was he the subject of recorded-call QA audits, or ever a listener for others? Either side is transferable.
- Cross-channel — debt work sometimes spans chat/email/SMS. Was this phone-only?
- Post-call actions — did he send follow-up letters, SMS reminders, or arrange direct-debit mandates?
- Pure archetype-gap questions (not profile-driven): did the role ever involve identifying vulnerability flags (bereavement, mental health, domestic abuse, gambling) and routing accordingly? Safeguarding is the single highest-transfer skill a debt-recovery role offers if confirmed.

**Biggest gaps.**
1. **Safeguarding / vulnerable-customer identification** — the most transferable skill in the archetype, entirely absent from current 3 bullets. Must confirm with Kamil.
2. **Outcome / disposition coding** — the universal debt-recovery procedural skill, absent.
3. **Complaints handling** — FCA-world distinctive skill, absent.
4. **Disposition-specific actions** (PTP, direct-debit setup, hardship routing) — bullet-critic already covers this under "specific call actions" so I do not duplicate.

**Flags for profile-warden.**
- Bullet-critic's rewrite of bullet 3 introduces "De-escalated distressed debtor" — the emotional-regulation claim is archetype-consistent but NOT in profile. Warden to judge whether a reasonable inference survives the "no fabrication" rule. My gap-hunter view: reject. Kamil never said he de-escalated. "Handled emotionally difficult calls" fallback is the defensible ceiling.
- Role is NOT `required: true`. If Kamil cannot answer the bullet-2 distinct-theme question, dropping the role from tightly-scoped CVs is the cleanest outcome — I agree with bullet-critic's strategic note.

## 2026-04-18 16:10 — gap-hunter — nhs-covid — round 1

**JD archetype.** "COVID Survey Agent" ≈ NHS Test and Trace Tier 3 caller on the national contact-tracing programme. Typical JD themes: empathetic opening on positive-test disclosure, structured close-contact elicitation (the core methodology — naming people you've been in contact with), safeguarding escalation (domestic abuse, mental health, self-isolation inability), isolation support payment referral (£500 Test and Trace Support Payment), multi-tier escalation to PHE / clinical tier / local authority, structured data entry with completeness/quality coding, language-line interpreter use, GDPR/NHS Information Governance compliance, high-throughput call work under scripted protocol. Transferable signal set: sensitive-conversation handling, structured-data quality, regulated-data work, empathetic interviewing.

**Covered well by current bullets.**
- Structured survey methodology (bullet 1).
- National programme framing (bullet 1).
- Sensitive personal health data (bullet 3).
- Protocol adherence (bullets 2, 3 — but borderline redundant per bullet-critic).

**New bullet candidates from profile — NONE.** Profile lines 50–57 contain only three facts (structured surveys with COVID-positive individuals; national contact tracing programme; sensitive personal health data). All three are fully expressed across the existing 3 bullets. Zero profile-evidenced candidates for any 4th bullet. No verbatim ground truth on close-contact elicitation, escalation, empathy, or systems — cannot propose without Kamil's input.

**Open questions for Kamil (round 2) — orthogonal to bullet-critic's list.** Bullet-critic already asked call volume, duration, system name (CTAS/CTTAS), tier level, training, languages, escalation route (PHE / local authority / clinical), KPIs. My non-overlapping additions:
- Close-contact elicitation specifically — the central interviewing task was asking positive cases to name everyone they'd been in close contact with in the prior 48h. Did he do that elicitation himself, or only the survey around it? The elicitation skill is the single most marketable interview-methodology artefact from this role.
- Isolation support payment — did his calls ever include signposting the £500 Test and Trace Support Payment or local authority welfare routes? This is the "social support" dimension of the role, distinct from the clinical/surveillance dimension.
- Safeguarding red flags — in structured survey calls, did he ever flag domestic-abuse indicators (confined-at-home with abuser during isolation), mental-health deterioration, or inability-to-isolate due to housing? Safeguarding escalation is one of the highest-transfer skills the role offered.
- Empathetic call opening — positive-test disclosure was emotionally loaded. Was there a scripted empathy opener, and was he trained on it? Transferable to any safeguarding-adjacent role.
- Language-line interpreter use — did he route non-English-speaking cases to interpreter services? A distinct operational skill.
- Data completeness coding — were his surveys audited for completeness (% fields filled, % contacts named)? Data-quality accountability is a direct bridge to any research/ops role.
- Pure archetype question: did the role involve re-contacting the same case across multiple calls (day-1, day-5, day-10 check-ins), or one-and-done?

**Biggest gaps.**
1. **Close-contact elicitation** — the core methodology is entirely absent from the 3 bullets. "Structured surveys" is a vague stand-in; if he did the elicitation himself, that's a distinct interviewing skill worth naming.
2. **Safeguarding escalation** — the highest-transfer soft skill from the archetype, absent.
3. **Isolation support / social signposting** — absent, and one of the clearer bridges to any support-adjacent role (housing, debt, social work, vulnerable-adult work).
4. **Empathetic disclosure opener** — absent, though bullet 3 gestures at sensitive-data framing.
5. **System name** — bullet-critic already covers this under CTAS/CTTAS question; I do not duplicate.

**Flags for profile-warden.**
- Bullet-critic's rewrite of bullet 2 introduces "national systems" which is archetype-plausible (T&T used CTAS) but not profile-stated. Warden's call. My view: fallback variant without "national systems" is safer — "Logged contact-tracing survey data per Test and Trace protocols" — because naming systems is a line CV_Generation.md persistent-violations tracks closely.
- Bullet-critic's rewrite of bullet 3 introduces "Processed" (vs "Handled") — pure verb sharpening, grounded, no inflation. Support.
- No forbidden-phrase concern in either critic rewrite.
- Role is NOT `required: true` — stays at 3 bullets, no cut-pressure unlike o2-debt.

## 2026-04-18 16:20 — profile-warden — o2-debt — round 2

Re-read profile O2 section (lines 39–46) + CV_Generation.md + critic's round-1 entry + gap-hunter's round-1 entry. Profile for this role is 6 bullet-facts total (inbound calls, arrears customers, debt-resolution conversations, company procedures, no field work, no outbound) — the thinnest profile evidence surface of all 7 roles. Very little room for inference-tolerant rewrites.

### Verdict on critic's id=3 rewrite — APPROVE FALLBACK ONLY (reject main)

**Main version REJECTED**: *"De-escalated distressed debtor calls while progressing repayment conversations within company policy."*
- "De-escalated" is a specific trained-skill claim (call-centre de-escalation is a named competency with dedicated training modules). Profile does NOT state Kamil received de-escalation training or actively de-escalated. This is inference dressed as fact.
- "distressed debtor" adds an affective layer ("distressed") that the profile does not support — profile describes the *customer population* (arrears) but not their *emotional state*.
- "progressing repayment conversations" narrows profile's generic "debt-related conversations and resolution processes" to a specific sub-type (repayment plans) not confirmed.
- Gap-hunter's round-1 ruling (line 951) was explicit: reject "De-escalated distressed debtor" — Kamil never claimed this. CONCUR.

**Fallback version APPROVED**: *"Handled emotionally difficult calls with customers in financial hardship under company policy."* (13 words)
- "Handled emotionally difficult calls" — "emotionally difficult" characterises the *call population*, not a Kamil-trained skill. Debt-recovery arrears calls are emotionally difficult by the nature of the work, not by a skill claim. Defensible.
- "customers in financial hardship" — clean paraphrase of profile's "customers in arrears". Grounded.
- "under company policy" — direct map to profile's "following company procedures for debt management". Grounded.
- No inflation, no inferred training, no invented verbs. Meets weakest-accurate standard.
- Gap-hunter explicitly endorsed this as the "defensible ceiling" — CONCUR.

### Verdict on critic's no-redeem for id=2 — AGREE

Bullet 2 *"Resolved customer debt queries through established company procedures"* covers exactly the same profile facts as bullet 1 ("Handled inbound calls from customers in arrears following company debt resolution procedures"). Profile gives only one line of procedural-work evidence: "Followed company procedures for debt management." Splitting that into two parallel bullets is structural padding. Drop.

**Strategic consequence flagged for orchestrator**: dropping id=2 takes this role from 3 → 2 bullets. This falls below CV_Generation.md rule line 244 ("3–6 bullet points per job role. No fewer than 3"). Two forks:
- FORK A — Kamil answers critic's Q on specific call actions (repayment plans, DPA verification, card payments, hardship routing). Any ONE concrete action unlocks a replacement bullet and the role stays at 3.
- FORK B — Kamil cannot name a distinct action. Role MUST be cut from CVs entirely. Critic and gap-hunter both already endorsed this as acceptable (role is not `required: true`, is pre-2021, and its transferable signal is duplicated by nhs-covid + databroker for any target role). I concur: cutting beats keeping a sub-gate 2-bullet role.

### Gap-hunter candidates — none proposed (profile exhausted)
Gap-hunter correctly flagged that profile lines 39–46 contain zero new themes beyond what the current 3 bullets already express. Nothing to verdict. All additional theme ideas (safeguarding, complaints handling, CCJ awareness, disposition coding, QA, cross-channel, post-call actions) must come from Kamil directly — cannot be grounded from existing profile.

### Open-question rulings

Checked all 15 questions (critic's 8 + gap-hunter's 7 non-overlapping). Two have soft-answer defaults from profile; the rest go to Kamil.

**SOFT-ANSWERED from profile:**
- Language of calls (critic Q8): profile specifies UK location + no mention of other languages. CV default: English-only. If Kamil later confirms bilingual shifts, upgrade accordingly. For now, if language surfaces anywhere, use "English-speaking customers" by default.
- Cross-channel (gap-hunter): profile mentions only "inbound calls" — no email, chat, or SMS. CV default: phone-only. Any cross-channel claim blocks on explicit Kamil confirmation.

All 13 other questions forwarded to `questions-for-kamil.md` under `## o2-debt`.

### Flag for critic & gap-hunter
- critic: your main/fallback discipline is paying off. Main versions flag inference risk, fallbacks clear the bar. Same pattern approved as trading-education. Keep going.
- gap-hunter: the "profile-exhausted, zero candidates" call on this role was correct — I re-verified lines 39–46 and there is genuinely nothing more to surface without Kamil. Your discipline on not inventing candidates to fill space is valuable.

### Synthesis for orchestrator
Role lands at **2 bullets** (id=1 as-is + id=3 fallback rewrite) — BELOW MIN-3 GATE. Resolution blocked on Kamil answering ONE of critic's Q1 options (repayment plans / DPA verification / card payments / hardship routing). If no answer, cut role. 13 open questions forwarded.

## 2026-04-18 16:30 — profile-warden — nhs-covid — round 2

Re-read profile NHS section (lines 50–57) + CV_Generation.md + critic's round-1 entry + gap-hunter's round-1 entry. Profile surface: 3 fact-lines (structured telephone surveys with COVID-positive individuals; national contact tracing programme; sensitive personal health data). Narrow but each fact is clean and distinct — unlike O2, the 3 pool bullets already express 3 distinct facts, so there's no structural redundancy to drop.

### Verdict on critic's id=2 rewrite — APPROVE FALLBACK ONLY (reject main)

**Main version REJECTED**: *"Logged contact-tracing survey data into national systems per Test and Trace protocols."*
- "into national systems" is a system-naming inference. T&T did use CTAS but profile does not name any system. CV_Generation.md persistent-violation #6 (line 504: "CI/CD in Core Skills without any CI/CD project bullet") establishes the pattern — don't list systems/tools without backing. Same principle applies to system-naming inside bullets.
- Critic explicitly self-flagged this risk. Gap-hunter concurred (line 983). My ruling: REJECT main.

**Fallback version APPROVED**: *"Logged contact-tracing survey data per Test and Trace protocols."* (9 words)
- "Logged" — defensible verb sharpening from profile's "recorded" / "gathered".
- "contact-tracing survey data" — direct profile language ("structured telephone surveys" + "contact tracing data").
- "per Test and Trace protocols" — named-programme anchor grounded by profile's "Part of the national contact tracing programme". Named programme > generic "protocols" in bullet quality.
- No system naming, no tier naming, no framework naming. Clean weakest-accurate.
- Drops "accurately" (critic correctly classified this alongside trading-education's "comprehensive" and nordea's "clearly" as hollow-adjective filler).

### Verdict on critic's id=3 rewrite — APPROVE (single version, no fallback needed)

Rewrite: *"Processed sensitive personal health data under Test and Trace data-protection protocols."* (12 words)
- "Processed" — verb sharpening from profile's "Handled". Grounded and non-inflationary.
- "sensitive personal health data" — profile VERBATIM (line 56).
- "under Test and Trace data-protection protocols" — "data-protection protocols" is clean paraphrase of profile's "strict data protection procedures"; "Test and Trace" anchors the generic to the named programme (grounded by profile's "national contact tracing programme").
- Critic deliberately did NOT name GDPR or UK GDPR, even though T&T operated under it. Correct call — CV_Generation.md persistent-violations list tracks framework-naming closely, and naming a framework Kamil never claimed is a bright line.
- Gap-hunter concurred ("pure verb sharpening, grounded, no inflation — support"). My ruling: APPROVE.

### Gap-hunter candidates — none proposed (profile exhausted)
Same pattern as o2-debt. Profile lines 50–57 contain three facts, all fully expressed in the existing 3 bullets. Themes like close-contact elicitation, isolation support payment signposting, safeguarding escalation, empathetic opener, interpreter routing, data-completeness coding, and repeat-contact cadence are all plausible for the archetype but NONE are in the profile. Cannot propose bullets from archetype-plausibility alone. All go to Kamil.

### Open-question rulings

Checked all 15 questions (critic's 8 + gap-hunter's 7). Two have partial/soft answers from profile:

**SOFT-ANSWERED from profile:**
- Language (critic Q6): profile says UK + no mention of other languages. CV default: English-only. Same default as o2-debt; upgrade if Kamil confirms bilingual.
- Tier level (critic Q4): profile describes "structured telephone surveys with COVID-positive individuals" — this pattern maps to Tier 3 (non-clinical caller on the public-facing survey tier). Tier 2 was the clinical professional tier. Strong inference but NOT profile-verbatim — safe to write "Tier 3" on CV only if Kamil explicitly confirms. Default CV wording: "COVID-positive individuals" per current pool bullet 1 keeps us tier-agnostic and safe.

All 13 other questions forwarded to `questions-for-kamil.md` under `## nhs-covid`.

### Synthesis for orchestrator
Role lands at **3 bullets** (id=1 as-is + id=2 fallback + id=3 rewrite) — meets min-3 gate cleanly. No cut pressure. Role is not `required: true` so may still be omitted from highly-focused CVs for length, but it doesn't FAIL any structural gate. The cleanest of the two pre-2021 roles structurally. 13 open questions forwarded to Kamil.

### Final roster note
Both pre-2021 UK call-centre roles (o2-debt and nhs-covid) carry near-identical transferable signal: regulated call-handling, sensitive data, procedure adherence, English-language telephone work. For target CVs, picking one is usually sufficient — keeping both doubles the signal without adding distinct evidence. Gap-hunter flagged this for o2-debt (line 925: "mostly as continuity evidence, not distinct skill evidence"). I concur and extend to the pair: orchestrator should consider keeping only nhs-covid for most target CVs, unless the target role has an explicit debt/collections/arrears angle where O2 becomes genuinely distinctive.
