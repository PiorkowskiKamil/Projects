// Company size enrichment — cascade: JustJoin HTML → NoFluffJobs detail → Indeed → suffix → GoWork
// JustJoin: companySize absent from v2 API; fetched from rendered page HTML per team-lead phase-3 spec.
// NoFluffJobs: company.size absent from listing API (confirmed); available only in detail endpoint (thin listings).
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { fetchPage } from '../scrapers/firecrawl-client.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CACHE_PATH = join(__dirname, '..', 'data', 'company-size-cache.json');
const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const COMPANY_SUFFIXES = /\b(sp\.?\s*z\s*o\.?\s*o\.?|s\.?\s*a\.?|ltd\.?|limited|inc\.?|gmbh|sp\.?\s*j\.?|spółka|spolka|sp\.?\s*k\.?|group|polska|poland|spolka\s*akcyjna|spólka|co\.?|corp\.?|llc\.?|plc\.?|ag\.?|se\.?)\b/gi;

export function normalizeCompany(name) {
  return (name || '').toLowerCase()
    .replace(COMPANY_SUFFIXES, '')
    .replace(/[^a-z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// Lower-bound rule: extract first integer from a range string and map to bucket.
// Handles JustJoin ("11-25", "501+"), NoFluffJobs ("50 - 249"), Indeed Polish ("51 do 200", "więcej niż 10 000").
export function mapRangeToEnum(str) {
  if (!str || typeof str !== 'string') return 'unknown';
  const m = str.replace(/[\s,]/g, '').match(/(\d+)/);
  if (!m) return 'unknown';
  const lb = parseInt(m[1], 10);
  if (isNaN(lb)) return 'unknown';
  if (lb < 10)  return 'very_small';
  if (lb < 50)  return 'small';
  if (lb < 100) return 'medium';
  return 'big';
}

export function goworkReviewCountToEnum(count) {
  if (!count) return 'unknown';
  if (count < 30)  return 'very_small';
  if (count < 100) return 'small';
  if (count < 200) return 'medium';
  return 'big';
}

function indeedSlug(name) {
  return (name || '').toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .trim()
    .replace(/\s+/g, '-');
}

function loadCache() {
  if (!existsSync(CACHE_PATH)) return {};
  try { return JSON.parse(readFileSync(CACHE_PATH, 'utf-8')); }
  catch { return {}; }
}

function saveCache(cache) {
  try { writeFileSync(CACHE_PATH, JSON.stringify(cache, null, 2)); }
  catch (err) { console.error('[company-size] Cache write failed:', err.message); }
}

function setResult(jobs, normName, companySize, companySizeSource, cache) {
  cache[normName] = { companySize, companySizeSource, fetchedAt: Date.now() };
  for (const job of jobs) {
    job.companySize = companySize;
    job.companySizeSource = companySizeSource;
  }
}

function applySyncFallbacks(entry, normName, cache) {
  const rawCompany = entry.jobs[0]?.company || '';
  if (/\bS\.?\s*A\.?\b|\bSpółka\s+Akcyjna\b/i.test(rawCompany)) {
    setResult(entry.jobs, normName, 'medium', 'suffix', cache);
    return true;
  }
  const rc = entry.jobs[0]?.goworkReviewCount;
  if (rc != null && rc > 0) {
    setResult(entry.jobs, normName, goworkReviewCountToEnum(rc), 'gowork', cache);
    return true;
  }
  return false;
}

export async function enrichCompanySize(jobs) {
  const cache = loadCache();
  const pending = new Map(); // normName → { jobs, jjUrl, nfjRaw }

  for (const job of jobs) {
    const normName = normalizeCompany(job.company);
    if (!normName) continue;

    const cached = cache[normName];
    if (cached && (Date.now() - cached.fetchedAt < CACHE_TTL_MS)) {
      job.companySize = cached.companySize;
      job.companySizeSource = cached.companySizeSource;
      continue;
    }

    if (!pending.has(normName)) pending.set(normName, { jobs: [], jjUrl: null, nfjRaw: null });
    const e = pending.get(normName);
    e.jobs.push(job);
    if (!e.jjUrl && job.source === 'justjoin.it') e.jjUrl = job.url;
    if (!e.nfjRaw && job._nfjSizeRaw) e.nfjRaw = job._nfjSizeRaw;
  }

  const needsIndeed = [];

  for (const [normName, entry] of pending) {
    if (entry.jjUrl) {
      try {
        const html = await fetchPage(entry.jjUrl, { waitFor: 500, timeout: 15000 });
        if (html) {
          const m = html.match(/companySize[^\w]*[\\":]+([0-9][0-9\-+]*)/i);
          if (m) {
            const bucket = mapRangeToEnum(m[1]);
            if (bucket !== 'unknown') {
              setResult(entry.jobs, normName, bucket, 'justjoin', cache);
              continue;
            }
          }
        }
      } catch (err) { console.error('[company-size] JJ fetch failed for', entry.jjUrl, err.message); }
      await new Promise(r => setTimeout(r, 500));
    }

    if (entry.nfjRaw) {
      const bucket = mapRangeToEnum(entry.nfjRaw);
      if (bucket !== 'unknown') {
        setResult(entry.jobs, normName, bucket, 'nofluff', cache);
        continue;
      }
    }

    needsIndeed.push([normName, entry]);
  }

  const indeedBatch = needsIndeed.slice(0, 100);
  const overCap = needsIndeed.slice(100);

  for (const [normName, entry] of indeedBatch) {
    const slug = indeedSlug(entry.jobs[0].company);
    if (slug) {
      try {
        const html = await fetchPage(`https://www.indeed.com/cmp/${slug}`, { waitFor: 1000, timeout: 20000 });
        if (html) {
          const m = html.match(/companyInfo-employee[^>]*>[\s\S]*?Wielko[^<]+<\/div><div[^>]*>([^<]+)<\/div>/);
          if (m) {
            const bucket = mapRangeToEnum(m[1]);
            if (bucket !== 'unknown') {
              setResult(entry.jobs, normName, bucket, 'indeed', cache);
              await new Promise(r => setTimeout(r, 500));
              continue;
            }
          }
        }
      } catch { /* network error — fall through to suffix/GoWork */ }
      await new Promise(r => setTimeout(r, 500));
    }

    if (!applySyncFallbacks(entry, normName, cache)) {
      setResult(entry.jobs, normName, 'unknown', 'unknown', cache);
    }
  }

  for (const [normName, entry] of overCap) {
    if (!applySyncFallbacks(entry, normName, cache)) {
      setResult(entry.jobs, normName, 'unknown', 'unknown', cache);
    }
  }

  for (const job of jobs) {
    delete job._nfjSizeRaw;
    if (!job.companySize) job.companySize = 'unknown';
    if (!job.companySizeSource) job.companySizeSource = 'unknown';
  }

  saveCache(cache);
  console.log(`[company-size] Enriched ${jobs.length} jobs (${pending.size} unique companies resolved)`);
}
