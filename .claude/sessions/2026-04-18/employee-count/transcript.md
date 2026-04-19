# Employee_Count — transcript

Format:

```
## <YYYY-MM-DD HH:MM> — <agent-name> — <phase or topic>

<plain text argument>
```

---

## 2026-04-18 15:45 — ops-researcher — Phase 1.75 GoWork calibration complete

GoWork reviewCount covers 93.4% of job listings. CRITICAL FLAW: page mismatch causes large companies (Allegro=2, CD Projekt Red=7, Revolut=2, Santander=5) to appear with tiny review counts. Low-bucket (<50 reviews) calibration is unreliable — ~50% false negative rate for binary >50 question. High-bucket (>350 reviews) is reliable (HIGH confidence). Recommended use: reviewCount>350=huge (HIGH), 101-350=big (MEDIUM), ≤100=unknown. Thresholds: X1=5, X2=30, X3=100, X4=350. Full calibration matrix and bucket distribution in research-findings.md.

## 2026-04-18 14:30 — ops-researcher — Phase 1.5 complete

JustJoin.it job pages embed `companySize` field with clean buckets (11-25, 51-100, 101-500, 501+) — 7/7 coverage, zero cost. NoFluffJobs embeds `size` field (~40% coverage). Proxycurl is defunct. LinkedIn absence is useless (all companies have profiles). KRS/REGON/directories yield nothing. Composite cascade covers ~55-65% of DB without LinkedIn. Full findings appended to research-findings.md.

## 2026-04-18 13:30 — ops-researcher — Phase 1 complete

Tested 6 sources against 5 companies (Allegro, ADP, Orange, Trinetix, Planner 5D). LinkedIn: 5/5 coverage with bracketed ranges — clear primary candidate. GoWork has `employeesCount` field but 0/empty for all tested companies. Portal pages (JustJoin, NoFluffJobs, Bulldogjob, Pracuj.pl): 0/5 coverage in scraped form. Clearbit dead. Hunter.io has no employee count. Apollo.io has it but requires paid API. KRS API works but contains zero employee-count data. Full findings in `research-findings.md`.

---

## 2026-04-18 — validator — Phase 4 review

**VERDICT: FAIL**

### What was tested

- Read `lib/company-size.js` (122 lines), `scrapers/nofluffjobs.js` diff, `scrape.js` diff
- Ran full unit test suite: **25/25 suites, 640/640 tests green** ✓
- Ran functional unit test of all exported functions against canonical mappings: **24/24 pass** ✓
- Grepped all new/changed files for `huge`: **absent** ✓
- Read `data/company-size-cache.json`: exists, empty `{}`, correct structure ✓
- Reviewed cascade order, error handling, normalization, rate limiting

---

### PASS items

1. **No `huge` in schema** — absent from all implementation files. Engineer's smoke-test `huge:7` was pre-revision output, not a bug.
2. **`mapRangeToEnum` correct** — all 14 canonical mappings verified (JustJoin ranges, NFJ ranges, Indeed Polish strings, edge cases).
3. **`goworkReviewCountToEnum` correct** — all 10 boundary cases match team-lead's revised schema.
4. **`normalizeCompany`** — strips legal suffixes, collapses whitespace, lowercases. Adequate for cache keying (Polish chars like Ż stripped but no practical collision risk in this dataset).
5. **Caching** — 30d TTL, correct structure, loaded/saved atomically per run ✓.
6. **`scrape.js` integration** — try/catch wrapping, non-blocking, runs after GoWork enrichment ✓.
7. **Indeed rate limit** — 500ms delay, 100/run cap ✓.
8. **Regression** — 640/640 tests green, no regressions ✓.

---

### FAIL items (engineer must fix before sign-off)

**BUG 1 — Indeed exception mis-classified as `indeed_notfound`** (`lib/company-size.js:158-163`)

```js
} catch { indeedTried = true; }   // ← BUG
```

When `fetchPage` throws (timeout, Cloudflare block — very common per CLAUDE.md), `indeedTried = true` fires, setting the job to `very_small / indeed_notfound` and `continue`-ing past suffix and GoWork. The spec says `indeed_notfound` is for "page reachable, company not found" — not for network errors. Impact: a company with S.A. suffix that hits an Indeed timeout gets `very_small / indeed_notfound` instead of `medium / suffix`.

Fix: use a separate `indeedReachable` flag. Set it to `true` only when `html` is truthy (page was fetched). Exceptions and empty responses leave it `false` → fall through to suffix/GoWork.

```js
let indeedReachable = false;
if (slug) {
  try {
    const html = await fetchPage(...);
    if (html) {
      indeedReachable = true;
      const m = html.match(...);
      if (m) { ...setResult(..., 'indeed', ...); continue; }
    }
  } catch { /* network error — not reachable */ }
}
await new Promise(r => setTimeout(r, 500));
if (indeedReachable) {
  setResult(..., 'very_small', 'indeed_notfound', cache);
  continue;
}
if (!applySyncFallbacks(entry, normName, cache)) {
  setResult(..., 'unknown', 'unknown', cache);
}
```

---

**BUG 2 — NFJ size only captured in detail fetch path** (`scrapers/nofluffjobs.js:148-155`)

```js
if (!descText && postSlug) {          // ← only runs when description is missing
  const detail = await fetchPostingDetail(postSlug);
  ...
  nfjSizeRaw = detail.companySize || null;
```

The design calls for reading `post.company?.size || post.size` from the listing response (always present, zero extra cost). If the NFJ listing API includes `company.size` — which is plausible given it includes `company.name` — the engineer missed reading it at listing level. Current code only captures NFJ size for jobs that happen to lack descriptions, which is a small minority.

Fix: after the listing data is read, add `_nfjSizeRaw: post.company?.size || post.size || nfjSizeRaw`. Engineer must first check whether `post.company?.size` exists in a real NFJ listing API response (log one `post` object to confirm). If it does, read it there. If the listing API genuinely lacks it, document why and the current approach is acceptable.

---

**BUG 3 — JustJoin source makes extra Firecrawl fetches** (`lib/company-size.js:109-127`)

The approved design explicitly said: if the JustJoin API response lacks `companySize`, treat as `unknown` (the Firecrawl-at-enrichment-time path is "not worth it"). The engineer instead built the Firecrawl path: at enrichment time, one `fetchPage` call per unique JJ company per cache miss. Given 548 jobs with ~40% JJ origin, this is ~90 extra Firecrawl requests on a cold cache run, plus latency (500ms delay per fetch after JJ).

Engineer must either:
(a) Confirm JJ API v2 response lacks `companySize` → document this deviation from the design and accept the extra Firecrawl cost, OR
(b) Remove the Firecrawl JJ path in `enrichCompanySize`, add `_jjCompanySize: offer.companySize || null` to `scrapers/justjoin.js` (design intent), and update `enrichCompanySize` to read `e.jjSizeRaw` instead of fetching live.

---

**AI SLOP 1 — silent `catch` blocks** (`lib/company-size.js:57-58`, `:122`)

```js
catch { /* non-fatal */ }   // saveCache
catch { /* fall through */ } // JJ fetch
```

Swallowed errors with no logging. When the cache fails to write, we'll never know. Minimum fix: `catch (err) { console.error('[company-size] cache save failed:', err.message); }` and `catch (err) { /* fall through to next source */ }` (or just remove the comment, the catch is self-explanatory).

---

**AI SLOP 2 — narrating comments** (`lib/company-size.js:108,128,139,170,176`)

`// Source 1: JustJoin HTML via Firecrawl`, `// Source 2: NoFluffJobs detail raw`, `// Source 3: Indeed (cap 100 per run, 500ms between calls)`, `// Over-cap companies: sync fallbacks only (Indeed deferred to next run)`, `// Sources 4+5: suffix heuristic and GoWork proxy. Returns true if resolved.` — these restate what the code does. Remove. The function structure and variable names are self-documenting.

---

### Summary

| Check | Result |
|---|---|
| `huge` absent | ✓ PASS |
| Schema mappings correct | ✓ PASS |
| npm test 640/640 | ✓ PASS |
| Cache structure | ✓ PASS |
| Rate limiting | ✓ PASS |
| Cascade logic (Indeed exception) | ✗ FAIL — BUG 1 |
| NFJ coverage (listing vs detail) | ✗ FAIL — BUG 2 |
| JJ Firecrawl deviation from design | ✗ FAIL — BUG 3 |
| Silent catch blocks | ✗ AI slop |
| Narrating comments | ✗ AI slop |

Not signing off. Engineer: fix BUGs 1–3 and slop issues, then re-signal.

---

## 2026-04-18 — validator — Phase 5 review (COMPANY SIZE filter UI)

**VERDICT: PASS**

### Diff review

`index.html` (+11 lines): new `filter-group` div with title "Company Size", `id="filterCompanySize"`, 5 checkbox rows (`very_small/small/medium/big/unknown`). Placed between Employer Rating and Sort By (lines 132–141 — confirmed by reading file). `data-count` keys use `size-<bucket>` prefix. Clean, no extra markup.

`js/filters.js` (+6 lines across 5 locations):
- **Predicate** (`line 47`): `if (companySizes.length && !companySizes.includes(job.companySize || 'unknown')) return false;` — fallback to `'unknown'` for unpopulated jobs ✓
- **Count computation** (`line 103`): `counts['size-' + (j.companySize || 'unknown')]` — same fallback ✓
- **Active label** (`line 143`): `s.replace('_', ' ')` — renders "very small" cleanly ✓
- **Persistence** (`line 192`): `companySizes: getCheckedValues('filterCompanySize')` ✓
- **Restore** (`line 208`): added to `applyFilterStateNoRender` for-of loop ✓

Pattern is identical to `filterStatus` / `filterType`. No AI slop (no comments, no abstractions, no dead code).

### Functional test

Puppeteer via `scripts/ui-test-harness.js`:

| Check | Result |
|---|---|
| Company Size group visible between Employer Rating and Sort By | ✓ |
| All 5 checkboxes present (very_small/small/medium/big/unknown) | ✓ |
| Counts populated — big:161, small:139, medium:82, very_small:141, unknown:36 | ✓ |
| Filter "unknown" (36 < 50): rendered rows = 36 exactly | ✓ |
| Filter "medium" (82 > 50): rendered rows = 50 (pagination) | ✓ |
| OR: unknown+medium (118 > 50): rendered rows = 50 | ✓ |
| Uncheck all: back to original count | ✓ |
| Source filter cross-update: size-big count decrements, no NaN | ✓ |

### Regression

640/640 green ✓

### AI slop

None. 6 lines across 5 insertion points — each is a one-liner following existing pattern exactly. No comments added, no abstractions introduced.
