# Dispatch 03 — engineer → diagnose short pracuj description

## Prompt sent

See engineer Agent call below (tracked in conversation).

## Response

### Job identification

- **ID:** `pracuj.pl-architektka-architekt-rozwi-za-ai-genai-it-squad-s-593`
- **URL:** `https://www.pracuj.pl/praca/architektka-architekt-rozwiazan-ai-genai-gdansk,oferta,1004769754`
- **Stored description length:** 244 chars
- **Stored description (first 300 chars):** `Twój zakres obowiązków, Projektowanie nowoczesnych architektur rozwiązań AI i GenAI, które realnie wspierają procesy biznesowe i rozwój produktów cyfrowych., Tworzenie oraz utrzymywanie dokumentacji architektonicznej (HLD, LLD) zapewniającej...`

### Endpoint response — IT SQUAD job

```
GET /api/job-description?url=<encoded IT SQUAD url>
→ {"description":"","source":"none"}
```

Description length: 0. Source: `none` (the pracuj branch never returned — fell through entirely).

### Manual curl to offer URL (same args as server.js lines 668–670)

```
curl -s -L -H "User-Agent: Mozilla/5.0 ..." <IT SQUAD url>
→ HTTP 403, 5224 bytes
Body: Cloudflare "Just a moment..." challenge page
```

### Endpoint response — 2 other pracuj jobs

| Job | ID suffix | Endpoint response |
|---|---|---|
| Data Engineer (Python + Pyspark) | `-711` | `{"description":"","source":"none"}` |
| PHP Developer AI-First Development | `-725` | `{"description":"","source":"none"}` |

Manual curl to both URLs also returned HTTP 403 + Cloudflare challenge page.

### Which hypothesis holds

**Hypothesis 1** — curl to offer URL fails (403 / Cloudflare).

Pracuj.pl now returns a Cloudflare JS challenge (HTTP 403, "Just a moment..." page) for all direct curl requests, regardless of User-Agent header. The `__NEXT_DATA__` block is never reachable. The server.js `try/catch` at line 727 never fires because curl itself succeeds (exit 0) and returns the 403 HTML — cheerio then finds no `#__NEXT_DATA__` element, `nextData.length === 0`, the branch is skipped silently, and `source: 'none'` is returned.

### Listing-specific or systemic?

**Systemic.** All 3 pracuj jobs tested (IT SQUAD + 2 others) hit the same 403 Cloudflare wall. The plain-curl approach that server.js uses is fully blocked by pracuj.pl bot detection as of the test date (2026-04-18).

### Suggested next step

Replace the plain `curl` fetch for pracuj detail pages with a Firecrawl scrape request (the same path already used by `bulldogjob.js` and `pracuj.js` at scrape time) so the JS challenge is rendered before `__NEXT_DATA__` is parsed.
