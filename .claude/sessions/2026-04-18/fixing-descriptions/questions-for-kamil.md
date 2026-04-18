# Questions for Kamil — aggregated

Themes that gap-hunter surfaced as potentially missing AND profile-warden could not confirm from existing ground truth. If Kamil answers "yes" to a question, a new bullet can be added to the pool.

Format:

```
## <role-id>
- [ ] Did you ever <X>? (source: gap-hunter round <N>)
```

---

## nordea-it-service-desk

**Volume & SLA metrics (critic round 1)**
- [ ] Roughly how many tickets do you handle per day / per shift / per month? (source: bullet-critic round 1)
- [ ] Does Helix track SLA targets for your queue, and has your shift consistently hit them? (source: bullet-critic round 1) — blocks id=2 "SLA timing" rewrite until answered
- [ ] What are the 2–3 most common incident categories you own? (source: bullet-critic round 1) — blocks id=3 bullet replacement until answered

**M365 & Active Directory scope (critic round 1 + gap-hunter Q3)**
- [ ] Within M365/AD, do you only touch accounts, or also security groups / distribution lists / licence assignment / MFA / Intune / Group Policy? (source: bullet-critic round 1 + gap-hunter Q3) — blocks id=4 rewrite until answered
- [ ] Do you provision or deprovision accounts (joiners/leavers) as part of your role? (source: gap-hunter Q3)

**Identity & access L1 actions (gap-hunter Q1–Q3)**
- [ ] Do you handle AD password resets and account unlocks directly at L1, or do they route elsewhere? (source: gap-hunter Q1) — #1 priority gap per gap-hunter
- [ ] Do you handle MFA resets, shared-mailbox access, and SharePoint / Teams access requests? (source: gap-hunter Q2)

**Endpoint & connectivity (gap-hunter Q4–Q6)**
- [ ] Do you troubleshoot VPN or remote-connectivity issues for off-site staff? (source: gap-hunter Q4)
- [ ] Do you support hardware (laptops, peripherals, printers) at L1, or is that a separate field team? (source: gap-hunter Q5)
- [ ] Do you handle software installation or licence allocation via SCCM / Intune / Nordea-internal tooling? (source: gap-hunter Q6)

**Remote-support tooling (gap-hunter Q7)**
- [ ] Which remote-control / remote-session tools do you use at Nordea — Bomgar, TeamViewer, SCCM Remote, Quick Assist, other? (source: gap-hunter Q7)

**Operational discipline (gap-hunter Q8–Q9)**
- [ ] Do you participate in shift handovers, end-of-shift written reports, or daily stand-ups? (source: gap-hunter Q8)
- [ ] Do you work on-call, weekend, or 24/7 rota? (source: gap-hunter Q9)

**Knowledge management (gap-hunter Q10–Q11)**
- [ ] Have you authored or updated KB articles / runbooks / resolution guides in Nordea's knowledge base (Helix KB, Confluence, SharePoint)? (source: gap-hunter Q10) — NOTE: KB work at Databroker is itself only soft-grounded per round-2 audit (profile does not name a KB platform there); answer for Nordea stands independently
- [ ] Do you contribute to post-incident or recurrence documentation at Nordea? (source: gap-hunter Q11)

**Escalation & change management (gap-hunter Q12–Q13)**
- [ ] When you escalate out of L1, where does it go (named L2 team / infra / application / vendor)? Do you stay on the ticket or fully hand off? (source: gap-hunter Q12)
- [ ] Any involvement in change management — raising change tickets, supporting change windows, CAB attendance? (source: gap-hunter Q13)

**Frameworks & training (gap-hunter Q14–Q15)**
- [ ] Has Nordea given you ITIL induction or a certificate (even an internal module)? (source: gap-hunter Q14)
- [ ] Any named regulatory / security training on your Nordea record — Nordea Way, GDPR module, DORA, PSD2? Only list what's explicitly named. (source: gap-hunter Q15)

**Onboarding / offboarding (gap-hunter Q16)**
- [ ] Do you run any part of new-joiner IT onboarding (laptop setup, account creation, day-one login) or leaver offboarding at Nordea? (source: gap-hunter Q16) — NOTE: new-hire onboarding confirmed at Databroker by profile; question is specifically about Nordea scope (end-user IT onboarding is distinct from team-member onboarding)

## databroker

**Volume & quality metrics (critic round 1)**
- [ ] Roughly how many tickets do you handle per day / per week at Databroker? Backlog size? (source: bullet-critic round 1)
- [ ] Any first-contact resolution %, CSAT, or SLA metric tracked by the support team? (source: bullet-critic round 1)

**Onboarding scope (critic round 1 + gap-hunter Q18–Q19)**
- [ ] How many new hires did you onboard / train? Solo trainer or co-trainer? (source: bullet-critic round 1)
- [ ] Were you the designated onboarding lead / buddy / mentor, or was it ad hoc? Did you own a checklist or the Jira-workflow training doc? (source: gap-hunter Q18)
- [ ] Did you mentor past week 1 — ticket shadowing, QA review of colleagues' tickets, 1:1 coaching? (source: gap-hunter Q19)

**Knowledge base grounding (critic round 1 + gap-hunter Q15–Q16, existing-pool audit)**
- [ ] What platform did you use for the "team knowledge base" — Confluence, Notion, Jira wiki, an internal doc site, or none? (source: bullet-critic round 1) — BLOCKS pool bullet 3 + id=3 rewrite; answer determines whether the KB claim stays
- [ ] Did you author customer-facing help articles / FAQ / release notes, or only internal team KB? (source: gap-hunter Q15)
- [ ] Did you write runbooks / SOPs for the support team itself (beyond the Jira-workflow training in bullet 4)? (source: gap-hunter Q16)

**Priority setting (existing-pool audit of bullet 6)**
- [ ] When tickets came into Jira at Databroker, did YOU set the priority (P1/P2/P3 or severity levels), or was it assigned by the client or by auto-intake rules? (source: profile-warden round 2 audit) — BLOCKS pool bullet 6 "prioritised" claim; if priority was not Kamil-set, bullet should drop "prioritised"

**Languages served (critic round 1)**
- [ ] Were all Databroker client queries English-speaking, or did you also handle Polish-speaking clients? (source: bullet-critic round 1) — profile (b) says "English-speaking client queries" but does not exclude Polish

**Workflow for id=2 rewrite (critic round 1)**
- [ ] Did the Databroker workflow require reproduction steps + handoff to a higher tier, or were you end-to-end on your tickets? (source: bullet-critic round 1) — BLOCKS id=2 strong-version rewrite

**Product & what Databroker sells (gap-hunter Q6)**
- [ ] What does Databroker actually sell — data marketplace, data APIs, a dashboard / analytics product, or something else? (source: gap-hunter Q6) — this gates most of the technical-support specifics below

**SLA nuance (gap-hunter Q1–Q2)**
- [ ] If SLAs existed, were they differentiated by ticket priority (P1 vs P3) or by customer tier (free vs paid / enterprise)? (source: gap-hunter Q1)
- [ ] Was average handle time tracked? Was there a backlog size you were expected to keep under? (source: gap-hunter Q2)

**Escalation & cross-team (gap-hunter Q3–Q5)**
- [ ] When you could not resolve a ticket, where did it go — named L2 team / engineering / product / specific person? Did you stay on the ticket or fully hand off? (source: gap-hunter Q3)
- [ ] Did you file bug reports into engineering's Jira yourself — with repro steps, logs, priority, severity? Did you own the repro before engineering picked it up? (source: gap-hunter Q4)
- [ ] Did you attend cross-functional meetings — weekly bug triage, support/engineering sync, stand-ups? (source: gap-hunter Q5)

**Product depth (gap-hunter Q7–Q8)**
- [ ] Did you run UAT / feature testing on new product releases before they shipped to customers? (source: gap-hunter Q7)
- [ ] Did you have access to internal admin / back-office dashboards to investigate customer-specific issues (account lookup, usage logs, data traces)? (source: gap-hunter Q8)

**Technical debugging (gap-hunter Q9–Q12 — biggest unlocked evidence stack)**
- [ ] Any API troubleshooting in your day-to-day (4xx/5xx status codes, authentication, rate limits, webhooks)? (source: gap-hunter Q9)
- [ ] Any log-diving — application logs, Datadog, Kibana, Splunk, Grafana, equivalent? (source: gap-hunter Q10)
- [ ] Any SQL / data queries to answer customer questions about their data at Databroker specifically? (source: gap-hunter Q11) — NOTE: SQL is a confirmed profile skill but tied to Open Mind Property, not Databroker
- [ ] Any browser devtools / network-tab work to reproduce front-end issues? (source: gap-hunter Q12)

**Tooling beyond Jira (gap-hunter Q13–Q14)**
- [ ] Which chat platform specifically — Intercom, Zendesk, Crisp, LiveChat, HubSpot, other? (source: gap-hunter Q13)
- [ ] Any remote-session / screen-share tool for live debugging with customers (Zoom, Whereby, TeamViewer, Intercom Inbox)? (source: gap-hunter Q14)

**Customer onboarding — distinct from new-hire (gap-hunter Q17)**
- [ ] Did you do customer onboarding (first-login setup, account provisioning, product walkthroughs) — or was that handled by a separate implementation / CSM team? (source: gap-hunter Q17)

**Incident trending / product feedback (gap-hunter Q20)**
- [ ] Did you produce any recurring-issue report fed back to product or engineering (weekly top-N, monthly trend)? (source: gap-hunter Q20) — would strengthen pool bullet 3 from passive "maintained records" to active "drove product improvements by surfacing X"

## blockchain-automation

NOTE: gap-hunter organised questions by TARGET-ROLE ARCHETYPE (the kind of next role that would cite this experience), since the role itself has no single JD archetype. I preserve those cluster labels below. The role plausibly feeds four archetypes: Junior DevOps/Cloud Ops, Manual QA/Testing, Ops/Team lead, and Web3 community/B2B sales.

**Per-bullet unblockers (critic round 1)**
- [ ] Bullet 14: which project(s) exactly — your own, a client's, or B2B partner? What specific tool/method protected project integrity — drip sale, vesting schedule, OTC, manual timing? (source: bullet-critic round 1) — BLOCKS id=14 rewrite in either form
- [ ] Bullet 5: was "node configuration" actually setting up Solana RPC nodes, running validator nodes, or just configuring paid RPC endpoints from Helius/QuickNode/Triton? (source: bullet-critic round 1) — BLOCKS id=5 strong-version rewrite
- [ ] Bullet 2/3: any concrete throughput improvement number — % gain, tx/sec, mint-rate delta? (source: bullet-critic round 1) — would unlock the full QA track
- [ ] Bullet 10: what kind of software was licenced — bots, proxy packs, Discord scripts, scanners? Any specific named tools you can now safely identify? (source: bullet-critic round 1)
- [ ] Bullet 11: approximate number of NFT projects researched/evaluated over the 2021–2023 period? (source: bullet-critic round 1)
- [ ] Bullet 12: Discord automation tooling — custom Discord.py bots, Autocode, Zapier, third-party bots (MEE6, Dyno), other? (source: bullet-critic round 1)
- [ ] Bullet 6: during what period was the self-teaching concentrated — start of the 2021–2023 run, ongoing, or late? (source: bullet-critic round 1)
- [ ] Bullets 7 and 8: did the 10-person testing group and the 30-person Solana ops group overlap in time or run sequentially? Any project/group names still mentionable now? (source: bullet-critic round 1)

**Cluster A — Junior DevOps / Cloud Ops archetype (gap-hunter Q1–Q6)**
- [ ] Which AWS services specifically — EC2, Lightsail, S3, CloudWatch — or just generic compute instances? Which Linux distro (Ubuntu, Debian, Amazon Linux)? (source: gap-hunter Q1)
- [ ] Which VPS provider — Hetzner, DigitalOcean, Contabo, OVH, Vultr, other? (source: gap-hunter Q2)
- [ ] Proxy stack — residential vs datacenter vs ISP proxies? Named provider (Bright Data, Smartproxy, IPRoyal, Soax)? (source: gap-hunter Q3)
- [ ] Any monitoring / alerting in place — Grafana, Datadog, or just cron + bash + Discord webhook? (source: gap-hunter Q4)
- [ ] Did you ever SSH into your servers for live debugging, or was everything panel-driven? Any shell-scripting for glue tasks (restart-bot.sh, log-rotate, cron)? (source: gap-hunter Q5)
- [ ] Did you use version control (git) for config files, env files, or scripts — even a private repo? (source: gap-hunter Q6)

**Cluster B — Manual QA / Software Testing archetype (gap-hunter Q7–Q10)**
- [ ] Did you keep test-case documentation (spreadsheet, Notion table) in any repeatable test-plan format? (source: gap-hunter Q7)
- [ ] Any regression testing when the tool vendor shipped updates — did you re-run old cases before rolling to production? (source: gap-hunter Q8)
- [ ] Did you produce written test reports for the vendor ("we found X under condition Y"), or was feedback verbal/chat only? (source: gap-hunter Q9)
- [ ] Any structured bug reports upstream to the vendor with repro steps, environment details, logs? (source: gap-hunter Q10)

**Cluster C — Operations / Team lead archetype (gap-hunter Q11–Q15)**
- [ ] Did you define OKRs / weekly targets / written goals for either group, or was performance assessed informally? (source: gap-hunter Q11)
- [ ] Onboarding for new group members — written doc, checklist, Loom-style walkthrough — or purely 1:1 mentoring? (source: gap-hunter Q12)
- [ ] Any weekly/monthly group review — stand-ups, retros, post-mortems when a project under-performed? (source: gap-hunter Q13)
- [ ] How did you track group-wide performance — shared dashboard, Notion, Google Sheet, pinned Discord channel? (source: gap-hunter Q14)
- [ ] Within each group, did you delegate specific responsibility domains (one member owned "scouting", another "test-case writing"), or was work undifferentiated? (source: gap-hunter Q15) — NOTE: profile already confirms group-level domain split (testing vs operations); question is specifically about intra-group role differentiation

**Cluster D — Web3 community / B2B sales archetype (gap-hunter Q16–Q19)**
- [ ] Any Discord server moderation of your own group's server — enforcing rules, handling complaints, banning? (source: gap-hunter Q16)
- [ ] Written outreach scripts / templates when messaging project owners — cold DM template, one-pager, sales deck? (source: gap-hunter Q17)
- [ ] How many project owners did you pitch in total? How many converted? Rough orders of magnitude are fine. (source: gap-hunter Q18)
- [ ] Any commercial outcomes you're comfortable citing — total revenue, number of projects closed, total licence deals signed? Even rough ranges (e.g. "mid five figures EUR in 2022") would land. (source: gap-hunter Q19)

**Cluster E — Risk / custody / commercial hygiene (gap-hunter Q20–Q23)**
- [ ] Wallet security practices — hot/cold segregation, hardware wallet, seed-phrase custody, any ops-security discipline worth surfacing? (source: gap-hunter Q20)
- [ ] Funds / treasury management — group-treasury wallets or personal-only? (source: gap-hunter Q21)
- [ ] Any compliance / KYC awareness on token-sale buyers (AML, US-persons exclusion)? (source: gap-hunter Q22)
- [ ] On the % -of-coins commission structure (scoped to this role, not memecoin): did you handle conversion to fiat, tax reporting in PL, bookkeeping? (source: gap-hunter Q23) — sales-compensation angle is absent from the pool

**Cluster F — Data / analytics (gap-hunter Q24–Q25, potential 5th archetype)**
- [ ] Any on-chain analytics — Dune Analytics, Flipside, Nansen, Solscan, Solana Explorer — to analyse project performance? (source: gap-hunter Q24)
- [ ] Any spreadsheet-heavy analysis — wallet P&L tracking, transaction-volume cohort analysis, project-ROI modelling? (source: gap-hunter Q25)

**Cluster G — Technical-depth nuance (gap-hunter Q26–Q27, bounded by profile hard rule)**
Profile hard rule stands: you did NOT code the automation software or create bots from scratch. These two questions probe the legitimate middle ground without violating that rule.
- [ ] Did you ever write ANY code — shell glue, Python scripts, JavaScript console snippets, browser extensions? Small scripts matter for ATS; they are not "building bots from scratch". (source: gap-hunter Q26)
- [ ] Did you read bot source code (open-source or vendor-shared) to understand behaviour, even without modifying it? "Read source" is a softer but legitimate technical-depth signal distinct from profile's current "read technical documentation". (source: gap-hunter Q27)

## trading-education

**Ruling recorded: 16h/day stays OUT of CV — "full-time" is the permanent ceiling (profile-warden round 2).**
**Ruling recorded: risk-management sub-domain framing is profile-safe — ask, don't infer (profile-warden round 2, on gap-hunter Q18).**

**Per-bullet unblockers (critic round 1)**
- [ ] Bullet 1: was the daily practice actually documented? Any surviving session notes, journal, trade log? (source: bullet-critic round 1) — BLOCKS id=1 strong-version rewrite (fallback approved without this artefact)
- [ ] Bullet 3: which specific category did you evaluate — brokers (IBKR/Saxo/XTB), data platforms (TradingView/Sierra Chart/NinjaTrader), indicator services (TrendSpider/LuxAlgo), backtesting frameworks (Pine Script/QuantConnect/Python-pandas), courses, mentors? Any ONE concrete category reopens this bullet slot. (source: bullet-critic round 1 + gap-hunter candidate #3) — BLOCKS bullet-3 reinstatement
- [ ] Bullet 4 (Notion KB content): what's actually in the Notion KB? Rough page count? Structured sections? Any specific content categories you're comfortable naming (strategies, indicators, market regimes, trade reviews, risk rules)? (source: bullet-critic round 1)
- [ ] Bullet 2 (markets + tool): which markets did the backtests cover — equities, crypto, FX, futures? Which backtesting tool/language — Pine Script, Python + pandas/backtrader, QuantConnect, manual Excel? (source: bullet-critic round 1) — single biggest ATS unlock for the role
- [ ] Any artefacts that survived the 2 years — GitHub repo, blog posts, public TradingView strategies, written research notes — as CV-viewable evidence? (source: bullet-critic round 1)
- [ ] Any informal certification, course completion, or named curriculum during the period (even a Udemy or ICT/SMC course module)? (source: bullet-critic round 1)
- [ ] Did the trading-study period produce any transferable software skill that now lives in AI Job Hunter or Open Mind Property — did backtesting teach you Python, data structures, or similar? (source: bullet-critic round 1)

**Quantitative / statistical signal (gap-hunter Cluster A — biggest unlock)**
- [ ] Did you compute quantitative metrics on backtests — win rate %, expectancy per trade, Sharpe ratio, max drawdown, profit factor? Or qualitative-only judgement? (source: gap-hunter Q1)
- [ ] Approximate number of strategies backtested across 2 years — handful, dozens, hundreds? (source: gap-hunter Q2)
- [ ] Did you write any custom indicators / scripts / formulas (Pine Script, MQL, Python, Google Sheets)? Even small self-authored scripts are engineering-adjacent. (source: gap-hunter Q3)

**Notion expert-level validation (gap-hunter Cluster B — supports merged Notion bullet)**
- [ ] Rough size of the Notion KB — page count, number of databases, rough word count? (source: gap-hunter Q4) — different question from critic's content-category one
- [ ] Advanced Notion features used — relational databases, formulas, linked views, templates, synced blocks, API? "Expert" needs specifics. (source: gap-hunter Q5)
- [ ] Is the Notion KB still live / did it survive as evidence? (source: gap-hunter Q6)

**Public output (gap-hunter Cluster C — strongest gap-bridge reframe)**
- [ ] Any public artefacts — Tweets/threads, Medium, YouTube, newsletter, public TradingView scripts, GitHub, a public Notion page? Even one public artefact converts "studied" → "produced". (source: gap-hunter Q7)
- [ ] Any Discord / forum participation where you helped other learners? Any mentoring? (source: gap-hunter Q8)

**Source curation / critical evaluation (gap-hunter Cluster D)**
- [ ] How did you filter credible TA educators from guru-noise? Any explicit criteria (public track record, open data, peer verification)? (source: gap-hunter Q9)
- [ ] Did you ever empirically test a guru's claimed results and confirm or debunk them? ("I tested X's claimed 80% win rate over 500 backtests" is a powerful bullet.) (source: gap-hunter Q10)
- [ ] Note-taking method — Cornell, Anki flashcards, Notion summaries, video-to-markdown pipeline? (source: gap-hunter Q11) — separate from "surviving artefacts"

**Self-management artefacts (gap-hunter Cluster E)**
- [ ] Any time log / habit tracker / personal OKRs during the period? (source: gap-hunter Q12)
- [ ] Structured weekly/monthly goal-setting and retrospectives? (source: gap-hunter Q13)

**Market scope + cross-role bridge (gap-hunter Cluster F)**
- [ ] Crypto-only, forex-only, equities, multi-asset? (source: gap-hunter Q14) — partially overlaps critic's markets question; answering one answers both
- [ ] Did the TA study ever feed back into the 2021–2023 blockchain role — e.g. token-launch timing strategy work in the memecoin role? (source: gap-hunter Q15) — cross-role consolidation bullet potential

**Risk-management study (gap-hunter Cluster G — framing ruled profile-safe)**
- [ ] Did you study risk management sub-domains — position sizing, R-multiples, stop-loss methodology, portfolio heat? (Studying ≠ running a trading business; safe under hard rule.) (source: gap-hunter Q16)
- [ ] Did you paper-trade or demo-trade as part of the study loop, or was the work purely theoretical/backtesting? (Paper/demo is CV-safe; real-money trading is not.) (source: gap-hunter Q17)

**Career-bridge narrative (gap-hunter Cluster H — most important for gap framing)**
- [ ] What did you want the 2 years to produce — a job, a trading business, a skill foundation? (Summary wording hinges on your own framing.) (source: gap-hunter Q19)
- [ ] What ended the period — deliberate pivot, financial constraint, Databroker 2025 offer? One line of narrative completes the gap story. (source: gap-hunter Q20) — timeline suggests Databroker but profile does not confirm it as cause
- [ ] Why this path over alternatives (bootcamp, formal degree, apprenticeship)? Optional — only if you have a crisp reason. (source: gap-hunter Q21)

## o2-debt

**Defaults recorded from profile (no Kamil answer needed unless he wants to override):**
- Language → English-only (profile: UK location + no bilingual mention).
- Channel → phone-only (profile mentions only "inbound calls").

**CRITICAL — BULLET-2 REPLACEMENT REQUIRED or role must be cut from CVs:**
Role drops to 2 bullets (below CV_Generation.md min-3 gate) without a distinct second-theme bullet. Answer ANY ONE of the following to reinstate the slot; otherwise role gets omitted from all target CVs.
- [ ] Bullet 2 replacement: what specific actions did your O2 debt calls involve? (source: bullet-critic round 1) — ANY ONE of these unlocks a distinct bullet:
  - Agreeing repayment plans?
  - Taking card payments?
  - Verifying identity under DPA (Data Protection Act)?
  - Routing to hardship / vulnerable-customer teams?
  - Arranging arrears holds or breathing-space?
  - Processing contract cancellations?

**Operational scale & KPIs (bullet-critic round 1)**
- [ ] Call volume — calls/day or calls/shift? (source: bullet-critic round 1)
- [ ] Any KPIs tracked — collection rate, promise-to-pay rate, Average Handle Time (AHT), quality score? (source: bullet-critic round 1)

**Regulation & compliance training (bullet-critic round 1)**
- [ ] Any FCA-regulated training completed — vulnerable customer awareness, CONC (Consumer Credit sourcebook) module, DPA training? (source: bullet-critic round 1)

**Systems (bullet-critic round 1)**
- [ ] Systems used — dialer (Avaya, Genesys, Five9), CRM (Salesforce, bespoke), payment gateway? (source: bullet-critic round 1)

**Role context (bullet-critic round 1)**
- [ ] Duration of the role and any named team within O2 (O2 UK / Telefonica UK / specific debt-recovery department)? (source: bullet-critic round 1)
- [ ] Any progression within the role (training responsibilities, mentoring new hires, quality-listener duties)? (source: bullet-critic round 1)

**FCA-world distinctive skills (gap-hunter round 1)**
- [ ] Complaints handling — did you log complaints, signpost to the internal complaints team, or escalate to the Financial Ombudsman Service (FOS)? (source: gap-hunter round 1) — distinct FCA skill separate from debt conversations
- [ ] Credit-file / CCJ / DMP awareness — did calls reference the customer's credit file, Debt Management Plans, or County Court Judgment risk? (source: gap-hunter round 1) — debt-domain literacy is a distinct JD theme
- [ ] Disposition / outcome coding — did you close calls with a wrap-up code (PTP / refused / ident-fail / callback)? (source: gap-hunter round 1) — universal debt-recovery skill
- [ ] QA / call monitoring — were you the subject of recorded-call QA audits, or ever a listener for others? Either side is transferable. (source: gap-hunter round 1)
- [ ] Post-call actions — did you send follow-up letters, SMS reminders, or arrange direct-debit mandates? (source: gap-hunter round 1)
- [ ] Safeguarding / vulnerability — did the role involve identifying vulnerability flags (bereavement, mental health, domestic abuse, gambling addiction) and routing accordingly? (source: gap-hunter round 1) — HIGHEST-TRANSFER skill if confirmed; key for banking / support / vulnerable-customer roles

## nhs-covid

**Defaults recorded from profile (no Kamil answer needed unless he wants to override):**
- Language → English-only (profile: UK location + no bilingual mention).
- Tier → Tier 3 (non-clinical) is strongly implied by "structured surveys" + "COVID-positive individuals" (Tier 2 was clinical professional tier). Profile does not verbatim-confirm — CV keeps tier-agnostic wording pending explicit Kamil confirmation.

**Operational scale (bullet-critic round 1)**
- [ ] Call volume — calls/day or calls/shift? Typical survey length per call? (source: bullet-critic round 1)
- [ ] Duration of the role within 2020–2021 window? Full-time or part-time? (source: bullet-critic round 1)
- [ ] Any productivity / quality KPIs — calls/day target, survey-completion rate, quality audit score? (source: bullet-critic round 1)

**Systems & tier (bullet-critic round 1)**
- [ ] System name — was it CTAS (Contact Tracing and Advisory Service), CTTAS, or a specific vendor platform (ServiceNow, Salesforce-based)? (source: bullet-critic round 1) — named system would transform bullet 2
- [ ] Explicit confirmation: Tier 3 (general public, non-clinical)? (source: bullet-critic round 1) — profile implies this but does not verbatim-confirm

**Training & languages (bullet-critic round 1)**
- [ ] Any specific training completed — NHS data protection module, safeguarding, vulnerable-individual protocol? (source: bullet-critic round 1)

**Escalation (bullet-critic round 1)**
- [ ] Any escalation route used — to PHE regional team, local authority, clinical tier? Any case-complexity handling? (source: bullet-critic round 1)

**Core interviewing methodology (gap-hunter round 1)**
- [ ] Close-contact elicitation — did you personally ask positive cases to name everyone they had been in close contact with in the prior 48h, or only complete the survey around it? (source: gap-hunter round 1) — the single highest-transfer interviewing-methodology skill in the role
- [ ] Empathetic call opening — positive-test disclosure was emotionally loaded. Was there a scripted empathy opener, and were you trained on it? (source: gap-hunter round 1) — transferable to safeguarding-adjacent roles

**Social / safeguarding dimension (gap-hunter round 1)**
- [ ] Isolation support payment — did your calls ever include signposting the £500 Test and Trace Support Payment or local authority welfare routes? (source: gap-hunter round 1)
- [ ] Safeguarding red flags — did you ever flag domestic-abuse indicators (confined-at-home with abuser during isolation), mental-health deterioration, or inability-to-isolate due to housing? (source: gap-hunter round 1) — highest-transfer soft skill from the archetype

**Operational tooling (gap-hunter round 1)**
- [ ] Language-line interpreter use — did you route non-English-speaking cases to interpreter services? (source: gap-hunter round 1)
- [ ] Data completeness coding — were your surveys audited for completeness (% fields filled, % contacts named)? (source: gap-hunter round 1) — direct bridge to research/ops roles
- [ ] Repeat contact — did the role involve re-contacting the same case across multiple calls (day-1, day-5, day-10 check-ins), or one-and-done? (source: gap-hunter round 1)
