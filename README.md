# AI Job Hunter - Warsaw

An AI-powered job hunting dashboard that scrapes 7 Polish job portals, scores matches against your profile, and helps you manage your application pipeline.

## Features

### Job Discovery
- **7 job portals** scraped in parallel: JustJoin.it, NoFluffJobs, Pracuj.pl, BulldogJob, RocketJobs, LinkedIn, Indeed
- **Auto-scraping** every 30 minutes with smart deduplication (URL, title+company, fuzzy word overlap, semantic title synonyms)
- **Semantic classification** via Claude Haiku — catches AI-adjacent roles that keyword matching misses
- **Broader search queries** with user-configurable search keywords
- **GoWork employer ratings** with 3-tier lookup (known URLs, autocomplete, DuckDuckGo fallback)

### Matching & Scoring
- **Profile-based scoring**: 70% skill fit + 30% GoWork rating
- **Language requirements**: CEFR hierarchy matching with penalty system
- **Description analysis**: red flags (unpaid, mandatory 5-day onsite) penalize; skill mentions boost
- **Company boost/block**: +10 score for boosted companies, filtered out for blocked ones
- **Salary floor filter**: jobs below your minimum are flagged or hidden

### Views
- **Table view** with sortable columns, inline skills, gradient score badges
- **Card view** with responsive grid layout
- **Kanban board** with drag-and-drop (New → Interested → Applied → Interview → Rejected)

### Application Pipeline
- **Status tracking**: new, interested, applied, interview, rejected, hidden, expired
- **Application timestamps**: appliedAt, appliedVia, followUpDate auto-set
- **Auto cover letter**: generates via Claude when you mark a job as "Applied"
- **Interview prep**: tailored prep sheet with likely questions, talking points, questions to ask
- **Stale application warnings**: flags jobs with no response after 14+ days
- **Pipeline analytics**: funnel visualization, interview rate, best sources

### Analytics & Intelligence
- **Skill gap analysis**: your strengths vs market demand, learning priority ranking, rare skills
- **Market trends**: salary by level, work type split, top hiring companies, skill demand with trending indicators
- **Application analytics**: conversion rates, response times, source performance
- **CSV export** of current filtered view

### Profile
- **Quick import**: paste LinkedIn URL (Puppeteer scraping), paste CV text, or upload PDF
- **Claude AI extraction**: auto-fills name, skills, work history, education, certifications, languages
- **Search keywords**: custom terms distributed to all scrapers
- **Saved search presets**: capture and restore filter combinations

### Notifications
- **Browser desktop notifications** for new high-match jobs (80%+ score)
- **Discord webhook** integration with rich embeds
- **Alert polling** every 60 seconds

### UI
- **Dark/light theme** toggle with CSS variable architecture
- **Mobile responsive** at 768px and 480px breakpoints
- **Shimmer loading skeletons** for job descriptions
- **HSL gradient badges** for scores and ratings

## Getting Started

### Prerequisites
- Node.js 18+
- npm

### Installation

```bash
cd ai-job-hunter
npm install
```

### Configuration

Create a `.env` file:

```env
ANTHROPIC_API_KEY=your_key_here
```

The API key enables:
- Semantic job classification (~$6-23/month via Haiku)
- Auto cover letter generation
- Interview prep sheets
- Profile import from LinkedIn/CV
- CV generation

Without the key, the app still works — keyword-based filtering, all scrapers, scoring, and UI features function normally.

### Running

```bash
node server.js
```

Open http://localhost:3000

The server auto-scrapes every 30 minutes. First run triggers an immediate scrape if no data exists.

## Tech Stack

- **Server**: Node.js, Express
- **Scraping**: Puppeteer (stealth plugin), Cheerio, curl
- **AI**: Anthropic Claude SDK (Haiku for classification/CL, Sonnet for CV)
- **PDF parsing**: pdfjs-dist
- **Frontend**: Vanilla JS, CSS (no frameworks)
- **Storage**: File-based JSON (jobs, ratings, runs, cache)

## Project Structure

```
ai-job-hunter/
├── server.js              # Express server, API endpoints, AI generation
├── scrape.js              # Scrape orchestrator, dedup, expiry, salary model
├── app.js                 # Client-side dashboard (scoring, views, filters)
├── index.html             # Dashboard HTML structure
├── styles.css             # Dark/light theme, responsive layout
├── scrapers/
│   ├── justjoin.js        # JustJoin.it API scraper
│   ├── nofluffjobs.js     # NoFluffJobs API + HTML fallback
│   ├── pracuj.js          # Pracuj.pl Puppeteer scraper
│   ├── bulldogjob.js      # BulldogJob HTML scraper
│   ├── rocketjobs.js      # RocketJobs API scraper
│   ├── linkedin.js        # LinkedIn public guest API
│   ├── indeed.js          # Indeed curl scraper
│   ├── gowork.js          # GoWork employer rating fetcher
│   ├── keywords.js        # AI keyword filter (isAIJob)
│   └── classifier.js      # LLM semantic classification (Haiku)
├── data/
│   ├── jobs.json           # Scraped job database
│   ├── runs.json           # Scrape run history
│   ├── company-ratings.json # GoWork rating cache
│   ├── classification-cache.json # LLM classification cache
│   ├── search-keywords.json # User search keywords
│   └── webhook-config.json # Discord webhook config
└── .env                    # API key (not committed)
```

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/jobs` | All jobs and run history |
| GET | `/api/status` | Scrape status, job count, next run |
| POST | `/api/scrape` | Trigger manual scrape |
| GET | `/api/ratings` | GoWork company ratings |
| GET | `/api/job-description?url=` | Fetch full job description |
| GET/PUT | `/api/search-keywords` | User search keywords |
| GET/PUT | `/api/webhook-config` | Discord webhook URL |
| POST | `/api/extract-profile` | Import profile from LinkedIn/CV/PDF |
| POST | `/api/generate-cover-letter` | AI cover letter generation |
| POST | `/api/generate-cv` | AI CV generation |
| POST | `/api/generate-interview-prep` | AI interview prep sheet |
| POST | `/api/discord-alert` | Send job alerts to Discord |

## License

MIT
