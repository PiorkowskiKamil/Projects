// Scraper orchestrator — runs all scrapers, deduplicates, scores, and saves
import { writeFileSync, readFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { atomicWriteSync, atomicWriteJsonSync } from './lib/atomic-write.js';

import { scrape as scrapeJustjoin } from './scrapers/justjoin.js';
import { scrape as scrapeNofluff } from './scrapers/nofluffjobs.js';
import { scrape as scrapePracuj } from './scrapers/pracuj.js';
import { scrape as scrapeBulldog } from './scrapers/bulldogjob.js';
import { scrape as scrapeRocket } from './scrapers/rocketjobs.js';
import { scrape as scrapeLinkedin } from './scrapers/linkedin.js';
import { scrape as scrapeIndeed } from './scrapers/indeed.js';
import { fetchRatings } from './scrapers/gowork.js';
import { enrichCompanySize } from './lib/company-size.js';
import { classifyJobs } from './scrapers/classifier.js';
import { extractSkills } from './scrapers/extract-skills.js';
import { scoreAllJobs } from './lib/scoring.js';
import { archiveExpiredJobs } from './lib/archive.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_PATH = join(__dirname, 'data', 'jobs.json');
const RUNS_PATH = join(__dirname, 'data', 'runs.json');

// ── SSE for live scrape progress ──────────────────────────────
const scrapeSSEClients = new Set();
export function addScrapeSSEClient(res) {
  scrapeSSEClients.add(res);
  res.on('close', () => scrapeSSEClients.delete(res));
}
function emitScrapeProgress(event) {
  const data = JSON.stringify(event);
  for (const client of scrapeSSEClients) {
    try { client.write(`data: ${data}\n\n`); }
    catch { scrapeSSEClients.delete(client); }
  }
}

// ── Senior title detection ─────────────────────────────────────
const SENIOR_TITLE_PATTERNS = /\b(senior|lead|principal|staff|head\s+of|director|vp\b|vice\s+president)\b/i;
const JUNIOR_TITLE_PATTERNS = /\b(junior|intern|trainee|entry[\s-]level|graduate)\b/i;

function isSeniorByTitle(title) {
  if (!title) return false;
  if (JUNIOR_TITLE_PATTERNS.test(title)) return false;
  return SENIOR_TITLE_PATTERNS.test(title);
}

// Warsaw market salary estimates (PLN/month) by experience
const SALARY_ESTIMATES = {
  intern:  { min: 5000,  max: 8000 },
  junior:  { min: 8000,  max: 14000 },
  mid:     { min: 15000, max: 25000 },
  senior:  { min: 25000, max: 40000 }
};

const ALL_SCRAPERS = [
  { name: 'justjoin.it', fn: scrapeJustjoin },
  { name: 'nofluffjobs', fn: scrapeNofluff },
  { name: 'pracuj.pl',   fn: scrapePracuj },
  { name: 'bulldogjob',  fn: scrapeBulldog },
  { name: 'rocketjobs',  fn: scrapeRocket },
  { name: 'linkedin',    fn: scrapeLinkedin },
  { name: 'indeed',      fn: scrapeIndeed }
];

// ── Deduplication ──────────────────────────────────────────────
function normalizeTitle(title) {
  return title.toLowerCase()
    .replace(/[^a-z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// Strip legal suffixes common in Polish job boards
const COMPANY_SUFFIXES = /\b(sp\.?\s*z\s*o\.?\s*o\.?|s\.?\s*a\.?|ltd\.?|limited|inc\.?|gmbh|sp\.?\s*j\.?|spółka|spolka|sp\.?\s*k\.?|group|polska|poland|spolka\s*akcyjna|spólka|co\.?|corp\.?|llc\.?|plc\.?|ag\.?|se\.?)\b/gi;

function normalizeCompany(name) {
  return (name || '').toLowerCase()
    .replace(COMPANY_SUFFIXES, '')
    .replace(/[^a-z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// Synonym groups — titles that mean the same role
const TITLE_SYNONYMS = [
  ['ai', 'artificial intelligence'],
  ['ml', 'machine learning'],
  ['senior', 'sr', 'principal', 'staff'],
  ['junior', 'jr'],
  ['engineer', 'developer', 'programmer'],
  ['data scientist', 'data science'],
  ['nlp', 'natural language processing'],
  ['devops', 'site reliability', 'sre'],
];

function normalizeTitleSemantic(title) {
  let t = title.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
  for (const group of TITLE_SYNONYMS) {
    for (let i = 1; i < group.length; i++) {
      t = t.replace(new RegExp(`\\b${group[i].replace(/\s+/g, '\\s+')}\\b`, 'g'), group[0]);
    }
  }
  return t;
}

function normalizeUrl(url) {
  if (!url) return '';
  try {
    const u = new URL(url);
    return (u.hostname + u.pathname).replace(/\/+$/, '').toLowerCase();
  } catch { return ''; }
}

function jobRichness(job) {
  let score = 0;
  if (job.description && job.description.length > 50) score += job.description.length;
  if (job.skills && job.skills.length) score += job.skills.length * 20;
  if (job.salaryMin) score += 50;
  if (job.salaryMax) score += 50;
  return score;
}

function companiesMatch(a, b) {
  if (a === b) return true;
  if (!a || !b) return false;
  // First-word match: "Google" matches "Google Poland", "EY" matches "EY Global"
  const aFirst = a.split(' ')[0];
  const bFirst = b.split(' ')[0];
  if (aFirst.length >= 3 && (a.startsWith(b) || b.startsWith(a))) return true;
  if (aFirst.length >= 3 && aFirst === bFirst) return true;
  return false;
}

function findDuplicate(job, existingJobs) {
  const normTitle = normalizeTitle(job.title);
  const semTitle = normalizeTitleSemantic(job.title);
  const normCompany = normalizeCompany(job.company);
  const normUrl = normalizeUrl(job.url);

  return existingJobs.find(existing => {
    const existNormTitle = normalizeTitle(existing.title);
    const existNormCompany = normalizeCompany(existing.company);

    // URL-based dedup: same path across different domains
    if (normUrl && normalizeUrl(existing.url) === normUrl) return true;

    // Exact title + company match
    if (existNormTitle === normTitle && companiesMatch(existNormCompany, normCompany)) return true;

    // Semantic title match: "ML Engineer" = "Machine Learning Developer"
    if (companiesMatch(existNormCompany, normCompany) && normCompany.length > 0) {
      const existSemTitle = normalizeTitleSemantic(existing.title);
      if (semTitle === existSemTitle) return true;

      const shorter = Math.min(existNormTitle.length, normTitle.length);
      if (shorter > 10) {
        if (existNormTitle.includes(normTitle) || normTitle.includes(existNormTitle)) return true;
        // Word overlap with semantic titles
        const words1 = new Set(existSemTitle.split(' '));
        const words2 = new Set(semTitle.split(' '));
        const shared = [...words1].filter(w => words2.has(w)).length;
        const ratio = shared / Math.max(words1.size, words2.size);
        if (ratio > 0.7) return true;
      }
    }

    return false;
  }) || null;
}

// ── Normalize salary (detect hourly rates and convert) ────────
function normalizeSalary(job) {
  if (job.salaryMin && job.salaryMax) {
    // If both values are under 500, likely hourly rates — convert to monthly (168 hrs/mo)
    if (job.salaryMin < 500 && job.salaryMax < 500) {
      job.salaryMin = Math.round(job.salaryMin * 168);
      job.salaryMax = Math.round(job.salaryMax * 168);
    }
    // If values look like annual (> 100k), convert to monthly
    if (job.salaryMin > 100000) {
      job.salaryMin = Math.round(job.salaryMin / 12);
      job.salaryMax = Math.round(job.salaryMax / 12);
    }
  }
}

// ── Add estimated salary if missing (learns from scraped data) ─
function buildSalaryModel(allJobs) {
  const byLevel = {};
  for (const job of allJobs) {
    if (!job.salaryMin || !job.salaryMax) continue;
    const lvl = job.experience || 'mid';
    if (!byLevel[lvl]) byLevel[lvl] = [];
    byLevel[lvl].push({ min: job.salaryMin, max: job.salaryMax });
  }
  const model = {};
  for (const [lvl, salaries] of Object.entries(byLevel)) {
    if (salaries.length < 5) continue; // need enough data points
    salaries.sort((a, b) => a.min - b.min);
    const mid = Math.floor(salaries.length / 2);
    // Use median rather than mean to avoid outlier skew
    model[lvl] = {
      min: salaries[Math.floor(salaries.length * 0.25)].min,
      max: salaries[Math.floor(salaries.length * 0.75)].max
    };
  }
  return model;
}

function addEstimatedSalary(job, salaryModel) {
  if (!job.salaryMin && !job.salaryMax) {
    const est = salaryModel[job.experience] || SALARY_ESTIMATES[job.experience] || SALARY_ESTIMATES.mid;
    job.salaryEstMin = est.min;
    job.salaryEstMax = est.max;
  }
}

// ── Generate unique ID ────────────────────────────────────────
function generateId(job, index) {
  const slug = (job.title + '-' + job.company)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 50);
  return `${job.source}-${slug}-${index}`;
}

// ── Warsaw-only location guard (second layer after scraper-level filters) ──
export function isWarsawOrRemote(job) {
  const loc = (job.location || '').toLowerCase();
  const type = (job.type || '').toLowerCase();
  if (type === 'remote') return true;
  if (loc.includes('remote')) return true;
  if (loc.includes('warszaw') || loc.includes('warsaw')) return true;
  return false;
}

// ── Main scrape function ──────────────────────────────────────
export async function runScrape(sourceFilter, config = {}) {
  const scrapers = sourceFilter
    ? ALL_SCRAPERS.filter(s => sourceFilter.includes(s.name))
    : ALL_SCRAPERS;

  // Enable broader queries + LLM classification when API key is available
  const wideNet = !!process.env.ANTHROPIC_API_KEY;
  if (wideNet) config.wideNet = true;

  console.log(`\n=== AI Job Hunter — Scraping ${scrapers.length} sources${wideNet ? ' (wide net + LLM classifier)' : ''} ===\n`);

  // Load existing jobs
  let existingJobs = [];
  if (existsSync(DATA_PATH)) {
    try {
      const data = JSON.parse(readFileSync(DATA_PATH, 'utf-8'));
      existingJobs = data.jobs || [];
    } catch { /* start fresh */ }
  }

  // ── Sanitize existing dates ───────────────────────────────
  for (const job of existingJobs) {
    if (job.postedDate) {
      const d = new Date(typeof job.postedDate === 'number' ? job.postedDate : job.postedDate);
      if (isNaN(d.getTime()) || d.getFullYear() < 2024 || d.getFullYear() > 2030) {
        job.postedDate = job.scrapedAt || new Date().toISOString();
      } else if (typeof job.postedDate === 'number') {
        job.postedDate = d.toISOString();
      }
    }
  }

  // ── Purge senior jobs from database ───────────────────────
  const beforeCount = existingJobs.length;
  existingJobs = existingJobs.filter(job => {
    if (job.experience === 'senior') return false;
    if (job.experience === 'mid' && isSeniorByTitle(job.title)) return false;
    return true;
  });
  if (existingJobs.length < beforeCount) {
    console.log(`[filter] Removed ${beforeCount - existingJobs.length} senior jobs from database`);
  }

  // Load existing runs
  let runs = [];
  if (existsSync(RUNS_PATH)) {
    try {
      runs = JSON.parse(readFileSync(RUNS_PATH, 'utf-8'));
    } catch { /* start fresh */ }
  }

  // Build salary model from historical data (uses existing jobs with real salary data)
  const salaryModel = buildSalaryModel(existingJobs);
  if (Object.keys(salaryModel).length > 0) {
    console.log(`[salary] Learned estimates from ${existingJobs.filter(j => j.salaryMin && j.salaryMax).length} jobs:`,
      Object.entries(salaryModel).map(([k, v]) => `${k}: ${(v.min/1000).toFixed(0)}k-${(v.max/1000).toFixed(0)}k`).join(', '));
  }

  const allNewJobs = [];
  const runResults = [];

  // Run all scrapers in parallel (with single retry on failure)
  emitScrapeProgress({ type: 'scrape_start', scrapers: scrapers.map(s => s.name), total: scrapers.length });

  let completedCount = 0;
  const results = await Promise.allSettled(
    scrapers.map(async ({ name, fn }) => {
      const start = Date.now();
      try {
        const jobs = await fn(config);
        const elapsed = ((Date.now() - start) / 1000).toFixed(1);
        console.log(`[${name}] Completed in ${elapsed}s — ${jobs.length} raw results`);
        completedCount++;
        emitScrapeProgress({ type: 'scraper_done', name, found: jobs.length, status: 'completed', elapsed, completed: completedCount, total: scrapers.length });
        return { name, jobs, status: 'completed' };
      } catch (err) {
        console.warn(`[${name}] FAILED (attempt 1): ${err.message} — retrying in 5s...`);
        emitScrapeProgress({ type: 'scraper_retrying', name, error: err.message });
        await new Promise(r => setTimeout(r, 5000));
        try {
          const jobs = await fn(config);
          const elapsed = ((Date.now() - start) / 1000).toFixed(1);
          console.log(`[${name}] Completed on retry in ${elapsed}s — ${jobs.length} raw results`);
          completedCount++;
          emitScrapeProgress({ type: 'scraper_done', name, found: jobs.length, status: 'completed', elapsed, retry: true, completed: completedCount, total: scrapers.length });
          return { name, jobs, status: 'completed' };
        } catch (retryErr) {
          console.error(`[${name}] FAILED (attempt 2):`, retryErr.message);
          completedCount++;
          emitScrapeProgress({ type: 'scraper_done', name, found: 0, status: 'failed', error: retryErr.message, completed: completedCount, total: scrapers.length });
          return { name, jobs: [], status: 'failed', error: retryErr.message };
        }
      }
    })
  );

  // ── Job shape validation ────────────────────────────────────
  function validateJobShape(job) {
    if (!job.title || typeof job.title !== 'string' || !job.title.trim()) return 'missing/empty title';
    if (!job.url || typeof job.url !== 'string' || !job.url.startsWith('http')) return 'missing/invalid url';
    if (!job.source || typeof job.source !== 'string' || !job.source.trim()) return 'missing/empty source';
    return null;
  }

  // Process results
  for (const result of results) {
    const { name, jobs, status, error } = result.value || result.reason || {};
    const sourceJobs = jobs || [];
    const diagnostic = (jobs && jobs._diag) || null;

    // Filter out malformed jobs before dedup
    const validJobs = [];
    let invalidCount = 0;
    let nonWarsawCount = 0;
    for (const job of sourceJobs) {
      const issue = validateJobShape(job);
      if (issue) {
        console.warn(`[${name}] Skipping invalid job: ${issue}`, job.title || '(no title)');
        invalidCount++;
        continue;
      }
      if (!isWarsawOrRemote(job)) {
        nonWarsawCount++;
        continue;
      }
      validJobs.push(job);
    }
    if (invalidCount > 0) {
      console.log(`[${name}] Filtered out ${invalidCount} invalid jobs`);
    }
    if (nonWarsawCount > 0) {
      console.log(`[${name}] Filtered out ${nonWarsawCount} non-Warsaw jobs`);
    }

    let newCount = 0;
    let dupCount = 0;
    let richnessMerged = 0;
    let backfilled = 0;

    for (const job of validJobs) {
      // Skip senior-level jobs
      if (job.experience === 'senior') continue;
      if (job.experience === 'mid' && isSeniorByTitle(job.title)) continue;

      const dup = findDuplicate(job, [...existingJobs, ...allNewJobs]);
      if (dup) {
        // Keep richer version: if new job has more data, merge into existing
        if (jobRichness(job) > jobRichness(dup)) {
          const preserved = { id: dup.id, status: dup.status, notes: dup.notes, lastSeenAt: dup.lastSeenAt, missedRuns: dup.missedRuns };
          Object.assign(dup, job, preserved);
          dup.lastSeenAt = new Date().toISOString();
          richnessMerged++;
        } else {
          // Backfill fields the existing job is missing even when it wins on richness
          if (!dup.expiresAt && job.expiresAt) { dup.expiresAt = job.expiresAt; backfilled++; }
        }
        dupCount++;
        continue;
      }

      // Assign ID, estimated salary, tracking fields
      job.id = generateId(job, existingJobs.length + allNewJobs.length);
      normalizeSalary(job);
      job.status = 'new';
      job.notes = '';
      job.isDuplicate = false;
      job.lastSeenAt = new Date().toISOString();
      job.missedRuns = 0;
      addEstimatedSalary(job, salaryModel);

      allNewJobs.push(job);
      newCount++;
    }

    let finalStatus = status || 'completed';
    if (finalStatus === 'completed' && sourceJobs.length === 0) finalStatus = 'empty';
    runResults.push({
      timestamp: new Date().toISOString(),
      query: 'AI jobs Warsaw',
      source: name,
      status: finalStatus,
      found: sourceJobs.length,
      invalid: invalidCount,
      qualified: validJobs.length,
      duplicates: dupCount,
      richnessMerged,
      backfilled,
      new: newCount,
      error: error || null,
      ...(diagnostic && (finalStatus === 'empty' || finalStatus === 'failed') ? { diagnostic } : {})
    });
  }

  // ── Dedup telemetry summary ─────────────────────────────────
  const totalIncoming = runResults.reduce((s, r) => s + r.found, 0);
  const totalInvalid = runResults.reduce((s, r) => s + r.invalid, 0);
  const totalDups = runResults.reduce((s, r) => s + r.duplicates, 0);
  const totalMerged = runResults.reduce((s, r) => s + r.richnessMerged, 0);
  const totalBackfilled = runResults.reduce((s, r) => s + r.backfilled, 0);
  console.log(`[dedup] Telemetry: ${totalIncoming} incoming → ${totalInvalid} invalid, ${allNewJobs.length} new, ${totalDups} duplicates (${totalMerged} richness-merged, ${totalBackfilled} backfilled)`);

  // ── LLM classification of borderline jobs ───────────────────
  const candidateJobs = allNewJobs.filter(j => j._needsClassification);
  if (candidateJobs.length > 0) {
    const { kept, discarded } = await classifyJobs(candidateJobs);
    const discardedIds = new Set(discarded.map(j => j.id));
    // Remove discarded jobs from allNewJobs
    for (let i = allNewJobs.length - 1; i >= 0; i--) {
      if (discardedIds.has(allNewJobs[i].id)) {
        allNewJobs.splice(i, 1);
      }
    }
    console.log(`[classifier] Kept ${kept.length} of ${candidateJobs.length} broad-query candidates`);
  }
  // Clean up internal flag
  for (const job of allNewJobs) delete job._needsClassification;

  // ── Skill enrichment via detail-page fetch (always on) ─────
  const THIN_SKILL_SOURCES = new Set(['indeed', 'linkedin', 'bulldogjob', 'justjoin.it', 'rocketjobs']);
  const thinJobs = allNewJobs.filter(j => THIN_SKILL_SOURCES.has(j.source) && (!j.skills || j.skills.length < 3));
  if (thinJobs.length > 0) {
    console.log(`[enrich] Enriching ${thinJobs.length} thin-skill jobs via Firecrawl...`);
    const FIRECRAWL_URL = process.env.FIRECRAWL_URL || 'http://localhost:3002';
    const FIRECRAWL_KEY = process.env.FIRECRAWL_KEY || 'fc-test';
    let enriched = 0;

    for (const job of thinJobs) {
      try {
        const res = await fetch(`${FIRECRAWL_URL}/v1/scrape`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${FIRECRAWL_KEY}`
          },
          body: JSON.stringify({ url: job.url, formats: ['markdown'] }),
          signal: AbortSignal.timeout(30000)
        });

        if (!res.ok) continue;
        const data = await res.json();
        if (!data.success) continue;

        const markdown = data.data?.markdown || '';
        if (markdown.length < 50) continue;

        const newSkills = extractSkills(markdown);
        if (newSkills.length > 0) {
          const existingNames = new Set((job.skills || []).map(s => (s.name || s).toLowerCase()));
          const additions = newSkills.filter(s => !existingNames.has(s.name.toLowerCase()));
          if (additions.length > 0) {
            job.skills = [...(job.skills || []), ...additions];
            enriched++;
          }
        }

        // Update description if it was just the title
        if (job.description === job.title && markdown.length > 100) {
          job.description = markdown.slice(0, 500);
        }

        await new Promise(r => setTimeout(r, 1500));
      } catch (err) {
        console.warn(`[enrich] Failed for ${job.url}: ${err.message}`);
      }
    }
    console.log(`[enrich] Enriched ${enriched}/${thinJobs.length} jobs with additional skills`);
  }

  // ── Expiry tracking ────────────────────────────────────────
  // Build a set of titles+companies from this scrape for "seen" detection
  const allScrapedKeys = new Set();
  for (const result of results) {
    const sourceJobs = (result.value || result.reason || {}).jobs || [];
    for (const job of sourceJobs) {
      const key = normalizeTitle(job.title) + '||' + (job.company || '').toLowerCase().trim();
      allScrapedKeys.add(key);
    }
  }

  const USER_STATUSES = new Set(['interested', 'applied', 'interview', 'rejected']);
  const now = new Date();

  for (const job of existingJobs) {
    const key = normalizeTitle(job.title) + '||' + (job.company || '').toLowerCase().trim();
    if (allScrapedKeys.has(key)) {
      // Job still live — reset tracking
      job.lastSeenAt = now.toISOString();
      job.missedRuns = 0;
    } else {
      // Job not found this run
      job.missedRuns = (job.missedRuns || 0) + 1;
    }

    // Never auto-change user-set statuses
    if (USER_STATUSES.has(job.status)) continue;

    // Auto-expire checks (more forgiving than before):
    // - Explicit expiry date from the portal: respect it
    // - Not seen for 24+ consecutive runs (~12 hours at 30min interval): likely delisted
    // - Older than 60 days: probably filled
    if (job.expiresAt && new Date(job.expiresAt) < now) {
      job.status = 'expired';
      if (!job.expiredAt) job.expiredAt = now.toISOString();
    } else if ((job.missedRuns || 0) >= 24) {
      job.status = 'expired';
      if (!job.expiredAt) job.expiredAt = now.toISOString();
    } else if (job.postedDate) {
      const age = (now - new Date(job.postedDate)) / (1000 * 60 * 60 * 24);
      if (age > 60) {
        job.status = 'expired';
        if (!job.expiredAt) job.expiredAt = now.toISOString();
      }
    }
  }

  // ── Purge expired jobs older than 3 days ──────────────────────
  const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;
  const beforePurge = existingJobs.length;
  existingJobs = existingJobs.filter(job => {
    if (job.status !== 'expired') return true;
    if (!job.expiredAt) return true;
    if (USER_STATUSES.has(job.status)) return true;
    return (now - new Date(job.expiredAt)) <= THREE_DAYS_MS;
  });
  const purged = beforePurge - existingJobs.length;
  if (purged > 0) {
    console.log(`[scrape] Purged ${purged} expired jobs older than 3 days`);
  }

  // Merge: new jobs go on top
  const mergedJobs = [...allNewJobs, ...existingJobs];
  runs = [...runResults, ...runs].slice(0, 200); // Keep last 200 runs

  // ── GoWork ratings (non-blocking) ──────────────────────────
  try {
    const SKIP_COMPANIES = new Set(['unknown', 'poland', 'solid.jobs']);
    const allCompanies = mergedJobs.map(j => j.company).filter(Boolean);
    const uniqueCompanies = [...new Set(allCompanies)]
      .filter(c => !SKIP_COMPANIES.has(c.toLowerCase()));
    const configuredBatch = Number(process.env.GOWORK_BATCH_LIMIT ?? 150);
    const goworkBatchLimit = Number.isFinite(configuredBatch) && configuredBatch >= 0 ? configuredBatch : 150;
    console.log(`[gowork] Processing ${uniqueCompanies.length} companies (batch: ${goworkBatchLimit})...`);
    const ratings = goworkBatchLimit === 0 ? {} : await fetchRatings(uniqueCompanies, goworkBatchLimit);
    // Apply ratings to ALL jobs
    for (const job of mergedJobs) {
      const normCompany = normalizeCompany(job.company);
      const cached = ratings[normCompany];
      if (cached && cached.rating) {
        job.goworkRating = cached.rating;
        job.goworkReviewCount = cached.reviewCount;
        job.goworkUrl = cached.url;
      }
    }
  } catch (err) {
    console.error('[gowork] Rating fetch failed (non-blocking):', err.message);
  }

  // ── Company size enrichment (non-blocking) ─────────────────
  try {
    await enrichCompanySize(mergedJobs);
  } catch (err) {
    console.error('[company-size] Enrichment failed (non-blocking):', err.message);
  }

  // ── Server-side match scoring ──────────────────────────────
  try {
    const PROFILE_PATH = join(__dirname, 'data', 'profile.json');
    if (existsSync(PROFILE_PATH)) {
      const profile = JSON.parse(readFileSync(PROFILE_PATH, 'utf-8'));
      scoreAllJobs(mergedJobs, profile);
      console.log(`[scoring] Pre-computed match scores for ${mergedJobs.length} jobs`);
    }
  } catch (err) {
    console.error('[scoring] Score computation failed (non-blocking):', err.message);
  }

  // Save
  const output = { jobs: mergedJobs, runs };
  atomicWriteJsonSync(DATA_PATH, output);
  atomicWriteJsonSync(RUNS_PATH, runs);

  // Also update the mock-jobs files for backwards compat
  atomicWriteJsonSync(join(__dirname, 'data', 'mock-jobs.json'), output);
  atomicWriteSync(
    join(__dirname, 'data', 'mock-jobs.js'),
    `// Auto-generated by scraper — ${new Date().toISOString()}\nwindow.MOCK_DATA = ${JSON.stringify(output, null, 2)};`
  );

  // Archive expired/old jobs to keep database bounded
  const archiveResult = archiveExpiredJobs();

  console.log(`\n=== Summary ===`);
  console.log(`New jobs found: ${allNewJobs.length}`);
  console.log(`Total jobs in database: ${archiveResult.remaining || mergedJobs.length}`);
  console.log(`Data saved to ${DATA_PATH}\n`);

  emitScrapeProgress({ type: 'scrape_complete', newJobs: allNewJobs.length, totalJobs: mergedJobs.length });

  return { newJobs: allNewJobs.length, totalJobs: mergedJobs.length, runs: runResults };
}

// Run directly with: node scrape.js
const scriptArg = process.argv[1] || '';
if (scriptArg.replace(/\\/g, '/').endsWith('scrape.js')) {
  runScrape().catch(console.error);
}

// ── Exports for testing ──────────────────────────────────────
export {
  normalizeTitle,
  normalizeCompany,
  normalizeTitleSemantic,
  normalizeUrl,
  companiesMatch,
  findDuplicate,
  jobRichness,
  normalizeSalary,
  buildSalaryModel,
  addEstimatedSalary,
  isSeniorByTitle,
  SALARY_ESTIMATES,
  TITLE_SYNONYMS,
};
