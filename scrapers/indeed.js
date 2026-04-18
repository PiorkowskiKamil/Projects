// Indeed scraper — uses Firecrawl for page fetching (handles Cloudflare)
import { fetchPage } from './firecrawl-client.js';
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
    } else if (type === 'daily') {
      if (min != null) min = Math.round(min * 21);
      if (max != null) max = Math.round(max * 21);
    }
    // Catch annual disguised as monthly — only when type wasn't already yearly/annual
    // (those were already converted above). Threshold 100k PLN/month is unrealistic.
    if (type !== 'yearly' && type !== 'annual') {
      if (min != null && min > 100000) min = Math.round(min / 12);
      if (max != null && max > 100000) max = Math.round(max / 12);
    }

    if (min != null || max != null) return { min, max };
  }

  // 2. Plain-text salary snippet fields — parse manually.
  // Indeed's `salarySnippet` is actually an object ({currency, salaryTextFormatted, source?, text?}),
  // even when empty — so we must extract `.text` rather than use the object itself.
  const coerceText = (v) => {
    if (typeof v === 'string') return v;
    if (v && typeof v === 'object') return typeof v.text === 'string' ? v.text : '';
    return '';
  };
  const rawText = coerceText(job.salarySnippet) || coerceText(job.salary) || coerceText(job.salaryText);
  if (!rawText) return { min: null, max: null };

  const isAnnual = /\/(yr|year|rok|rocznie|annual)/i.test(rawText);
  const isHourly = /\/(h|hr|hour|godz)/i.test(rawText);
  const isDaily = /\/(d|day|dzie[ńn]|dnia)/i.test(rawText);
  const hasTys = /tys\.?/i.test(rawText);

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
    if (isDaily) { min = Math.round(min * 21); max = Math.round(max * 21); }
    if (isAnnual) { min = Math.round(min / 12); max = Math.round(max / 12); }
    return { min, max };
  }

  const singleMatch = cleaned.match(/([\d,]+)/);
  if (singleMatch) {
    let val = parse(singleMatch[1]);
    if (hasTys) val *= 1000;
    val = Math.round(val);
    if (isHourly || val < 500) val = Math.round(val * 168);
    if (isDaily) val = Math.round(val * 21);
    if (isAnnual) val = Math.round(val / 12);
    const isDo = /\bdo\b/i.test(rawText);
    const isOd = /\bod\b/i.test(rawText);
    if (isDo) return { min: null, max: val };
    if (isOd) return { min: val, max: null };
    return { min: val, max: val };
  }

  return { min: null, max: null };
}

export async function scrape(config = {}) {
  const results = [];
  const diag = { source_url: null, http_status: null, firecrawl_error_code: null, selector_count: 0 };
  console.log('[indeed] Fetching offers via Firecrawl...');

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
  for (const kw of (config.searchKeywords || [])) {
    if (!coreQueries.some(q => q.toLowerCase() === kw.toLowerCase())) coreQueries.push(kw);
  }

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
    for (let pageNum = 0; pageNum < PAGES_PER_QUERY; pageNum++) {
      const start = pageNum * RESULTS_PER_PAGE;
      try {
        const url = `https://pl.indeed.com/jobs?q=${encodeURIComponent(query)}&l=Warszawa&sort=date&radius=25&start=${start}`;
        if (diag.source_url == null) diag.source_url = url;

        const html = await fetchPage(url, { waitFor: 3000, timeout: 60000 });
        if (!html) {
          console.log(`[indeed] Page load failed for "${query}" page ${pageNum + 1}`);
          break;
        }

        // Extract from mosaic provider data
        const mosaicMatch = html.match(/window\.mosaic\.providerData\["mosaic-provider-jobcards"\]\s*=\s*({.*?});/s);
        if (mosaicMatch) {
          try {
            const mosaicData = JSON.parse(mosaicMatch[1]);
            const jobResults = mosaicData.metaData?.mosaicProviderJobCardsModel?.results || [];
            diag.selector_count += jobResults.length;

            if (jobResults.length === 0) {
              console.log(`[indeed] No more results for "${query}" at page ${pageNum + 1}, moving on`);
              break;
            }

            for (const job of jobResults) {
              try {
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
                expiresAt: (() => {
                  const posted = job.pubDate ? new Date(job.pubDate * 1000) : new Date();
                  const ms = posted.getTime();
                  return Number.isFinite(ms) ? new Date(ms + 30 * 24 * 60 * 60 * 1000).toISOString() : null;
                })(),
                scrapedAt: new Date().toISOString()
              };
              if (!aiMatch && isBroadQuery) jobEntry._needsClassification = true;
              results.push(jobEntry);
              } catch (jobErr) {
                console.error(`[indeed] Skipping malformed job in "${query}" page ${pageNum + 1}:`, jobErr.message);
              }
            }
          } catch (err) {
            console.error(`[indeed] Error parsing mosaic data:`, err.message);
          }
        } else {
          console.log(`[indeed] No mosaic data for "${query}" page ${pageNum + 1}`);
          break;
        }

        await new Promise(r => setTimeout(r, 2000));
      } catch (err) {
        if (err.firecrawlCode && diag.firecrawl_error_code == null) diag.firecrawl_error_code = err.firecrawlCode;
        if (err.firecrawlCode === 'SCRAPE_TIMEOUT') {
          console.log(`[indeed] Timeout on "${query}" page ${pageNum + 1} — site likely blocking, skipping query`);
          break; // No point retrying further pages for the same query
        }
        console.error(`[indeed] Error for "${query}" page ${pageNum + 1}:`, err.message);
        break;
      }
    }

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
  if (unique.length === 0) unique._diag = diag;
  return unique;
}

export { parseSalaryFromJob };
