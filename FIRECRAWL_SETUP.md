# Firecrawl Self-Hosted Setup Guide

Local Firecrawl instance to replace Puppeteer/Cheerio scraping in ai-job-hunter.

## Prerequisites

- **Docker Desktop** installed and running — [get it here](https://docs.docker.com/get-docker/)
- Git

## Step 1 — Clone Firecrawl

Pick a location outside the ai-job-hunter project (to keep repos separate):

```bash
cd C:\Claude\ +\ OpenAI
git clone https://github.com/mendableai/firecrawl.git
cd firecrawl
```

## Step 2 — Create the `.env` file

Copy the example and edit it:

```bash
cp apps/api/.env.example .env
```

Open `.env` and set these values:

```env
# === REQUIRED ===
PORT=3002
HOST=0.0.0.0
USE_DB_AUTHENTICATION=false
BULL_AUTH_KEY=some-secret-key-change-me

# === OPTIONAL — AI extraction features ===
# Uncomment ONE of these if you want Firecrawl to do structured extraction
# (not needed for basic scraping — we can parse ourselves)
#
# OPENAI_API_KEY=sk-...
# ANTHROPIC_API_KEY=sk-ant-...

# === OPTIONAL — Proxy (helps avoid IP blocks) ===
# PROXY_SERVER=http://your-proxy:port
# PROXY_USERNAME=user
# PROXY_PASSWORD=pass

# === OPTIONAL — Resource limits ===
# MAX_CPU=0.8
# MAX_RAM=0.8
```

**What each variable does:**

| Variable | Purpose |
|----------|---------|
| `PORT` | API port (default 3002) |
| `HOST` | Bind address |
| `USE_DB_AUTHENTICATION=false` | Skips Supabase auth — any API key string works |
| `BULL_AUTH_KEY` | Password for the Bull queue dashboard |
| `OPENAI_API_KEY` | Only needed if using `/extract` with LLM-powered extraction |

## Step 3 — Build and start

```bash
docker compose build
docker compose up -d
```

This spins up several containers (API server, Redis, workers, Playwright service). First build takes a few minutes.

**Check it's running:**

```bash
docker compose ps
```

You should see all services in "Up" state.

## Step 4 — Test it

Open a terminal and run:

```bash
curl -X POST http://localhost:3002/v1/scrape ^
  -H "Content-Type: application/json" ^
  -H "Authorization: Bearer fc-test" ^
  -d "{\"url\": \"https://justjoin.it\"}"
```

> On Git Bash, use `\` instead of `^` for line continuation.

You should get back a JSON response with the page content in markdown format.

**Test from Node.js:**

```js
const res = await fetch('http://localhost:3002/v1/scrape', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Authorization': 'Bearer fc-test'   // any string works when auth is off
  },
  body: JSON.stringify({ url: 'https://pracuj.pl' })
});
const data = await res.json();
console.log(data.data.markdown.substring(0, 500));
```

## Step 5 — Access the queue dashboard (optional)

Visit: `http://localhost:3002/admin/some-secret-key-change-me/queues`

(Replace `some-secret-key-change-me` with your actual `BULL_AUTH_KEY`)

This shows active/completed/failed scrape jobs — useful for debugging.

## Step 6 — Install the SDK in ai-job-hunter

Back in the ai-job-hunter directory:

```bash
cd "C:\Claude + OpenAI\Prompt Engineering\ai-job-hunter"
npm install @mendable/firecrawl-js
```

Basic usage in our scrapers:

```js
import FirecrawlApp from '@mendable/firecrawl-js';

const firecrawl = new FirecrawlApp({
  apiKey: 'fc-test',                    // any string for self-hosted
  apiUrl: 'http://localhost:3002'
});

// Scrape a single page
const result = await firecrawl.scrapeUrl('https://pracuj.pl/praca/ai', {
  formats: ['html', 'markdown']
});

// result.html  — raw HTML (for our existing parsers)
// result.markdown — clean text (for LLM classification)
```

## Useful commands

```bash
# Stop Firecrawl
docker compose down

# Restart after config changes
docker compose down && docker compose up -d

# View logs
docker compose logs -f

# View logs for a specific service
docker compose logs -f api

# Rebuild after pulling updates
git pull && docker compose build && docker compose up -d
```

## What this replaces in ai-job-hunter

| Scraper | Current method | After Firecrawl |
|---------|---------------|-----------------|
| **Pracuj.pl** | Puppeteer + Stealth (Cloudflare bypass) | Firecrawl fetch + existing parser |
| **Indeed** | Puppeteer + Stealth (Cloudflare bypass) | Firecrawl fetch + existing parser |
| **LinkedIn** | Cheerio HTML fetch | Firecrawl fetch + existing parser |
| **BulldogJob** | Direct HTML fetch | Firecrawl fetch + existing parser |
| JustJoin | API calls | **Keep as-is** (structured API) |
| NoFluffJobs | API calls | **Keep as-is** (structured API) |
| RocketJobs | API calls | **Keep as-is** (structured API) |

The API-based scrapers stay unchanged — Firecrawl adds no value over direct API calls.

## Limitations of self-hosted

- No **Fire-engine** (their advanced anti-bot system) — Firecrawl uses Playwright under the hood, which handles most JS rendering but may not bypass aggressive Cloudflare challenges as reliably as their cloud version
- `/agent` and `/browser` endpoints not available
- If a site still blocks you, consider adding a proxy via the `PROXY_SERVER` env var

## Troubleshooting

| Problem | Fix |
|---------|-----|
| Container won't start | Run `docker compose logs` and check for errors |
| Redis connection errors | Make sure no other Redis is running on the same port |
| API returns 401 | Add `Authorization: Bearer fc-test` header |
| Supabase errors in logs | Normal for self-hosted — ignore them, scraping still works |
| Slow first request | Playwright cold-starts take a few seconds, subsequent requests are faster |
| Port 3002 in use | Change `PORT` in `.env` and restart |
