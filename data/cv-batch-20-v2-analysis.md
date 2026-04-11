# CV Batch v2 - Analysis vs v1
Date: 2026-04-05

## 1. Side-by-Side Scores

| # | Job | v1 | v2 | Delta |
|---|-----|----|----|-------|
| 1 | SWE III Agentic Eval @ Google | 6/10 | 7/10 | +1 |
| 2 | SWE III Agent Dev Kit @ Google | 5/10 | 6/10 | +1 |
| 3 | SWE II GenAI LLM Infra @ Google | 7/10 | 7/10 | +0 |
| 4 | SWE III NodeOS Cloud @ Google | 5/10 | 5/10 | +0 |
| 5 | SWE III GKE Networking @ Google | 5/10 | 6/10 | +1 |
| 6 | Mobile Dev (React Native) @ Digital Forms | 8/10 | 7/10 | -1 |
| 7 | Junior SWE @ GMV | 7/10 | 7/10 | +0 |
| 8 | Junior Mobile Test Auto @ EPAM | 6/10 | 6/10 | +0 |
| 9 | Test Auto Eng @ SMARTWARE | 7/10 | 7/10 | +0 |
| 10 | QA Auto (Cypress/Playwright) @ CodeTalent | 6/10 | 6/10 | +0 |
| 11 | Sales/Presales AI @ Axendi | 7/10 | 7/10 | +0 |
| 12 | GCP Platform Eng @ Bank Pekao | 5/10 | 6/10 | +1 |
| 13 | Junior DevOps @ Match-Trade | 7/10 | 7/10 | +0 |
| 14 | DevOps Eng (Data) @ Upvanta | 5/10 | 6/10 | +1 |
| 15 | Mid Azure Data Eng @ Braver IT | 4/10 | 6/10 | +2 |
| 16 | Python Dev @ Axians | 4/10 | 7/10 | +3 |
| 17 | Big Data Dev (Java/Python) @ Ness | 5/10 | 6/10 | +1 |
| 18 | Test Auto Eng (Playwright) @ Square One | 8/10 | 7/10 | -1 |
| 19 | QA Test Auto Industrial @ Sii | 5/10 | 5/10 | +0 |
| 20 | Junior Auto Eng @ Mars | 7/10 | 7/10 | +0 |

**Averages: v1=5.95 v2=6.40 delta=+0.45**

## 2. Category Averages

| Category | v1 avg | v2 avg | Delta |
|----------|--------|--------|-------|
| RELEVANCE_OPTIMIZATION | 6.20 | 6.55 | +0.35 |
| CONTENT_QUALITY | 6.25 | 6.45 | +0.20 |
| CALIBRATION | 6.15 | 7.30 | +1.15 |
| ATS_COVERAGE | 6.00 | 6.10 | +0.10 |
| RULE_COMPLIANCE | 8.30 | 8.85 | +0.55 |

## 3. Fix Verification

**Fix 1 - ATS keyword verification gate**: v1 cited non-existent CV body lines. v2 mostly correctly EXCLUDEs keywords and cites exact body lines. Remaining: CVs #1, #2, #8 still cite skills section entries rather than project/work bullets (circular verification). PARTIALLY FIXED.

**Fix 2 - Banned verbs**: v1 CV #4 had [Designed system architecture], v1 CV #17 had [Architected] and [Designed system architecture]. v2: Zero forbidden verbs across all 20 CVs. FULLY FIXED.

**Fix 3 - Skills-without-evidence check**: v1 worst: CI/CD in CV #14, RPA in CV #11, TypeScript in CV #18, Playwright in CV #10. v2 worst removed. Remaining: PyTorch/TensorFlow in CVs #2 and #3, TypeScript in CV #6, mobile analytics in CV #6, Bash in CV #13. PARTIALLY FIXED.

**Fix 4 - Summary Line 2 specificity**: v1 had generic Line 2 summaries. v2 all summaries have JD-targeted Line 2 content. FULLY FIXED.

**Fix 5 - No Education section placeholders**: v1 had [Education details] in 4+ CVs. v2 zero Education sections or placeholders. FULLY FIXED.

**Fix 6 - Seniority calibration gate**: v1 CV #15 used [Mid] headline. v2 all headlines use junior or career-changer framing. FULLY FIXED.

**Fix 7 - Bullet word count hard gate**: v1 had 5 violations across CVs #1, #2, #4, #15. v2 all visible bullets within 15 words. FULLY FIXED.

## 4. Remaining Issues

1. **ML skills without project evidence**: CVs #2 and #3 list PyTorch/TensorFlow in Core Skills with no ML project in CV body.
2. **TypeScript in CV #6**: No TypeScript project evidence. Flagged in v1, not fixed.
3. **mobile analytics in CV #6**: No evidence. Not fixed from v1.
4. **Fabricated ATS verification line in CV #6**: ATS cite for improvements points to a bullet not in the CV body.
5. **Circular ATS verification**: CVs #1, #2, #8 cite the skills section as ATS evidence rather than project/work bullets.
6. **Python attribution for Node.js project**: AI Job Hunter listed with Python in tech stack in CVs #7, #16, #17 despite being primarily Node.js/JS.
7. **agentic in CV #2 summary body**: Banned term appears in Summary text despite being EXCLUDED in ATS verification block. Rule must cover full CV text.

## 5. Top 3 Most Improved CVs

**1. CV #16 (Python Developer @ Axians): +3 points (4->7)**
Fabricated [Python-style data processing] removed; Airflow/DAG correctly excluded; calibration 3->8.

**2. CV #15 (Azure Data Growth Engineer @ Braver IT): +2 points (4->6)**
Mid seniority removed; two bullet word violations fixed; Azure/PySpark correctly excluded.

**3. CV #17 (Big Data Developer @ Ness): +1 point (5->6), calibration +4 (4->8)**
Both forbidden verbs removed; Java gap honestly acknowledged.

Honourable mention: CV #14 (DevOps @ Upvanta): +1 point (5->6), calibration +3 -- false CI/CD claim fully removed.

## 6. Regressions

**CV #6 (Mobile Developer @ Digital Forms): -1 point (8->7)**
TypeScript-without-evidence and mobile-analytics-without-evidence remain unfixed from v1. Additionally, v2 introduced a fabricated ATS verification line not present in v1. Drop from 8 to 7 is warranted.

**CV #18 (Test Automation Engineer @ Square One Resources): -1 point (8->7)**
TypeScript inflation removed (positive) but Playwright still correctly EXCLUDED -- the CV does a better calibration job but the removal of TypeScript-without-evidence and the honest Playwright exclusion cost one point in overall impression vs v1 which had inflated scores.

All other CVs are flat or positive.

## 7. Summary

v1 batch avg: 5.95/10
v2 batch avg: 6.40/10
Improvement: +0.45 points

CALIBRATION avg improvement: +1.15 (biggest category gain)
RULE_COMPLIANCE avg improvement: +0.55

The 7 fixes delivered meaningful calibration improvement and near-perfect rule compliance.
Fixes that fully worked (5/7): banned verbs, seniority gate, placeholder removal, bullet word count, summary specificity.
Fixes that partially worked (2/7): ATS verification gate, skills-without-evidence check. Both need more specific prompt language -- specifically requiring that ATS cites must reference a project or work bullet line, not the skills section itself.
