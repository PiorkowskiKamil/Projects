// Indeed scraper — uses curl subprocess to bypass TLS fingerprinting
import { execSync } from 'child_process';
import { isAIJob } from './keywords.js';
import { extractSkills } from './extract-skills.js';

/**
 * Parse salary data from Indeed's mosaic job object.
 * Indeed exposes salary in several overlapping fields depending on the job:
 *   job.extractedSalary   — { min, max, type: 'yearly'|'monthly'|'hourly' }
 *   job.salarySnippet     — plain-text string e.g. "15 000–25 000 PLN/mies."
 *   job.salary            — plain-text fallback string
 *
 * Returns { min: null, max: null } when no salary data is present.
 */
function parseSalaryFromJob(job) {
  // 1. Structured extractedSalary object — most reliable
  const ext = job.extractedSalary;
  if (ext && (ext.min != null || ext.max != null)) {
    let min = ext.min != null ? Number(ext.min) : null;
    let max = ext.max != null ? Number(ext.max) : null;
    const type = (ext.type || '').toLowerCase();

    if (type === 'yearly' || type === 'annual') {
      if (min != null) min = Math.round(min / 12);
      if (max != null) max = Math.round(max / 12);
    } else if (type === 'hourly') {
      if (min != null) min = Math.round(min * 168);
      if (max != null) max = Math.round(max * 168);
    }
    // Catch annual disguised as large monthly values (> 100k)
    if (min != null && min > 100000) min = Math.round(min / 12);
    if (max != null && max > 100000) max = Math.round(max / 12);

    if (min != null || max != null) return { min, max };
  }

  // 2. Plain-text salary snippet fields — parse manually
  const rawText = job.salarySnippet || job.salary || job.salaryText || '';
  if (!rawText) return { min: null, max: null };

  const isAnnual = /\/(yr|year|rok|rocznie|annual)/i.test(rawText);
  const isHourly = /\/(h|hr|hour|godz)/i.test(rawText);
  const hasTys = /tys\.?/i.test(rawText);

  // Strip whitespace, currency symbols, unit words (PLN, mies., tys., h, etc.) and stray dots
  // before running range regex — same approach as pracuj.js parseSalary
  const cleaned = rawText
    .replace(/\s/g, '')
    .replace(/[zł$€£]/g, '')
    .replace(/[a-zA-ZąćęłńóśźżĄĆĘŁŃÓŚŹŻ]+/g, '')
    .replace(/\./g, '');
  const rangeMatch = cleaned.match(/([\d,]+)[–\-~]([\d,]+)/);

  const parse = (s) => {
    const parts = s.split(',');
    if (parts.length === 1) return parseFloat(parts[0]);
    if (parts[parts.length - 1].length === 3) return parseFloat(parts.join(''));
    return parseFloat(parts.join('.'));
  };

  if (rangeMatch) {
    let min = parse(rangeMatch[1]);
    let max = parse(rangeMatch[2]);
    if (hasTys) { min *= 1000; max *= 1000; }
    min = Math.round(min); max = Math.round(max);
    if (isHourly || (min < 500 && max < 500)) { min = Math.round(min * 168); max = Math.round(max * 168); }
    if (isAnnual) { min = Math.round(min / 12); max = Math.round(max / 12); }
    return { min, max };
  }

  const singleMatch = cleaned.match(/([\d,]+)/);
  if (singleMatch) {
    let val = parse(singleMatch[1]);
    if (hasTys) val *= 1000;
    val = Math.round(val);
    if (isHourly || val < 500) val = Math.round(val * 168);
    if (isAnnual) val = Math.round(val / 12);
    const isDo = /\bdo\b/i.test(rawText);
    const isOd = /\bod\b/i.test(rawText);
    if (isDo) return { min: null, max: val };
    if (isOd) return { min: val, max: null };
    return { min: val, max: val };
  }

  return { min: null, max: null };
}

function fetchWithCurl(url) {
  try {
    const html = execSync(
      `curl -s "${url}" ` +
      `-H "User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36" ` +
      `-H "Accept: text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8" ` +
      `-H "Accept-Language: pl-PL,pl;q=0.9,en-US;q=0.8,en;q=0.7" ` +
      `-H "Sec-CH-UA: \\"Chromium\\";v=\\"131\\", \\"Not_A Brand\\";v=\\"24\\"" ` +
      `-H "Sec-CH-UA-Platform: \\"Windows\\"" ` +
      `-H "Sec-Fetch-Dest: document" ` +
      `-H "Sec-Fetch-Mode: navigate" ` +
      `-H "Sec-Fetch-Site: none" ` +
      `-H "Sec-Fetch-User: ?1"`,
      { maxBuffer: 20 * 1024 * 1024, timeout: 30000, encoding: 'utf-8' }
    );
    return html;
  } catch (err) {
    return null;
  }
}

export async function scrape(config = {}) {
  const results = [];
  console.log('[indeed] Fetching offers...');

  const coreQueries = [
    'AI engineer',
    'machine learning',
    'data scientist AI',
    'artificial intelligence',
    'LLM engineer',
    'prompt engineer',
    'NLP',
    'Claude Anthropic'
  ];
  if (config.customQuery) coreQueries.push(config.customQuery);
  // User-specified search keywords from Profile
  for (const kw of (config.searchKeywords || [])) {
    if (!coreQueries.some(q => q.toLowerCase() === kw.toLowerCase())) coreQueries.push(kw);
  }

  // Broader queries — results that fail isAIJob() get flagged for LLM classification
  const broadQueries = config.wideNet ? [
    'data engineer',
    'automation specialist',
    'research scientist',
    'analytics engineer',
    'Python developer',
    'robotics engineer'
  ] : [];

  const queries = [...coreQueries, ...broadQueries];
  const coreQuerySet = new Set(coreQueries.map(q => q.toLowerCase()));

  const PAGES_PER_QUERY = 5;
  const RESULTS_PER_PAGE = 10;

  for (const query of queries) {
    const isBroadQuery = !coreQuerySet.has(query.toLowerCase());
    for (let page = 0; page < PAGES_PER_QUERY; page++) {
      const start = page * RESULTS_PER_PAGE;
      try {
        const url = `https://pl.indeed.com/jobs?q=${encodeURIComponent(query)}&l=Warszawa&sort=date&radius=25&start=${start}`;

        const html = fetchWithCurl(url);
        if (!html) {
          console.log(`[indeed] curl failed for "${query}" page ${page + 1}`);
          break;
        }

        // Extract from mosaic provider data
        const mosaicMatch = html.match(/window\.mosaic\.providerData\["mosaic-provider-jobcards"\]\s*=\s*({.*?});/s);
        if (mosaicMatch) {
          try {
            const mosaicData = JSON.parse(mosaicMatch[1]);
            const jobResults = mosaicData.metaData?.mosaicProviderJobCardsModel?.results || [];

            if (jobResults.length === 0) {
              console.log(`[indeed] No more results for "${query}" at page ${page + 1}, moving on`);
              break;
            }

            for (const job of jobResults) {
              const title = job.displayTitle || job.title || '';
              const company = job.company || '';
              const snippet = job.snippet || '';
              const jobKey = job.jobkey || '';

              const aiMatch = isAIJob(title, snippet);
              if (!aiMatch && !isBroadQuery) continue;
              if (results.some(r => r.jobKey === jobKey)) continue;

              const location = job.formattedLocation || job.jobLocationCity || 'Warsaw';
              const salary = parseSalaryFromJob(job);

              const jobEntry = {
                jobKey,
                title,
                company,
                location,
                type: location.toLowerCase().includes('zdaln') || location.toLowerCase().includes('remote') ? 'remote' : 'hybrid',
                experience: 'mid',
                contractType: 'UoP',
                salaryMin: salary.min,
                salaryMax: salary.max,
                skills: extractSkills(`${title} ${snippet}`),
                description: snippet,
                url: `https://pl.indeed.com/viewjob?jk=${jobKey}`,
                source: 'indeed',
                postedDate: (() => {
                  if (job.pubDate) {
                    const d = new Date(job.pubDate * 1000);
                    if (d.getFullYear() >= 2024 && d.getFullYear() <= 2030) return d.toISOString();
                  }
                  return new Date().toISOString();
                })(),
                expiresAt: job.expirationDate || job.deadline || null,
                scrapedAt: new Date().toISOString()
              };
              if (!aiMatch && isBroadQuery) jobEntry._needsClassification = true;
              results.push(jobEntry);
            }
          } catch (err) {
            console.error(`[indeed] Error parsing mosaic data:`, err.message);
          }
        } else {
          console.log(`[indeed] No mosaic data for "${query}" page ${page + 1}`);
          break;
        }

        // Delay between pages
        await new Promise(r => setTimeout(r, 2000));
      } catch (err) {
        console.error(`[indeed] Error for "${query}" page ${page + 1}:`, err.message);
      }
    }

    // Delay between queries
    await new Promise(r => setTimeout(r, 2000));
  }

  // Deduplicate
  const unique = [];
  const seen = new Set();
  for (const r of results) {
    const key = r.jobKey || `${r.title}|${r.company}`.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      delete r.jobKey;
      unique.push(r);
    }
  }

  console.log(`[indeed] Found ${unique.length} AI jobs`);
  return unique;
}
