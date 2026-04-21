# Research: Job Description Field Coverage Analysis

**Date:** 2026-04-21  
**Scope:** 329 job descriptions (out of 454 total) from 7 portal scrapers  
**Method:** 7 parallel LLM analysts (Haiku, Explore mode), 50 jobs/agent  
**Fields audited:** `yearsRequired`, `skillsExplicitlyListed`, extracted `skills`

---

## Findings

### Years of Experience

| Metric | Value |
|--------|-------|
| Explicitly stated | **32 / 299** (10%) |
| Not stated | 267 / 299 (90%) |

**Distribution of stated years:**
| Years | Count |
|-------|-------|
| 1 | 2 |
| 2 | 10 |
| 3 | 13 |
| 4 | 2 |
| 5 | 5 |

**By source — only nofluffjobs states years:**
| Source | Years stated | Total in sample | % |
|--------|-------------|-----------------|---|
| nofluffjobs | 32 | 73 | **43%** |
| pracuj.pl | 0 | 138 | 0% |
| linkedin | 0 | 61 | 0% |
| bulldogjob | 0 | 16 | 0% |
| indeed | 0 | 6 | 0% |
| justjoin.it | 0 | 5 | 0% |

**Pattern:** Years appear as "X+ years", "Minimum X lata doświadczenia", "min. X letnie doświadczenie", "At least X years".

---

### Skills

| Metric | Value |
|--------|-------|
| Structured explicit list | **58 / 299** (19%) |
| Any skills mentioned (incl. narrative) | **171 / 299** (57%) |
| Zero skills extractable | **128 / 299** (42%) |
| Avg skills/job (all) | 2.5 |
| Avg skills/job (non-zero only) | 4.4 |

**Top 20 skills across corpus:**
| Skill | Mentions |
|-------|---------|
| Python | 58 |
| SQL | 33 |
| Azure | 27 |
| LLM | 21 |
| Machine Learning | 19 |
| GCP | 18 |
| CI/CD | 15 |
| ETL | 15 |
| AWS | 14 |
| ML | 14 |
| NLP | 14 |
| Databricks | 14 |
| ELT | 12 |
| Java | 12 |
| Git | 12 |
| Kubernetes | 11 |
| Spark | 10 |
| GenAI | 10 |
| PyTorch | 8 |
| RAG | 8 |

---

## Quality Issues (Devil's Advocate — analyst-7)

1. **LinkedIn stubs poison the batch** — 12/29 jobs in batch 7 were title-only with no body text. Zero extraction possible.
2. **Truncated descriptions** — pracuj.pl descriptions cut off mid-sentence (observed in batches 3, 6, 7). Skill lists may be incomplete.
3. **Required vs. mentioned conflation** — `skillsExplicitlyListed` captures structured "requirements" sections, but `skills` array may include skills mentioned in responsibilities/context, not explicitly required. No confidence scoring applied.
4. **Polish year patterns** — "3 rok studiów" (3rd year of studies) was parsed as 3 years experience in one case (Datafuze job). Edge case.

---

## Implications for Job Scoring

- Adding `yearsRequired` to the job schema would cover ~10% of jobs from descriptions alone (concentrated in nofluffjobs).
- `skillsRequired` (from explicit lists) covers 19% reliably; `skillsMentioned` covers 57% with lower confidence.
- LinkedIn/bulldogjob scraping returns insufficient description text to extract either field meaningfully.

---

## Open Questions

- Should `yearsRequired` be stored as a number or a range string (some jobs say "2–4 years")?
- Should skills be split into `skillsRequired` (from structured lists) vs `skillsMentioned` (from narrative)?
- Worth re-scraping LinkedIn/bulldogjob job bodies to improve coverage?

---

## Raw Data

Per-job extraction results: `/tmp/jd_analysis_1.json` through `/tmp/jd_analysis_7.json`  
Input batches: `/tmp/jd_batch_1.json` through `/tmp/jd_batch_7.json`
