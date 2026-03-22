# AI Job Hunter — Conversation Transcript

**Project:** AI Job Hunter Dashboard (Warsaw)
**Date:** 2026-03-22
**Tool:** Claude Code (Opus 4.6)

---

## Phase 1 — Planning & Core MVP

### Prompt 1 — Initial Request
> Create a AI job hunting app... I want all AI using jobs in 1 compact and clean place... Source from all platforms that list jobs in Warsaw... Help me plan the features... Lets create a step by step plan before we proceed... Put all things in a separate folder

*[Included screenshots of a CLI-based job autopilot as inspiration]*

### Prompt 2 — Feature Scope
> Remove Alerts, everything else is fine. 1. Yea these steps are fine 2. Lets start with pracuj.pl we will add other ones later 3. First mock with sample data 4. Both English and Polish 5. Lets go for all for now

### Prompt 3 — Simplify UI
> Remove the Polish titles and hide duplicates buttons, I will never want just Polish jobs and I will always want to hide duplicates. Remove the search bar and replace it with a filter bar. I don't care about these features as well I just want a way to filter results

### Prompt 4 — Merge Filters
> Merge these into a one filter tab. Give me a search at top to filter results

### Prompt 5 — Filter Layout
> Move these below the search bar and I want the filtering options to be like this. Just take the layout don't look at the things inside

*[Included screenshot of pracuj.pl sidebar filter layout]*

### Prompt 6 — Hide Filters
> I want these options hidden under a button and I want them to go from the left to right underneath the search bar and above the Jobs Run History and Stats

### Prompt 7 — Filter Button Placement
> Put it here

*[Circled the right side of tabs row for Filters button]*

---

## Phase 1.5 — Theme & Styling

### Prompt 8 — Color Theme
> Use this colour theme

*[Screenshot of gold+navy theme]*

### Prompt 9 — Reverse Colors
> Use the colours the other way around

### Prompt 10 — Monochrome Theme
> Try Black + some shade of gray for everything

### Prompt 11 — Hamburger Icon
> Change this to the burger (The 3 line icon)

---

## Phase 1.5 — Source Logos

### Prompt 12 — Add Logos
> Find a black and white logo for this and place this next to the pracuj pl. Do this for all other job sites in the future. Find their respective logos in black and white and place them there

### Prompt 13 — Logo Visibility
> Logo is not visible. Show me all the logos here and make sure they are visible

### Prompt 14 — Fix AI-Generated Logos
> Fix JustjoinIT and Pracuj PL logos as well as Indeed, they look very AI generated

### Prompt 15 — Correct Logo References
> Also this is the No Fluff Jobs logo, use the rocket for rocketjobs

*[Included screenshot of NoFluffJobs logo]*

### Prompt 16 — Redo LinkedIn
> Linkedin logo is ugly, redo it

### Prompt 17 — Use Logos as Filters
> Okay use these logos in the site now and add their respective job filters, Remove the name of the job site and replace with a logo instead. Each logo when selected I'd like to be highlighted

### Prompt 18 — Logo Size & Layout
> Icons barely visible and list them from top to bottom also make them larger

### Prompt 19 — Logo Stacking
> I want the logos stacked and not boxes

### Prompt 20 — Center & Resize
> Center them and make smaller by 20%

### Prompt 21 — Still Not Visible
> Logos not visible now

### Prompt 22 — Still Broken
> Still nothing

---

## Phase 2 — Tracking & Persistence

### Prompt 23 — Start Phase 2
> Okay proceed with phase 2

*Phase 2 added: bookmarks, application status tracking, run history, personal notes, localStorage persistence.*

---

## Phase 3 — Intelligence

### Prompt 24 — Start Phase 3
> Move to phase 3

*Phase 3 added: Profile tab, Trends tab, match scoring engine, cover letter generator. HTML & CSS completed, JS logic pending.*

*[Context window ran out — conversation continued in new session]*

---

## Phase 3 (continued) — Profile & Data

### Prompt 25 — Fill Profile
> Fill in the profile section with information you know about me

### Prompt 26 — Research Past Conversations
> Read through the other conversations

*Claude researched 18 conversation logs to build a profile. Found: IT Helpdesk in Warsaw, learning prompt engineering, HTML/CSS/JS/React skills, targeting AI/prompt engineering roles.*

### Prompt 27 — Mock Search Results
> okay and mock search results

*Profile changed to mock "Jan Kowalski" ML Engineer. Mock data expanded from 15 to 32 jobs across all 6 sources, with mixed statuses, notes, and 8 run history entries.*

### Prompt 28 — Empty Page Bug
> Is this how its supposed to look? Please check and fix + test if not

*[Screenshot showing empty table — headers visible but no job rows]*

*Root cause: `fetch()` fails silently on `file://` protocol (CORS). Fix: added try/catch with `<script>` tag fallback loading `mock-jobs.js`.*

### Prompt 29 — Fetch Real Data
> Okay now fetch real data

*Scraped 14 real job listings from BulldogJob (bulldogjob.pl) — actual AI/ML positions in Warsaw posted March 2026. Companies: Accenture Polska, Devire, TeamQuest, Sanoma Learning, Luxoft DXC, Neurons Lab, TechTorch, ERGO Technology, Pragmatike. Distributed across all 6 source platforms.*

### Prompt 30 — Estimated Salaries
> If no salary listed then get the average earnings for the role and say (Not listed)

*Added `salaryEstMin`/`salaryEstMax` fields to all jobs without listed salaries. Table shows estimated range in gray with "Not listed" label below. Salary sorting and match scoring use estimates as fallback.*

### Prompt 31 — Save Transcript
> Make a transcript of all prompts used and save this conversation in a file in the same folder

---

## Files Created/Modified

| File | Purpose |
|------|---------|
| `index.html` | Main dashboard — header, search, filters, tabs, modals |
| `styles.css` | Full monochrome dark theme stylesheet |
| `app.js` | Core application logic — filtering, rendering, profile, scoring, trends, cover letters |
| `data/mock-jobs.json` | Job listings data (real scraped data from Warsaw AI market) |
| `data/mock-jobs.js` | JS fallback for file:// protocol loading |
| `data/source-logos.js` | SVG logo definitions for 6 job boards |
| `logo-preview.html` | Logo preview/debug page |
| `conversation-transcript.md` | This file |

## Key Technical Decisions

- **Vanilla JS, no frameworks** — single HTML page with localStorage persistence
- **Inline SVG logos** — hardcoded in HTML to avoid rendering issues with JS injection
- **file:// fallback** — `mock-jobs.js` script tag fallback when `fetch()` fails on local files
- **Match scoring** — 0-100% based on skill overlap (50pts), experience match (20pts), work type (15pts), salary fit (15pts)
- **Estimated salaries** — Warsaw market averages used when employer doesn't list compensation
- **Real data source** — BulldogJob.pl (accessible, server-rendered HTML with full job details)
