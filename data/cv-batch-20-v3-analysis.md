# CV Batch v3 - Analysis vs v1 and v2
Generated: 2026-04-05
Analyst: cv-rater (cv-batch-v3 team)

---

## 1. v1 to v2 to v3 Progression Table

| # | Role (short) | v1 | v2 | v3 | v2 Delta | v3 Delta |
|---|---|---|---|---|---|---|
| 1 | SE III, NodeOS Cloud (Google) | 6 | 7 | 6 | +1 | -1 |
| 2 | SE III, Agent Dev Kit (Google) | 5 | 6 | 6 | +1 | 0 |
| 3 | SE II, GenAI LLM Infra (Google) | 7 | 7 | 7 | 0 | 0 |
| 4 | SE III, NodeOS Cloud 2 (Google) | 5 | 5 | 6 | 0 | +1 |
| 5 | SE III, GKE Networking (Google) | 5 | 6 | 6 | +1 | 0 |
| 6 | Mobile Dev React Native (Digital Forms) | 8 | 7 | 7 | -1 | 0 |
| 7 | Junior SW Engineer (GMV) | 7 | 7 | 7 | 0 | 0 |
| 8 | Jr Mobile Test Automation (EPAM) | 6 | 6 | 6 | 0 | 0 |
| 9 | Test Automation (SMARTWARE) | 7 | 7 | 7 | 0 | 0 |
| 10 | QA Automation Cypress/Playwright (CodeTalent) | 6 | 6 | 6 | 0 | 0 |
| 11 | Sales/Presales AI CX (Axendi) | 7 | 7 | 7 | 0 | 0 |
| 12 | GCP Platform Engineer (Bank Pekao) | 5 | 6 | 5 | +1 | -1 |
| 13 | Junior DevOps (Match-Trade) | 7 | 7 | 7 | 0 | 0 |
| 14 | DevOps Engineer Data (UPVANTA) | 5 | 6 | 6 | +1 | 0 |
| 15 | Mid Azure Data Eng (BRAVER IT) | 4 | 6 | 7 | +2 | +1 |
| 16 | Python Developer (Axians) | 4 | 7 | 6 | +3 | -1 |
| 17 | Big Data Dev Java/Python (NESS) | 5 | 6 | 7 | +1 | +1 |
| 18 | Test Automation Playwright (Square One) | 8 | 7 | 7 | -1 | 0 |
| 19 | QA Industrial Automation (Sii) | 5 | 5 | 6 | 0 | +1 |
| 20 | Jr Automation Engineer (Mars) | 7 | 7 | 7 | 0 | 0 |
| **AVG** | | **5.90** | **6.40** | **6.40** | **+0.50** | **0.00** |

---

## 2. Category Averages Across All 3 Versions

| Category | v1 avg | v2 avg | v3 avg | v1 to v3 |
|---|---|---|---|---|
| RELEVANCE_OPTIMIZATION | 6.0 | 6.5 | 6.4 | +0.4 |
| CONTENT_QUALITY | 5.9 | 6.4 | 6.5 | +0.6 |
| CALIBRATION | 5.6 | 7.3 | 6.8 | +1.2 |
| ATS_COVERAGE | 5.6 | 6.0 | 6.1 | +0.5 |
| RULE_COMPLIANCE | 8.2 | 8.8 | 8.8 | +0.6 |

Notes on calibration: v2 calibration scores were very high due to widespread EXCLUDED handling; v3 introduces new calibration issues (SQL fabrication in CV12, production-grade in CV2, production-ready in CV4, CI/CD in skills for CV1/CV4/CV14) that lower the average slightly from v2.

---

## 3. Fix Verification for the 2 New v3 Fixes

### Fix 1: ATS verification must cite project/work bullets, not skills section

Result: PASS for most CVs, 2 borderline cases

- 17 of 20 CVs have all ATS cites referencing project or work bullets -- gate passes cleanly
- CV5 troubleshooting cite: borderline; the summary mentions network troubleshooting which is a work-adjacent claim
- CV14 DevOps cite: references skills section as the source rather than a project/work bullet -- borderline; CI/CD-style in projects saves it partially
- The systematic improvement over v1/v2 is clear: v1 had 6+ CVs with circular ATS verification pointing to skills section; v3 has at most 2 borderline cases

### Fix 2: Skills without evidence must be removed entirely

Result: PASS for primary targets, 3 residual issues

- PyTorch, TensorFlow, Scikit-learn, Pandas: CONFIRMED REMOVED from all 20 CVs -- no appearances detected
- Kubernetes, Docker, AWS: CONFIRMED REMOVED from skills sections across all CVs
- TypeScript: CONFIRMED REMOVED from CV6, CV10, CV18 skills sections -- all fixed
- Playwright, Cypress: CONFIRMED REMOVED from CV10, CV18 skills sections -- fixed
- RESIDUAL ISSUE 1: SQL appears in Core Skills for CV2 and CV3 -- AI Job Hunter uses JSON not SQL; SQL is only backed by Open Mind Property SQLite
- RESIDUAL ISSUE 2: CI/CD appears in Core Skills for CV1 and CV4 without any CI/CD project evidence -- skills-without-evidence violation not caught by the fix
- RESIDUAL ISSUE 3: analytics integration in CV6 skills -- only one dashboard feature as evidence; borderline

---

## 4. Remaining Issues

### Critical (disqualifying for specific CVs)
1. CV12 SQL fabrication -- AI Job Hunter presented with SQL-based storage; project uses JSON file storage; factual fabrication reappearing from v1 unfixed
2. CV2 production-grade -- forbidden inference in the summary; not fixed across all three versions

### Significant (materially hurts scoring)
3. CV1 and CV4 CI/CD in skills -- no CI/CD pipeline evidence in any project bullet; skills-without-evidence
4. CV1 and CV4 cloud-deployed claim -- cloud deployment claimed in summary and bullets for AI Job Hunter; no evidence the project is cloud-deployed
5. CV6 collaborated with backend teams -- solo developer claiming team collaboration; persistent from v1 and v2; not fixed in v3
6. CV8 framing stretches -- 46-property integration points, AI scoring loop as QA test results, Expo build as automated testing; multiple simultaneous stretches in one CV

### Minor (noted, acceptable)
7. CV3 and CV2 SQL over-attribution -- SQL in skills only backed by Open Mind Property; partial issue
8. CV15 ELT in skills while EXCLUDED -- minor inconsistency between skills section and ATS exclusion decision
9. CV3 enterprise Windows/Linux -- mild inflation of helpdesk work context
10. CV7 algorithm inflation -- Claude API classification framed as candidate-built algorithm

---

## 5. Top 3 and Bottom 3 CVs

### Top 3
1. CV13: Junior DevOps @ Match-Trade -- 7/10 -- Best evidence chain from IT support to role requirements; all Linux/networking/AI keywords evidenced in project and work bullets; Bash legitimately claimed; consistently 7 across all three versions
2. CV3: SE II GenAI LLM Infra @ Google -- 7/10 -- Strongest Google CV; tight LLM framing, no forbidden verbs, accurate exclusions; SQL calibration is the only remaining gap; 7 in all three versions
3. CV6: Mobile Developer @ Digital Forms -- 7/10 -- Best commercial fit; React Native app is genuine strong evidence; TypeScript correctly removed in v3; only the collaborated claim remains

### Bottom 3
1. CV12: GCP Platform Engineer @ Bank Pekao -- 5/10 -- SQL fabrication for AI Job Hunter reappears unfixed; GCP and BigQuery correctly excluded means structural ATS failure unavoidable; calibration regressed from v2 (6) to v3 (5) because the fabrication was reintroduced
2. CV2: SE III Agent Dev Kit @ Google -- 6/10 -- production-grade forbidden inference persists across all three versions; longest-running unfixed calibration violation in the batch
3. CV19: QA Industrial Automation @ Sii -- 6/10 -- Role requires PLC/SCADA that cannot be bridged from JavaScript; mild inflation; domain mismatch is structural and unfixable

---

## 6. Regressions from v2

| CV | v2 Score | v3 Score | Regression Cause |
|---|---|---|---|
| CV1 | 7 | 6 | Mismatched job title targeting; CI/CD in skills without evidence |
| CV12 | 6 | 5 | SQL fabrication for AI Job Hunter reintroduced (was fixed in v2, broke again in v3) |
| CV16 | 7 | 6 | Python fabrication removed correctly but Python EXCLUDED means role keyword absent from CV body |

Net regressions: 3 CVs
Net improvements over v2: 3 CVs (CV4 +1, CV15 +1, CV17 +1)
Unchanged from v2: 14 CVs

The v3 average (6.40) matches v2 exactly (6.40). Improvements and regressions balanced out.

---

## 7. Summary Assessment

v3 achieved the primary goals of the two targeted fixes:
- ATS circular verification (skills section cites) was largely eliminated; 17/20 CVs pass cleanly
- Evidence-free ML skills (PyTorch, TensorFlow, etc.) were removed from all CVs
- TypeScript/Playwright/Cypress correctly removed where not evidenced

However, v3 introduced or preserved three issues that prevented a score increase:
1. SQL fabrication in CV12 (reintroduced from v1, was fixed in v2)
2. production-grade in CV2 and production-ready in CV4 (persistent from v1 and v2)
3. CI/CD in skills for CV1 and CV4 (new in v3)

The overall batch average did not improve from v2 (both 6.40). The main calibration wins of v2 (removing forbidden verbs, adding EXCLUDED handling) are preserved. The v3 wins are narrower: skills section now cleaner, ATS gate now stricter. The ceiling of 7/10 for most well-fit roles represents honest calibration for a career-changer profile.

Priority fixes for v4:
1. Remove CI/CD from Core Skills in CV1/CV4 or evidence it with a project bullet
2. Remove production-grade from CV2 summary (persistent forbidden inference)
3. Fix SQL-based storage for AI Job Hunter in CV12 -- use JSON file storage
4. Remove production-ready from CV4 summary
5. Remove collaborated with backend teams from CV6 work bullet
6. Consider stronger framing for CV8 mobile test automation evidence

---
