# Phase 2 — Employee Count Enrichment — Design

_Author: engineer · 2026-04-18_

---

## 1. Range → Bucket Mapping Rule

**Rule: lower-bound wins.**

If a portal returns a range string like `"101-500"`, we map using the lower bound (101). The lower bound is the guaranteed minimum — it's the only number we can assert with certainty. The primary filter goal is "small vs not-small", so we must never under-count a small company. Lower-bound logic ensures that a range straddling a bucket boundary always falls into the smaller bucket.

### JustJoin.it bucket map

| Portal string | Lower bound | Our enum |
|---|---|---|
| `1-10` | 1 | `very_small` |
| `11-25` | 11 | `small` |
| `26-50` | 26 | `small` |
| `51-100` | 51 | `medium` |
| `101-500` | 101 | `big` |
| `501+` | 501 | `huge` |

> Note: `26-50` straddles `small`/`medium`. Lower-bound (26) → `small`. This is the conservative choice — if the actual count is 48, we want it flagged small.

> Note: `101-500` straddles `big`/`huge`. Lower-bound (101) → `big`. At this scale the user doesn't care — both are "large companies".

### NoFluffJobs size field map

NFJ returns free-text strings with non-standard formatting:

| Portal string | Interpretation | Lower bound | Our enum |
|---|---|---|---|
| `"40+"` | ≥40 employees | 40 | `small` |
| `"50 - 249"` | 50–249 | 50 | `medium` |
| `"500 - 999"` | 500–999 | 500 | `huge` |
| `"1000+"` | ≥1000 | 1000 | `huge` |

Parsing rule: strip commas/spaces, extract first integer with regex `/(\d+)/` → compare to bucket thresholds.

### Bucket thresholds (canonical)

```
very_small : [0, 9]
small      : [10, 49]
medium     : [50, 99]
big        : [100, 199]
huge       : [200, ∞)
```

---

## 2. Hook-in Point: Hybrid Scrape-Time + Post-Scrape

**Decision: scrapers emit a raw private field; a post-scrape block centralises mapping.**

### Why not pure scrape-time?
The mapping logic (range string → enum) would need to live in both `justjoin.js` and `nofluffjobs.js`. Centralising avoids duplication and mirrors the existing GoWork pattern (all enrichment applied in `scrape.js` after all scraper results are collected).

### Why not purely post-scrape?
We can't recover the portal's `companySize`/`size` string after the scraper discards it. So scrapers must pass it through.

### The hybrid:

**Step A — in each scraper** (zero extra HTTP requests):
- `justjoin.js`: set `_jjCompanySize: offer.companySize || null` on each job object.
  - ⚠️ Caveat: `companySize` is confirmed in JustJoin HTML pages. The API v2 may or may not include it. **Phase 3 must verify** that `offer.companySize` is present in the API JSON response. If absent, fall back to parsing from the HTML `companySize` regex (only for fresh JJ scrapes with Firecrawl, which would be an additional cost — not worth it; treat as `unknown` and rely on GoWork/suffix).
- `nofluffjobs.js`: set `_nfjSizeRaw: post.company?.size || post.size || null`.

**Step B — post-scrape block in `scrape.js`** (after GoWork ratings, before scoring):

```
// ── Company size enrichment (non-blocking) ────────────────
```

Block logic:
1. Load `data/company-size-cache.json` (or `{}` if not found).
2. For each job in `mergedJobs`:
   a. Normalise company name (reuse the existing `normalizeCompany` function).
   b. Check cache: if `cache[normName]` exists and `Date.now() - cache[normName].fetchedAt < 30d`, apply cached value and continue.
   c. Apply cascade (see §3).
   d. Write result to cache.
3. Save updated cache atomically.

---

## 3. Cascade Logic

Applied in priority order; first non-null result wins.

```
(a) job._jjCompanySize  (source = 'justjoin')
    → mapRangeToEnum(job._jjCompanySize)

(b) job._nfjSizeRaw     (source = 'nofluff')
    → mapRangeToEnum(job._nfjSizeRaw)

(c) suffix heuristic on job.company  (source = 'suffix')
    → /\bS\.?\s*A\.?\b|\bSpółka\s+Akcyjna\b/i in company name
    → companySize = 'medium'  (floor — known ≥50, most common bucket at that floor)

(d) GoWork proxy         (source = 'gowork')
    → job.goworkReviewCount > 50  → companySize = 'medium'
    (Do NOT apply if reviewCount ≤ 50; false-negative rate is too high per research findings)

(e) fallback             (source = 'unknown')
    → companySize = 'unknown'
```

After cascade, delete `job._jjCompanySize` and `job._nfjSizeRaw` (private fields not written to output).

---

## 4. Conflicting Sizes (Same Company, Multiple Sources)

**Rule: higher-priority source wins; cache stores the winner.**

When a company appears in both JustJoin (source `justjoin`, prio 1) and NoFluffJobs (source `nofluff`, prio 2), the JustJoin value is written to cache first. On subsequent scrape runs the cache hit bypasses the cascade entirely, so the JustJoin-sourced value persists.

If the cache is stale (> 30 days) it is evicted and the cascade re-runs — potentially with a different winner if listings have changed. This is acceptable; company size is stable over 30-day windows.

No explicit conflict-resolution merge needed; priority cascade + per-company cache handle it naturally.

---

## 5. Caching

**File:** `data/company-size-cache.json`

**Schema:**
```json
{
  "allegro": {
    "companySize": "huge",
    "companySizeSource": "justjoin",
    "fetchedAt": 1745000000000
  },
  "neurons lab": {
    "companySize": "small",
    "companySizeSource": "justjoin",
    "fetchedAt": 1745000000000
  }
}
```

Key = output of `normalizeCompany(job.company)` (same function already used for GoWork lookups in `scrape.js`).

**TTL:** 30 days. Stale entries are evicted at read time (not in a separate pass).

**Initialisation:** File is created empty (`{}`) on first run. Not committed to git (add to `.gitignore` — ops-researcher's job).

**GoWork pattern mirror:** `data/company-ratings.json` → `data/company-size-cache.json`. Both are loaded once per scrape run, mutated in memory, and written back atomically at the end of the enrichment block.

---

## 6. Backfill of Existing Jobs

**No separate backfill script needed.**

The post-scrape enrichment block runs on `mergedJobs` (new + all existing jobs from `data/jobs.json`). On the first scrape run after deployment, every existing job passes through the cascade:

- Jobs originally from JustJoin: `_jjCompanySize` will be `null` (field not present on historic job objects). Falls through to suffix → GoWork proxy → `unknown`. Portal data is unrecoverable for old jobs without re-scraping.
- Jobs originally from NoFluffJobs: same — `_nfjSizeRaw` absent → suffix → GoWork → `unknown`.
- The GoWork proxy (`reviewCount > 50`) WILL enrich a subset of existing jobs, since `goworkReviewCount` is already written to historic job objects.
- The suffix heuristic runs on all existing jobs with no extra cost.

Expected backfill coverage of existing 700 jobs (without re-scrape):
- GoWork proxy: ~15%
- Suffix: ~5%
- Total enriched on first run: ~20%, rest → `unknown`

Fresh jobs scraped after deployment: full cascade runs → ~55–65% enrichment per research findings.

---

## 7. Output Fields

Added to each job object:

| Field | Type | Values |
|---|---|---|
| `companySize` | string | `very_small` \| `small` \| `medium` \| `big` \| `huge` \| `unknown` |
| `companySizeSource` | string | `justjoin` \| `nofluff` \| `suffix` \| `gowork` \| `unknown` |

Both fields default to `'unknown'` (graceful degradation — never null/undefined in output).

---

## 8. File Change List

| File | Change |
|---|---|
| `scrapers/justjoin.js` | Add `_jjCompanySize: offer.companySize \|\| null` to job object (~1 line) |
| `scrapers/nofluffjobs.js` | Add `_nfjSizeRaw: post.company?.size \|\| post.size \|\| null` to job object (~1 line) |
| `lib/company-size.js` | **New file.** Exports `mapRangeToEnum(str)` and bucket thresholds constant. Shared by both scrapers and post-scrape block. |
| `scrape.js` | Add `// ── Company size enrichment (non-blocking) ──` block (~40 lines) after GoWork block. Import `mapRangeToEnum` from `lib/company-size.js`. Load/save `data/company-size-cache.json`. |
| `data/company-size-cache.json` | **New file** (auto-created at runtime, not committed). |

No changes to `server.js`, `index.html`, `styles.css`, frontend JS, CV pipeline, or any ops-researcher–owned files.

---

## 9. Open Questions / Phase 3 Verification Required

1. **JustJoin API v2 `companySize` field**: Before adding `offer.companySize` to the scraper, do a quick log of one raw API response to confirm the field name and format. If absent from the API, the JustJoin source drops to `unknown` for fresh scrapes (acceptable — suffix + GoWork still run).

2. **NoFluffJobs list-endpoint `size` location**: Research confirmed the field in HTML pages; need to verify it's in the `post` object returned by `https://nofluffjobs.com/api/posting?...` (list endpoint) vs. only in the detail endpoint (`/api/posting/<slug>`). If list-only → already free. If detail-only → skip (detail fetches only happen when `descText` is missing, per existing code).

---

## 10. Phase 3 Implementation — Confirmed Deviations from Design

_Updated: 2026-04-18 after live API verification_

### JustJoin — Firecrawl path (deviation from §8 pass-through assumption)

Design §8 assumed `_jjCompanySize: offer.companySize || null` could be read from the API and passed through. **Verified false**: the JustJoin v2 API list endpoint, v2 detail endpoint, and v1 fallback API (`/api/offers`) all omit `companySize`. The field is only present in the rendered HTML page.

**JustJoin scraper is entirely API-based** — it calls `api.justjoin.it/v2/user-panel/offers` and never fetches individual job pages. There is no existing HTML fetch to piggyback on. Design option (b) ("read from page the scraper already fetches") does not apply.

**Implemented**: `enrichCompanySize` performs one Firecrawl call per unique JustJoin company not in cache (`waitFor: 500, timeout: 15000`). With 30-day TTL, cold-cache cost is ~40 companies × ~2s/call ≈ 80s on first run; subsequent runs are near-zero cost. This is the only way to access the field.

### NoFluffJobs — detail-only coverage

Design assumed `post.company?.size` might be in the listing API response. **Verified false**: the NFJ list endpoint (`/api/posting?...`) returns no `company` object and no `size` field. The field is confirmed in the detail endpoint (`/api/posting/<slug>`), which the scraper only calls for thin listings (no description text).

**Result**: `_nfjSizeRaw` is populated only for the thin-listing subset of NFJ jobs. Coverage ~5-10% of NFJ jobs. Accepted limitation; adding detail calls for all NFJ jobs would add ~100 extra HTTP requests per scrape run.
