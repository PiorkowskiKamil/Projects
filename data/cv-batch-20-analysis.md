# CV Batch #20 - Analysis
Compiled: 2026-04-05
Analyst: cv-rater (cv-batch-20 team)

---

## 1. Summary Table

| # | Role @ Company | Overall | Relevance | Content | Calib | ATS | Rules |
|---|---------------|---------|-----------|---------|-------|-----|-------|
| 1 | SWE III Agentic Eval @ Google | 6 | 7 | 6 | 6 | 7 | 8 |
| 2 | SWE III Agent Dev Kit @ Google | 5 | 6 | 5 | 5 | 6 | 7 |
| 3 | SWE II GenAI LLM Infra @ Google | 7 | 7 | 7 | 7 | 7 | 9 |
| 4 | SWE III NodeOS Cloud @ Google | 5 | 5 | 5 | 5 | 6 | 7 |
| 5 | SWE III GKE Networking @ Google | 5 | 5 | 6 | 7 | 6 | 9 |
| 6 | React Native Developer @ Digital Forms | 8 | 8 | 8 | 8 | 7 | 9 |
| 7 | Junior SWE @ GMV | 7 | 7 | 7 | 7 | 7 | 9 |
| 8 | Junior Mobile Test Auto @ EPAM | 6 | 6 | 6 | 7 | 5 | 7 |
| 9 | Test Automation Eng @ SMARTWARE | 7 | 7 | 7 | 7 | 7 | 9 |
| 10 | QA Automation Eng (Cypress) @ CodeTalent | 6 | 6 | 7 | 6 | 5 | 9 |
| 11 | Sales/Presales AI @ Axendi | 7 | 8 | 7 | 7 | 7 | 9 |
| 12 | GCP Platform Eng @ Bank Pekao | 5 | 5 | 6 | 6 | 4 | 9 |
| 13 | Junior DevOps @ Match-Trade | 7 | 7 | 7 | 7 | 7 | 9 |
| 14 | DevOps Data Eng @ Upvanta | 5 | 6 | 6 | 5 | 5 | 9 |
| 15 | Mid Azure Data Eng @ Braver IT | 4 | 5 | 5 | 5 | 5 | 4 |
| 16 | Python Developer @ Axians | 4 | 5 | 4 | 3 | 5 | 8 |
| 17 | Big Data Dev (Java/Python) @ Ness | 5 | 5 | 5 | 4 | 5 | 8 |
| 18 | Test Auto Eng (Playwright) @ Square One | 8 | 8 | 8 | 7 | 8 | 9 |
| 19 | QA Industrial Auto @ Sii | 5 | 4 | 6 | 7 | 4 | 9 |
| 20 | Junior Auto Eng @ Mars | 7 | 7 | 7 | 7 | 7 | 9 |
| **Avg** | | **6.0** | **6.25** | **6.35** | **6.15** | **5.90** | **8.25** |

---

## 2. Score Distribution

| Band | Count | CVs |
|------|-------|-----|
| 9+ | 0 | None |
| 8-8.9 | 2 | #6 (Digital Forms), #18 (Square One) |
| 7-7.9 | 6 | #3 (Google GenAI), #7 (GMV), #9 (SMARTWARE), #11 (Axendi), #13 (Match-Trade), #20 (Mars) |
| 6-6.9 | 4 | #1 (Google Agentic), #8 (EPAM), #10 (CodeTalent), #12 is 5 |
| 5-5.9 | 7 | #2, #4, #5, #12, #14, #17, #19 |
| < 5 | 2 | #15 (Braver Azure, 4/10), #16 (Axians Python, 4/10) |

**Corrected distribution:**
- 8+: 2 CVs (10%)
- 7+: 8 CVs (40%) -- #3, #6, #7, #9, #11, #13, #18, #20
- 6+: 10 CVs (50%) -- adds #1, #8, #10
- <6: 10 CVs (50%) -- #2, #4, #5, #12, #14, #15, #16, #17, #19 + #3 is 7
- <5 (failing): 2 CVs (10%) -- #15, #16

No CV achieved 9/10. The two 8/10 CVs had direct, strong project-role matches (React Native app for mobile role; IT support + scripting for Playwright automation).

---

## 3. Most Common Issues Across the Batch

**1. ATS keywords claimed in metadata but missing from CV body (16/20 CVs)**
The generator tracked keywords in a Top JD Keywords Used header but frequently failed to place all claimed keywords in the actual CV text. Worst offenders: BigQuery absent from Bank Pekao CV (#12), Cypress absent from CodeTalent CV (#10), Xray absent from SMARTWARE CV (#9). This is a systemic mismatch between intent and execution.

**2. Bullet word count violations -- 15-word limit exceeded (6 violations across 5 CVs)**
CVs #1, #2, #4, #8, #15 (two violations), each had at least one bullet exceeding 15 words. The pattern: bullets combining project description + tech stack + scale indicator in a single sentence. The fix is splitting: one bullet for what + scale, one for the engineering achievement.

**3. Forbidden inference verbs: [architecture], [designed system architecture], [architected] (3 CVs: #4, #12 indirect, #17)**
Three CVs used language explicitly prohibited by CV_Generation.md forbidden_inference_rules. [system architecture] and [Architected] imply ownership and design authority that a solo side-project does not prove.

**4. Listing tools as skills without demonstrated evidence (5 CVs: #2, #10, #14, #18, #3)**
[enterprise-grade], Playwright, CI/CD pipelines, TypeScript, [code review] -- all listed in skills/bullets without any project demonstrating their use. This is the most damaging calibration pattern because it is the easiest for a recruiter to expose in an interview.

**5. Fabricated technical detail (1 CV: #16)**
[Python-style data processing] applied to a React Native/Node.js app is an outright fabrication. This is the most serious violation in the batch -- a direct factual falsehood, not an inflation or overclaim.

**6. Generic Summary Line 2 (8+ CVs)**
The second summary line defaulted to a generic formulation (cross-team collaboration, IT support background with X) that could appear on any CV. The rule requires Line 2 to explain relevance to THIS specific role -- many CVs failed this test.

**7. [Education details] placeholder not filled**
All CVs retain the [Education details] placeholder from the template. While this is a generator artifact (no education data was provided), the prompt should handle missing data gracefully -- either with [Not specified] or by omitting the section.

---

## 4. Category Variance Analysis

| Category | Mean | Min | Max | Range | Verdict |
|----------|------|-----|-----|-------|--------|
| RULE_COMPLIANCE | 8.25 | 4 | 9 | 5 | Mostly consistent -- two outliers drag down |
| CONTENT_QUALITY | 6.35 | 4 | 8 | 4 | Moderate variance |
| RELEVANCE_OPTIMIZATION | 6.25 | 4 | 8 | 4 | Moderate variance -- fit quality drives this |
| CALIBRATION | 6.15 | 3 | 8 | 5 | High variance -- fabrications/inflations pull outliers far down |
| ATS_COVERAGE | 5.90 | 4 | 8 | 4 | Most variable category; most penalized |

**Most consistent category:** RULE_COMPLIANCE. 16 of 20 CVs scored 9/10; the few failures were concrete violations (word counts, seniority framing). The rules are well-understood by the generator.

**Most variable category:** ATS_COVERAGE and CALIBRATION (tied on range). ATS_COVERAGE is pulled low when the role has specific tool requirements the candidate cannot claim -- this is partially unavoidable given fit gaps. CALIBRATION varies widely because a single fabrication or forbidden verb can drop a CV from 8 to 3 -- high stakes for a rule violation.

---

## 5. CV_Generation.md Improvements Suggested by Recurring Patterns

**5.1 Add an explicit ATS verification step to the generation prompt**
The current prompt says: [Before finalizing, verify each of the top 10 keywords actually appears in the final CV]. This is not being reliably executed. Add a mandatory output step: generate the list of top 10 keywords, then for each one cite the line in the CV where it appears. If it does not appear, either add it or document why it was excluded. This will surface the Cypress/BigQuery/Xray misses before submission.

**5.2 Add a specific [Designed/Architected] verb blacklist to evidence_binding**
The current forbidden_inference_rules prohibit [architecture ownership from day one] but do not explicitly ban the verbs [Architected] and [system architecture]. CVs #4 and #17 used these exactly. Add a bullet: [Do not use the verbs Architected, Designed system architecture, or Owned system design -- these imply architecture authority; use Built, Shipped, or Implemented instead.]

**5.3 Add a [skills without evidence] check to the red_team_check**
The current red_team_check asks: [Is this explicitly supported by the candidate data?] but the generator still listed Playwright, CI/CD, TypeScript, and code review without evidence. Add a specific test: [For every item in the skills section, can you point to a project or role that demonstrates it? If not, remove it or add (familiar/learning).]

**5.4 Add a [Summary Line 2 specificity test] to summary_rules**
The current rule says Line 2 must explain relevance to THIS specific role, but 8+ CVs defaulted to generic phrases. Add a negative example: BAD: [IT support background with cross-team collaboration]. GOOD: [IT support background with hands-on Linux administration and TCP/IP troubleshooting -- directly relevant to networking diagnostics in the role.]

**5.5 Handle missing education explicitly in the template**
Add to length_constraints or output section: [If education data is not specified, omit the Education section entirely. Do not write [Education details] or any placeholder.]

**5.6 Add a [seniority calibration gate] for mid/senior roles**
CV #15 used [Mid] framing for a role requiring mid-level Azure data engineering, when the candidate is an IT Helpdesk Specialist. Add: [If the job requires mid-level or senior experience and the candidate has no matching employment, use junior or career-changer framing. Do not match the seniority level of the job description.]

**5.7 Strengthen the bullet-word-count check**
The rule says max 15 words per bullet but 6 violations occurred. Add to the red_team_check: [Count the words in every bullet. Any bullet over 15 words must be rewritten before finalizing. Bullets over 15 words are a hard failure.]

---

## 6. Top 3 Best CVs

**#1 Best: CV #6 -- React Native Developer @ Digital Forms (8/10)**
This CV works because the candidate has a real, complete React Native project that directly matches the job requirements. The 46-property app with iCal sync, route optimisation, and role-based auth is genuinely impressive evidence for a mobile developer role. Projects are correctly placed before experience. Headline is calibrated. The only weaknesses are a generic summary Line 2 and a mild analytics inflation. This is what strong fit looks like: the best available evidence is front and center, and nothing is inflated to close a gap that does not exist.

**#2 Best: CV #18 -- Test Automation Engineer (Playwright) @ Square One Resources (8/10)**
The strongest QA CV in the batch. The summary is uniquely attributable -- REST API testing across 7 integrations + PowerShell/Bash scripting + systematic IT support diagnostic approach is a combination no other candidate can replicate. The CV correctly leads with specificity and uses [Azure (familiar)] as a model for honest hedging. The only issues (Playwright without proof, TypeScript without proof) are both mild and consistent with a candidate actively building toward those skills. This CV demonstrates that a partial fit can score well if the available evidence is used with precision and integrity.

**#3 Best: CV #11 -- Sales/Presales Consultant @ Axendi (7/10)**
Recognized as the most creative repositioning in the batch. Using IT support discovery conversations as evidence of presales client needs analysis is a legitimate, non-inflated claim -- and it is the kind of insight that separates a strong CV writer from a mediocre one. The AI workflow demo angle is also clever. Held back by soft language in the summary and the unfounded RPA listing, but the core repositioning logic is exactly what CV_Generation.md demands: emphasize adjacent experience and transferable strengths; do not fake what you cannot prove.

---

## 7. Bottom 3 CVs and What Went Wrong (Writing-wise)

**#1 Worst: CV #16 -- Python Developer @ Axians IT Poland (4/10)**
The critical failure is a fabricated technical detail: [Python-style data processing] applied to a React Native/Node.js/SQLite app that contains no Python whatsoever. This is not a stretch or overclaim -- it is a factual falsehood. The CV_Generation.md rules exist precisely to prevent this: [Never invent or exaggerate titles, employers, dates, metrics, certifications, tools, scope]. The generator invented a technology in order to fill a keyword gap, which is the worst possible response to a partial fit. The correct response was to note the Open Mind Property project honestly and let the AI Job Hunter Python pipeline carry the Python evidence.

**#2 Worst: CV #15 -- Mid Azure Data Growth Engineer @ Braver IT (4/10)**
Two separate bullet word violations (both 16 words) combined with a [Mid] seniority overclaim and the complete absence of Azure from the CV body (despite appearing in the headline) make this the worst rule-compliance score in the batch. The generator correctly identified the ETL framing as the strongest play, but then failed to execute on the mechanics: bullets are too long, Azure is never placed in the body, and PySpark -- the role core requirement -- is silently skipped rather than acknowledged as a gap. A 4/10 on rule compliance means the document would fail an ATS screen on basic formatting before a human ever reads it.

**#3 Worst: CV #2 -- Software Engineer III, Agent Dev Kit @ Google (5/10)**
A useful case study in inflation cascading through a CV. One overclaim ([enterprise-grade app]) compounds into another ([AI safety checks]) which makes the summary feel untrustworthy, which causes the recruiter to discount the genuinely strong evidence (dual-model pipeline). The generator had strong material -- the Haiku/Sonnet pipeline is a legitimate differentiator for an AI SDK role -- and buried it under claims that a skeptical recruiter will immediately recognize as inflated. The fix is simple: remove [enterprise-grade], replace [AI safety checks] with [structured prompting for output reliability], and the CV scores 7. Inflation is a choice, and it is always the wrong one.

---

## 8. Key Conclusions

- **Average overall score: 6.0/10** -- below the 7.5 threshold the system uses as a quality gate; the prompt is not consistently producing interview-ready CVs
- **RULE_COMPLIANCE is the most reliable category** (avg 8.25) -- the generator understands the structural rules well
- **ATS_COVERAGE is the weakest category** (avg 5.90) -- the ATS verification step is not being executed consistently
- **Calibration is the highest-risk category** -- one fabrication drops a 7 to a 4; the generator needs stronger red-team gates
- **The AI Job Hunter evaluation loop is consistently the strongest differentiator** -- appears in 18/20 CVs with specific, accurate wording; this is the candidate unique hook and should be the first thing after the headline in every applicable CV
- **The [Education details] placeholder is a universal bug** -- easily fixed with a prompt instruction
- **Role-fit quality correlates strongly with score** -- CVs #4, #5, #19 score 5/10 not because of poor writing but because the generator cannot bridge to OS kernel engineering or industrial SCADA; this is expected and correct behavior from a calibration standpoint
