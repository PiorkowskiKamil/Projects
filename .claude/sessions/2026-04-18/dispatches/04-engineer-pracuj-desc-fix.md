# Dispatch 04 — engineer → fix pracuj detail fetch via Firecrawl

## Prompt sent

See engineer Agent call below (tracked in conversation).

## Response

### Exact diff — server.js

**Import added (after line 44):**
```js
// Before: nothing
// After:
import { fetchPage } from './scrapers/firecrawl-client.js';
```

**Pracuj branch (lines ~665–740), before:**
```js
// Pracuj.pl: extract structured sections from __NEXT_DATA__
// Uses curl because Cloudflare blocks Node.js fetch via TLS fingerprinting
if (url.includes('pracuj.pl/praca/')) {
  try {
    const { stdout: html } = await execFileAsync('curl', [
      '-s', '-L', '-H', `User-Agent: ${UA}`, url
    ], { timeout: 15000, maxBuffer: 2 * 1024 * 1024 });
    ...
  } catch (err) {
    console.error('[api] Pracuj.pl curl fetch failed:', err.message);
  }
}
```

**After:**
```js
// Pracuj.pl: extract structured sections from __NEXT_DATA__
// Uses Firecrawl (Playwright-based) because Cloudflare blocks curl/Node.js fetch via TLS fingerprinting
if (url.includes('pracuj.pl/praca/')) {
  let html = null;
  try {
    html = await fetchPage(url, { waitFor: 3000, timeout: 30000 });
  } catch (err) {
    console.error('[api] Pracuj.pl Firecrawl fetch failed:', err.message);
  }
  if (!html) {
    console.warn(`[api] Pracuj.pl: empty response from Firecrawl for ${url}`);
  } else {
    // cheerio parse → __NEXT_DATA__ → offer.sections → HTML build (unchanged logic)
    // + console.warn at: no __NEXT_DATA__, no sections, desc.length <= 100
  }
}
```

### Description cache

The cache write guard at line 784 already existed before this change:
```js
if (data.description || data.salary) {
  // write to cache
}
```
Empty description results are not cached. No modification needed, no empty pracuj entries were present in `data/description-cache.json` (0 pracuj entries confirmed before the fix).

### Endpoint test results (3 pracuj jobs)

| Job | source | desc length |
|---|---|---|
| architektka-architekt-rozwiazan-ai-genai-gdansk (task spec URL) | next-data | 4396 chars |
| data-engineer-python-+pyspark-warszawa | next-data | 4086 chars |
| ai-data-engineer-warszawa | next-data | 2033 chars |

All 3: source = `next-data`, length > 500 chars, structured HTML with `<h3>`, `<h4>`, `<ul>`, `<li>` tags confirmed in preview.

### Regression test (non-pracuj)

| Portal | source | desc length |
|---|---|---|
| justjoin.it (allegro-data-scientist) | ssr | 7881 chars |
| nofluffjobs.com (data-engineer-middle-scalo) | ld+json | 1504 chars + salary {min:22680, max:22680} |

Both non-pracuj branches unaffected.

### Browser verification

Server running on localhost:3000. The pracuj jobs now return full structured HTML descriptions (headings, bullet lists, section titles like "Technologie, których używamy", requirements subsections) instead of the ~250-char comma-joined preview. justjoin and nofluffjobs modals load as before.

### Result: PASS
