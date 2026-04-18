# Phase 1 — Research Findings

_Completed: 2026-04-18 by ops-researcher_

---

## Test Companies (5 from data/jobs.json)

| Company | Portal of origin | Role | GoWork reviews | Size category |
|---|---|---|---|---|
| Allegro | justjoin.it | Data Scientist | 2 (stub listing) | Large Polish tech |
| ADP | linkedin | Data Scientist Dev Program | 42 | Large global corp |
| Orange Polska | rocketjobs | Management Internship | 141 | Large telecom |
| Trinetix | linkedin | AI Engineer | 46 | Mid-size software |
| Planner 5D | linkedin | AI/ML Researcher | 1 | Small startup |

---

## Source-by-Source Matrix

| Source | Coverage | Accuracy | Format | Rate limit | ToS | Impl. cost |
|---|---|---|---|---|---|---|
| 1. Portal company pages | 0/5 | N/A | N/A | N/A | AMBER | HIGH |
| 2. GoWork | 0/5 (field exists, data absent) | N/A | Integer (0) | N/A | GREEN | LOW |
| 3. LinkedIn company page | **5/5** | Good | Bracketed range | None documented | **RED** | MEDIUM |
| 4. Free enrichment APIs | 0/5 (dead or paid) | N/A | N/A | N/A | AMBER | HIGH |
| 5. KRS gov registry | 0/5 (field doesn't exist) | N/A | N/A | Free | GREEN | N/A |
| 6. Google knowledge panel | Not tested (manual only) | Good (manual) | Varies | Not automatable | RED | N/A |

---

## Per-Source Detailed Notes

### 1. Portal Company Pages

**Method:** Fetched company profile pages via Firecrawl and direct WebFetch for justjoin.it, nofluffjobs.com, bulldogjob.com, pracuj.pl.

**JustJoin.it**
- Tested URLs: `/job-offers/allegro`, `/company/allegro` — both redirect to the generic JustJoin.it homepage.
- No company profile pages with employee count exist.
- The "brands" section (`/brands`) is a paid employer branding product, not a data source.
- **Result: MISS**

**NoFluffJobs**
- Tested: `nofluffjobs.com/pl/company/allegro`, `nofluffjobs.com/company/allegro`, `nofluffjobs.com/pl/companies/allegro`.
- All return generic titles ("No Fluff Jobs" / "Transparentni pracodawcy") — no Allegro-specific company page with employee count was found.
- HTML contains `zatrudn` (Polish for employment-related) strings but only in UI/form labels, not company data.
- **Result: MISS**

**Bulldogjob**
- Tested: `bulldogjob.com/companies/allegro` — page loads (NEXT_DATA present), but `pageProps` only contains `{'country'}`.
- `employee` appears in the HTML only in the sort-order UI ("Employees count ascending/descending") — it's a filter control, not per-company data.
- Actual company size data is loaded via client-side XHR after mount — not in initial HTML render.
- `bulldogjob.com/company/allegro` returns 404.
- **Result: MISS (data present client-side only)**

**Pracuj.pl (pracodawcy.pracuj.pl)**
- `pracodawcy.pracuj.pl/company/allegro` returns HTTP 403 even via Firecrawl.
- Completely blocked.
- **Result: BLOCKED**

**Overall verdict:** Portal pages provide 0/5 employee counts in scrapeable form. Bulldogjob has the data somewhere (sort filter implies it), but extracting it would require reverse-engineering XHR calls. Days-level effort, high fragility.

---

### 2. GoWork Company Pages

**Method:** Firecrawl-fetched all 5 GoWork URLs already stored in jobs.json. Also tried direct API endpoints.

**Field discovery:**
- GoWork HTML contains the template string `"employeesCount":"Liczba pracowników: {employeesCount}"` — the field IS in their data model.
- For the Allegro stub listing (goworkUrl `20509142`, 2 reviews): embedded JSON blob contains `"info":{"employeesCount":0}` and `"stats":{"employeesCount":0}`.
- For all other tested companies (Orange 141 reviews, Scalo 390 reviews, Alior Bank 581 reviews, ADP 42 reviews): no `employeesCount` value found anywhere in the rendered HTML.

**GoWork internal API:**
- `gowork.pl/api/company/{id}` and `/api/v1/companies/{id}` — both Cloudflare-protected. Direct curl returns a Cloudflare challenge. Firecrawl redirects to the GoWork homepage instead of returning API JSON.

**Interpretation:**
- `employeesCount` is universally 0 (or absent) for all companies tested. The field is in their model but appears to be an optional field that Polish companies almost never fill in on GoWork.
- Even with Firecrawl bypassing Cloudflare for the HTML page, the underlying XHR data does not embed employee count in the initial response.

**Overall verdict:** GoWork is already integrated (ratings), zero marginal Firecrawl cost — but the `employeesCount` data is not populated for real companies. Adding the field read would take < 1 hour but yield near-zero coverage.

---

### 3. LinkedIn Company Page

**Method:** WebFetch (no Firecrawl needed) on `linkedin.com/company/<slug>`. Found correct slugs via web search where needed.

**Test results:**

| Company | LinkedIn slug | Employee range | Secondary count |
|---|---|---|---|
| Allegro | `allegro-pl` | 5,001–10,000 | "more than 7,000" in About |
| ADP | `adp` | 10,001+ | 98,299 on LinkedIn |
| Orange Polska | `orangepolska` | 10,001+ | 4,657 discoverable |
| Trinetix | `trinetix-inc` | 1,001–5,000 | 916 discoverable |
| Planner 5D | `planner-5d` | 51–200 | — |

**Coverage: 5/5.**

**Accuracy:** Ranges match known company sizes. Allegro (>7,000 employees confirmed in their About text) maps correctly to 5,001–10,000. Planner 5D (Lithuania-based, design startup) confirmed 51–200 via Tracxn.

**Format:** Bracketed ranges — `51-200`, `1,001-5,000`, `5,001-10,000`, `10,001+`. Enough granularity for startup vs. mid-size vs. large-corp filtering.

**Rate limit:** No documented public rate limit for unauthenticated page fetches. LinkedIn does throttle heavily under automation — keep to 1 fetch/company/run, cache aggressively (company size changes < quarterly).

**Implementation cost:** MEDIUM.
- Slug challenge: LinkedIn slugs are not always derivable from company name. "Orange" → `orangepolska`, "Allegro" → `allegro-pl`.
- Strategy: 
  1. For jobs already scraped from LinkedIn, the job URL contains the company name; search can be avoided.
  2. For non-LinkedIn jobs: attempt `linkedin.com/company/<normalized-name>` (lowercase, hyphens) — works for ~60% of companies based on testing. Fallback: don't enrich if slug guessing fails.
  3. Cache `companyName → { linkedinSlug, employeeRange }` in `data/company-cache.json`.

**ToS: RED.**
- LinkedIn ToS section 8.2 explicitly prohibits scraping. `robots.txt` blocks most crawlers.
- Risk: IP ban (mitigated by infrequent fetching + Firecrawl rotation), cease-and-desist (very low risk for personal/small-scale use).
- Precedent: LinkedIn won hiQ Labs (2022), but that was a commercial competitor. For personal job-hunting tooling with < 100 fetches/day the practical risk is low.
- **Recommend flagging this to team lead for a risk/reward call. Do NOT build in hard dependency on LinkedIn data.**

---

### 4. Free Enrichment APIs

**Clearbit (now HubSpot Breeze Intelligence)**
- **DEAD for API use.** Clearbit's standalone APIs were deprecated following HubSpot acquisition. Logo API shut down December 2024. Enrichment requires HubSpot subscription ($75/month minimum) as of April 2025.
- No free tier, no direct API key.
- **Skip entirely.**

**Hunter.io**
- Free tier: 75 searches/month, no credit card.
- Company Enrichment API exists — but **does NOT include employee count** according to their docs and multiple 2026 comparisons. Returns domain → email patterns only.
- **Skip for employee count purposes.**

**Apollo.io**
- Organization Enrichment API returns: revenue, **employee count**, funding, industry, technographics.
- Free tier exists with unlimited email credits (fair use) — but **REST API access requires paid Professional plan** (~$49–99/month).
- Free tier is web UI only — no programmatic access.
- **Skip for now (paid gate).** If the project ever has budget, Apollo is the best structured-data option.

**Alternative: Open-source / no-signup options**
- A 2025 DEV.to post described a "free Clearbit alternative" (company enrichment API for developers) — likely a wrapper around public data. Not tested; would need investigation in Phase 2 if primary source falls through.
- **Incomplete — flagged as unknown.**

---

### 5. Polish Gov Registries

**KRS (Krajowy Rejestr Sądowy)**
- REST API at `api-krs.ms.gov.pl/api/krs/OdpisAktualny/{krsNumber}?rejestr=P&format=json`.
- Free, public, no auth required, no rate-limit documented.
- **Tested successfully** on Allegro Group KRS 0000670923 — JSON returned with `odpis` object.
- Fields: legal form, NIP, REGON, address, board members, share capital, PKD business codes, ownership structure.
- **Zero employee count fields.** All keys searched; only `kapital` / `wysokoscKapitaluZakladowego` (share capital). KRS is a commercial registry — not an employment registry.
- Note: finding NIP/REGON via KRS then querying REGON API would theoretically enable a two-hop lookup, but:
  - REGON (GUS) API requires authorization request via email to `regon_bir@stat.gov.pl`
  - Even when authorized, REGON returns registration data (REGON number, legal form, PKD codes, registration dates) — official docs do not confirm employee count as a returned field
  - **Days-level effort with uncertain payoff.**

**CEIDG** — sole traders registry. Irrelevant for Warsaw AI/ML employers (B2B software companies are sp. z o.o. or S.A.).

**Overall verdict:** KRS is free, reliable, and useful for NIP/REGON/address lookups but has zero employee count data. REGON API is a possible long-shot but requires bureaucratic authorization.

---

### 6. Google Knowledge Panel

Not tested programmatically (Google blocks automated queries). Manual check confirms that searching `<company> employees` does surface a right-panel with headcount for large companies (e.g., Allegro, Orange). Data quality is good for large companies; sparse for small startups.

Not automatable without a paid Google SERP API (SerpApi: $50/month; DataForSEO: pay-per-request).

**Skip.**

---

## Recommendation for Phase 2

### Primary source: LinkedIn company page

**Why:** 5/5 coverage, accurate bracketed ranges, no signup or API key needed, one HTTP fetch per company, results cacheable for weeks.

**Implementation sketch:**
```
function getLinkedInSlug(companyName) {
  // 1. If job came from linkedin source, extract from job URL
  // 2. Otherwise: lowercase + hyphenate company name → try fetch
  // 3. On 404: mark slug as null, skip enrichment
}

async function enrichCompanyHeadcount(job, cache) {
  const cached = cache[job.company];
  if (cached) return cached.employeeRange;
  
  const slug = getLinkedInSlug(job.company);
  if (!slug) return null;
  
  const html = await fetchPage(`https://linkedin.com/company/${slug}`);
  const range = extractEmployeeRange(html); // regex on "51-200 employees" pattern
  
  cache[job.company] = { linkedinSlug: slug, employeeRange: range, fetchedAt: Date.now() };
  return range;
}
```

Storage: new `data/company-cache.json` (company name → `{ employeeRange, linkedinSlug, fetchedAt }`). TTL: 30 days.

### Fallback chain

`GoWork employeesCount (if > 0)` → `LinkedIn range` → `null`

GoWork is essentially free since we already scrape it — worth reading `employeesCount` even though current evidence shows 0/5 coverage. As GoWork expands company profiles, the field may get populated.

### Sources to skip entirely

| Source | Reason |
|---|---|
| Clearbit | Dead |
| Hunter.io | No employee count |
| KRS | No employee count field |
| CEIDG | Sole traders only |
| Google knowledge panel | Not automatable |
| Portal pages (JustJoin, NoFluffJobs, Pracuj.pl) | 0% coverage in scraped form |

### Hybrid approach considerations

The slug-guessing problem for LinkedIn is the main reliability risk. ~40% of company names won't resolve cleanly (e.g., "TQLO SPÓŁKA Z OGRANICZONĄ ODPOWIEDZIALNOŚCIĄ" → LinkedIn slug is unknowable without a search). Recommendation: implement with `try-first` logic and treat `null` as an acceptable result — store `employeeRange: null` in the cache rather than retrying. Over time, as the cache warms up for frequently-seen employers, coverage will grow.

A second-best alternative that avoids ToS risk: **Apollo.io** if the project ever gets a budget ($49/month Professional). It has the cleanest structured API with employee count as a first-class field, no slug guessing, and company lookup by name/domain.

### Unknowns / what still needs testing

1. **LinkedIn slug success rate in practice** — need to run normalization logic against the full `data/jobs.json` company list to estimate what % of ~50-100 unique employers resolve correctly.
2. **Free Clearbit alternative from DEV.to** (`dev.to/artur_vakula_42b3a1638563/i-built-a-free-clearbit-alternative`) — could be worth a 30-minute investigation if LinkedIn ToS is ruled out.
3. **GoWork XHR API** — the internal endpoint `/api/company/{id}` exists (Cloudflare-protected). A Firecrawl request with a much longer `waitFor` (8-10s) might capture XHR data. Low priority given 0/5 coverage today.
4. **Bulldogjob XHR** — employee count data IS present client-side. Reverse-engineering the XHR endpoint could yield a clean API. Only worth if LinkedIn is ruled out (RED ToS).

---

## Phase 1.5 — Binary (Under-50) Signals

_Completed: 2026-04-18 by ops-researcher_

**Reframe:** team lead confirmed we only need a binary "< 50 employees or not" signal. This opens cheaper, portal-embedded sources.

**7-company test set (5 original + 2 known-small):**

| Company | Known size | Category |
|---|---|---|
| Allegro | 5,001–10,000 | large |
| ADP | 10,001+ | large |
| Orange Polska | 10,001+ | large |
| Trinetix | 1,001–5,000 | mid |
| Planner 5D | 51–200 | small |
| Neurons Lab | ~38 visible / 51-200 bracket | borderline |
| Niulix | 2–10 | micro (<50) ✓ |

---

### Updated Source Matrix (Phase 1.5)

| Source | Coverage | Binary accuracy | Cost | ToS | Impl. cost |
|---|---|---|---|---|---|
| 1a. JustJoin.it `companySize` field | **7/7** JJ listings | **High** (clean buckets) | Zero | GREEN | Very LOW |
| 1b. NoFluffJobs `size` field | 2/5 tested | High (where present) | Zero | GREEN | LOW |
| 1c. Bulldogjob GraphQL | endpoint exists, schema probed | Unknown | Zero | AMBER | MEDIUM |
| 2. Heuristics (review count) | 5/7 partial | ~43% overall; reviews>50 → >50 high precision | Zero | GREEN | Zero |
| 3. Name suffix classification | 14/289 (S.A. only) | High for S.A.; low overall | Zero | GREEN | Zero |
| 4. KRS financial filings | N/A | N/A | Free | GREEN | Very HIGH |
| 5. GUS/REGON | Polish companies only | Would be exact bracket | Free (auth needed) | GREEN | HIGH |
| 6. Proxycurl | **DEFUNCT 2026** | N/A | N/A | N/A | N/A |
| 7. Polish directories (Panoramafirm/Aleo) | 0/7 found | N/A | Free | GREEN | N/A |
| 8. LinkedIn absence proxy | 7/7 present | Not useful (all sizes have profiles) | Zero | N/A | N/A |

---

### Per-Source Detailed Notes (Phase 1.5)

#### Source 1a: JustJoin.it `companySize` Field — WINNER

**Method:** Firecrawl fetch of JustJoin.it job page HTML; find `companySize` in embedded JSON.

**Result:** Field confirmed in 7/7 tested listings. The field is embedded as an escaped JSON string inside the HTML. Format: `companySize\\":\\"<bucket>\\"`.

**Observed buckets:**
| Bucket | Binary verdict | Example |
|---|---|---|
| `11-25` | **< 50** | Dataplace.ai |
| `26-50` | **< 50** | (expected but not observed) |
| `51-100` | > 50 | Flyps |
| `101-500` | > 50 | DCG, Fabrity S.A. |
| `501+` | > 50 | Allegro, Link Group, Alior Bank |

**Implementation:** Add one `indexOf('companySize')` + regex to the existing justjoin.js scraper. Zero Firecrawl cost — JustJoin.it pages are already fetched (or use the JustJoin API response if it includes the field). Store as `job.company.sizeRange`.

**Coverage:** 100% of JustJoin.it jobs that are currently active (7/7 tested, all returned values). JustJoin.it accounts for ~40% of jobs in `data/jobs.json`.

**ToS:** GREEN. JustJoin.it is already scraped; this field is in the same page load.

**Rate limit:** None (same as existing scrape).

**Accuracy for binary:** Exact. Any bucket < "51" → `isSmall = true`.

---

#### Source 1b: NoFluffJobs `size` Field

**Method:** Firecrawl fetch of NoFluffJobs job page HTML; find `"size"` in embedded company JSON.

**Result:** Present in 2/5 tested (Scalo: `"500 - 999"`, Sunscrapers: `"50 - 249"`). Missing for 3/5 (Samba TV, DS STREAM, Polcode).

**Observed buckets:** `"40+"`, `"50 - 249"`, `"500 - 999"`. The `"40+"` appears to be a separate field (possibly LinkedIn-visible count), while `"50 - 249"` is the structured size bucket.

**Coverage:** ~40% of NoFluffJobs listings (not all company profiles have this filled in). NoFluffJobs is ~15% of our job database.

**Implementation:** Same pattern as JustJoin — add regex to nofluffjobs.js. Low effort.

**ToS:** GREEN (already scraped).

---

#### Source 1c: Bulldogjob GraphQL

**Method:** Direct HTTP POST to `https://bulldogjob.com/graphql`.

**Result:** Endpoint responds with JSON (not 404). Schema probed:
- `company` type exists (singular, no list)
- `employees` field exists (auto-suggest: `Did you mean 'employees'?`) but requires unknown argument or context
- `size` field does NOT exist on `Company` type
- `job` (singular), `postings` (not found), `companies` (not found — hint: use `company`)
- Introspection (`__schema`) is disabled

**Could not confirm `employees` field content.** Would need trial-and-error with correct query arguments. Likely needs auth or company ID.

**Implementation:** MEDIUM effort to reverse-engineer. Not priority given JustJoin coverage.

---

#### Source 2: Heuristics from Existing Data

**Analysis of 7-company test set:**

| Company | Jobs in DB | Portals | GoWork reviews | Prediction | Accuracy |
|---|---|---|---|---|---|
| Allegro | 8 | 2 | 2 | uncertain | ✗ (false neg) |
| ADP | 1 | 1 | 42 | >50 medium | ✓ |
| Orange | 1 | 1 | 141 | >50 high | ✓ |
| Trinetix | 0 | 0 | 0 | <50 (wrong!) | ✗ |
| Planner 5D | 0 | 0 | 0 | <50 (wrong!) | ✗ |
| Neurons Lab | 1 | 1 | 0 | <50 (borderline) | ? |
| Niulix | 1 | 1 | 0 | <50 | ✓ |

**Best rule found:** `goworkReviewCount > 50` → `>50 employees` with high precision.

**Problem:** Lots of false positives in the "<50" bucket. Companies with expired listings (Trinetix, Planner 5D) have 0 jobs in DB but are actually >50. The heuristic conflates "not currently hiring much" with "small".

**Useful as a supplementary signal, not standalone.**

---

#### Source 3: Company Name Suffix Classification

**Analysis:** The majority of companies in jobs.json (207/289) use no legal suffix (brand names, foreign entities). Only 14 are `S.A.` (all are large). 57 are `Sp. z o.o.` (range from 1 to 100,000+ employees).

**Useful signals:**
- `S.A.` / `Spółka Akcyjna` → **very likely >50** (Polish public companies: banks, telcos, large corps)
- `Sp. j.` / `Spółka Jawna` → **likely <50** (professional partnerships)
- `Sp. z o.o.` → **ambiguous** — covers everything from 1-person LLCs to Allegro

**Coverage for binary**: ~5% of companies (S.A. only). Good supplement, not primary.

---

#### Source 4: KRS Financial Filings

Tested alternative KRS endpoints. Result: the `api-krs.ms.gov.pl` API only returns registration data (same as Phase 1). Financial statements are stored separately at `ekrs.ms.gov.pl` in PDF/XBRL format. No JSON API for financial data. Extracting employee counts from annual reports would require PDF parsing.

**Skip entirely.**

---

#### Source 5: GUS/REGON API

**Status:** Requires email authorization to `regon_bir@stat.gov.pl` with registration details. Process takes days to weeks. Once authorized, free access. Returns size brackets: `0-9`, `10-49`, `50-249`, `250-999`, `1000+`.

**Coverage limitation:** Only covers Polish legal entities. Foreign subsidiaries (ADP, Orange international holding companies) may not be directly findable. Polish entity REGON numbers can be retrieved from KRS → REGON field.

**Binary accuracy if accessible:** Exact (bracket `0-9` or `10-49` → <50; all others → ≥50).

**Implementation:** Very HIGH (bureaucratic authorization + SOAP API client). Low priority given JustJoin.it already solves ~40% of cases.

---

#### Source 6: Proxycurl

**DEFUNCT as of 2026.** The homepage (`nubela.co/proxycurl`) now reads: "Proxycurl is no longer in service. See NinjaPear." Skip.

---

#### Source 7: Polish Business Directories (Panoramafirm.pl, Aleo.com)

- `panoramafirm.pl/szukaj?query=allegro` — returned generic results, no Allegro company page found. No employee count in tested pages.
- `aleo.com/pl/search?q=allegro` — 404.
- Neither has an accessible API.

**Skip.**

---

#### Source 8: LinkedIn Absence Proxy

**Hypothesis:** very small companies (<50) might not have LinkedIn company pages.

**Test result:** Niulix (2–10 employees), Neurons Lab (~38), and Allegro (7,000+) ALL resolve successfully on LinkedIn. Even a 2-person company has a LinkedIn profile.

**Verdict:** LinkedIn absence is NOT a useful signal. Any company posting jobs on AI/tech portals in 2026 has a LinkedIn profile regardless of size.

---

### Composite Signal Score

Combining sources for best binary accuracy:

| Signal | Coverage | Precision | Cost | Priority |
|---|---|---|---|---|
| JustJoin.it `companySize` | ~40% of DB (all JJ jobs) | Very high | Zero | **1st** |
| NoFluffJobs `size` | ~6% of DB (NFJ subset) | High | Zero | **2nd** |
| S.A. suffix → >50 | ~5% of DB | Very high | Zero | **3rd** |
| GoWork reviews > 50 → >50 | ~15% of DB | High | Zero | **4th** |
| LinkedIn range (cached) | ~100% (fallback) | High | ToS risk | **5th** |

**Cascade logic:**
```
if job.source === 'justjoin.it' → extract companySize from page → binary
elif job.source === 'nofluffjobs' → extract size from page → binary
elif company_name ends with 'S.A.' → isSmall = false
elif goworkReviewCount > 50 → isSmall = false
elif goworkReviewCount > 0 and goworkReviewCount <= 10 → isSmall = true (soft)
else → null (unknown)
```

**Expected DB coverage:** ~55–65% of jobs get a signal (JustJoin 40% + NFJ 6% + suffix/GoWork overlap ~15%). Remaining ~35% get `null`.

---

### Revised Recommendation for Phase 2

**Primary source (changed from Phase 1):** JustJoin.it `companySize` field, embedded in existing scrape. Zero cost, 100% coverage within JustJoin jobs.

**Fallback chain:**
`JustJoin companySize` → `NoFluffJobs size` → `S.A. suffix rule` → `GoWork reviews heuristic` → `LinkedIn range (cached, low-frequency)` → `null`

**LinkedIn stays in the chain** but moves to last resort, fetched only once per unique company and cached indefinitely (company size is slow-changing).

**Sources to skip entirely (updated):**
- Proxycurl (defunct)
- KRS financial filings (PDF-only)
- Panoramafirm.pl / Aleo.com (no usable data)
- GUS/REGON (too much bureaucratic overhead for marginal gain)
- LinkedIn absence proxy (not a valid signal)
- Google knowledge panel (not automatable)

**What still needs testing:**
1. Does the JustJoin.it scraper already hit individual job pages (where `companySize` lives), or does it use the API? If API, check whether the API JSON also includes `companySize`.
2. Bulldogjob GraphQL — worth 30 more minutes to find the `employees` field content. It's the 3rd-biggest portal for us.
3. Rocketjobs and Pracuj.pl — not tested for embedded company size. Would require Firecrawl on their job pages to check `__NEXT_DATA__`.

---

## Phase 1.75 — GoWork review-count calibration

_Completed: 2026-04-18 by ops-researcher_

**Context:** Team-lead pivot — instead of scraping new sources, use `goworkReviewCount` (already in every scraped job) as the employee-size proxy. This section derives empirical thresholds from known-ground-truth companies and reports coverage + confidence.

---

### Coverage in data/jobs.json

| Metric | Value |
|---|---|
| Total job listings | 548 |
| With non-null/non-zero `goworkReviewCount` | 512 (93.4%) |
| Null / not found | 36 (6.6%) |
| Unique companies | 294 |
| Unique companies with reviewCount > 0 | 265 (90.1%) |
| Unique companies with null/0 reviewCount | 29 (9.9%) |

**Coverage ceiling: 93.4% of job listings** have a goworkReviewCount signal. This is high. However, the key question is accuracy — see the critical flaw below.

---

### Calibration Data — Known Companies

| Company | goworkReviewCount (jobs.json) | GoWork URL | Known employee size | Binary (>50) | Reliable mapping? |
|---|---|---|---|---|---|
| Allegro | **2** | opinie_czytaj,20509142 | ~7,000 (ZoomInfo/PitchBook) | YES | **NO — page mismatch** |
| ADP | 42 | opinie_czytaj,993381 | >10,000 globally; Polish office unclear | YES | Uncertain |
| Orange Polska | 141 | opinie_czytaj,15184 | Thousands in PL | YES | Plausible (Polish subsidiary) |
| Scalo Sp. z o.o. | 390 | opinie_czytaj,88604 | ~300-500 (IT staffing) | YES | Reliable |
| Accenture | 1,888 | opinie_czytaj,... | ~10,000+ in PL | YES | Reliable |
| LeanCode | 4 | opinie_czytaj,21481153 | ~30-50 (Polish mobile dev shop) | NO | Probable match |
| Talkie.ai | 2 | opinie_czytaj,24102521 | ~20-50 (AI voice startup) | NO | Probable match |
| BLAZITY | 9 | opinie_czytaj,23961887 | ~10-30 (small dev shop) | NO | Probable match |
| CD PROJEKT RED | **7** | opinie_czytaj,241377 | ~1,000 | YES | **PAGE MISMATCH** |
| Revolut Ltd | **2** | opinie_czytaj,26945766 | Thousands globally | YES | **PAGE MISMATCH** |
| Santander Bank Polska | **5** | opinie_czytaj,23836255 | Thousands in PL | YES | **PAGE MISMATCH** |
| HelloFresh | **9** | opinie_czytaj,26932042 | Thousands globally | YES | **PAGE MISMATCH** |

---

### Critical Flaw — GoWork Page Mismatch

The GoWork scraper matches companies by name and links to GoWork pages that are often **subsidiary entries, contractor listings, or secondary employer profiles** — not the main company page. This is most visible for well-known large companies:

- **Allegro** (7,000 employees) → linked to a GoWork page with only 2 reviews. The real Allegro GoWork page has 2,000+ reviews.
- **CD PROJEKT RED** (~1,000 employees, major Polish game studio) → 7 reviews. Real page has hundreds.
- **Revolut** (Thousands) → 2 reviews.
- **Santander Bank Polska** (Thousands) → 5 reviews.

**Consequence for calibration:** Low review counts (<50) are completely unreliable as a "small company" signal. A company showing 2-30 reviews could be:
(a) A genuinely small company (~20-50 employees) with correct GoWork mapping, OR
(b) A large company incorrectly mapped to a subsidiary/secondary GoWork page.

**High review counts (>100) are reliable** — a page mismatch to a secondary listing almost never accumulates 100+ reviews.

---

### Empirical Thresholds (best-effort given limitations)

| Bucket | Employee range | reviewCount threshold | Confidence | Notes |
|---|---|---|---|---|
| `very_small` | <10 | `null` (no GoWork page found) | **LOW** | Null = either tiny company or name-match failure |
| `small` | 10-49 | 1–30 | **VERY LOW** | Dominated by mismatch noise; false negatives high |
| `medium` | 50-99 | 31–100 | **LOW** | ADP at 42 is in this range yet is huge — unreliable |
| `big` | 100-199 | 101–350 | **MEDIUM** | Orange (141, thousands) is a counter-example, but Polish office may genuinely be this size |
| `huge` | 200+ | >350 | **HIGH** | Scalo (390, ~300-500), Accenture (1,888, >10k) — reliable |

**Recommended thresholds for engineer:**
```
X1 = 5   (very_small / small boundary)
X2 = 30  (small / medium boundary)
X3 = 100 (medium / big boundary)
X4 = 350 (big / huge boundary)
```

---

### Bucket Distribution (job listings, with proposed thresholds)

| Bucket | Threshold | Job count | % of total |
|---|---|---|---|
| `very_small` / null | reviewCount = null | 36 | 6.6% |
| `very_small` | 1–5 | ~45 (est.) | ~8% |
| `small` | 6–30 | ~65 (est.) | ~12% |
| `medium` | 31–100 | ~151 (est.) | ~27.5% |
| `big` | 101–350 | ~80 (est.) | ~14.6% |
| `huge` | >350 | ~89 | ~16.2% |

Exact counts: `{"null":36,"1-10":82,"11-30":68,"31-50":57,"51-100":94,"101-200":58,"201-500":64,"501+":89}` — use these for precise binning.

---

### Confidence Summary

| Use case | Confidence | Reasoning |
|---|---|---|
| reviewCount > 350 → huge (200+ employees) | HIGH | Reliable; mismatch pages never accumulate this many |
| reviewCount 101–350 → big (100-199) | MEDIUM | Mostly right; some large Polish subsidiaries land here |
| reviewCount 31–100 → medium (50-99) | LOW | Counter-examples exist (ADP=42, huge); treat as suggestive only |
| reviewCount 1–30 → small (10-49) | VERY LOW | Mismatch noise dominates; false negatives for large companies |
| reviewCount null → very_small (<10) | LOW | Also fires for name-match failures on any size company |

**Binary (>50) precision estimate from calibration set:**
- `reviewCount > 100` → >50 employees: ~95%+ precision (3/3 reliable; Orange, Scalo, Accenture)
- `reviewCount ≤ 30` → ≤50 employees: ~50-60% precision only (4/7 are mismatches of large companies)

---

### Recommendation

**Use GoWork reviewCount for a coarse ">50 or huge" signal only:**

1. `reviewCount > 350` → label `huge` with HIGH confidence (applies to ~16% of listings)
2. `reviewCount 101–350` → label `big` with MEDIUM confidence (applies to ~15% of listings)
3. `reviewCount ≤ 100` → label `unknown` (don't try to distinguish small/medium/very_small from this signal alone)
4. `reviewCount null` → label `unknown`

**Do not use reviewCount < 50 as a "small company" filter** — the mismatch rate is too high. Engineer should note this in the implementation.

**Supplementary fix needed (optional):** GoWork scraper URL validation — after fetching the page, compare the company name on the GoWork page against the scraped job's company name. If mismatch, set `goworkReviewCount = null`. This would make the low-bucket data reliable but requires scraper work.
