// GoWork.pl job scraper — DDG-first strategy
// Searches DuckDuckGo for GoWork job listings, then extracts job data from pages
import * as cheerio from 'cheerio';
import { isAIJob } from './keywords.js';
import { extractSkills } from './extract-skills.js';

const FIRECRAWL_URL = process.env.FIRECRAWL_URL || 'http://localhost:3002';
const FIRECRAWL_KEY = process.env.FIRECRAWL_KEY || 'fc-test';

/**
 * Fetch page content as markdown via Firecrawl.
 */
async function fetchMarkdown(url, diag) {
  const res = await fetch(`${FIRECRAWL_URL}/v1/scrape`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${FIRECRAWL_KEY}`
    },
    body: JSON.stringify({ url, formats: ['markdown'] }),
    signal: AbortSignal.timeout(40000)
  });

  if (!res.ok) {
    if (diag) {
      const text = await res.text().catch(() => '');
      try { const code = JSON.parse(text).code; if (code && diag.firecrawl_error_code == null) diag.firecrawl_error_code = code; } catch (_) {}
    }
    return null;
  }
  const data = await res.json();
  if (!data.success) {
    if (diag && data.error && diag.firecrawl_error_code == null) diag.firecrawl_error_code = String(data.error).slice(0, 80);
    return null;
  }
  return data.data?.markdown || null;
}

/**
 * Search DuckDuckGo HTML for GoWork job listing URLs.
 */
async function searchDDG(query, diag) {
  const urls = [];
  try {
    const ddgUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
    if (diag && diag.source_url == null) diag.source_url = ddgUrl;
    const res = await fetch(ddgUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
      }
    });

    if (!res.ok) {
      if (diag) diag.http_status = res.status;
      return urls;
    }
    if (diag && diag.http_status == null) diag.http_status = res.status;

    const $ = cheerio.load(await res.text());

    // Extract links from DDG results
    let links = $('a.result__a');
    if (links.length === 0) links = $('a[href*="duckduckgo.com/l/"]');
    if (links.length === 0) links = $('a[href*="gowork.pl"]');

    for (let i = 0; i < links.length; i++) {
      const href = $(links[i]).attr('href') || '';
      const realUrl = extractRealUrl(href);
      // Accept GoWork job offer pages
      if (realUrl.includes('gowork.pl/') && (realUrl.includes('/oferta/') || realUrl.includes('/oferta-zewnetrzna/'))) {
        urls.push(realUrl);
      }
    }
  } catch (err) {
    console.error(`[gowork-jobs] DDG search error for "${query}":`, err.message);
  }
  return urls;
}

/**
 * Extract real URL from DuckDuckGo redirect href.
 */
function extractRealUrl(ddgHref) {
  try {
    const url = new URL(ddgHref, 'https://duckduckgo.com');
    return url.searchParams.get('uddg') || ddgHref;
  } catch { return ddgHref; }
}

/**
 * Parse a GoWork job page (markdown format) into a job object.
 */
function parseJobPage(markdown, url) {
  if (!markdown) return null;

  // Extract title: usually the first heading
  const titleMatch = markdown.match(/^#\s+(.+)/m) || markdown.match(/^##\s+(.+)/m);
  const title = titleMatch ? titleMatch[1].trim() : '';

  if (!title) return null;

  // Extract company name — often after "Firma:" or in a structured section
  const companyMatch = markdown.match(/(?:Firma|Pracodawca|Company)[:\s]*([^\n]+)/i)
    || markdown.match(/^###\s+(.+)/m);
  const company = companyMatch ? companyMatch[1].trim().replace(/[*_]/g, '') : 'Unknown';

  // Extract location
  const locationMatch = markdown.match(/(?:Lokalizacja|Miejsce|Location|Miasto)[:\s]*([^\n]+)/i);
  const location = locationMatch ? locationMatch[1].trim().replace(/[*_]/g, '') : 'Warsaw';

  // Extract salary if present
  let salaryMin = null;
  let salaryMax = null;
  const salaryMatch = markdown.match(/(\d[\d\s]*\d)\s*[-–]\s*(\d[\d\s]*\d)\s*(?:PLN|zł)/i);
  if (salaryMatch) {
    salaryMin = parseInt(salaryMatch[1].replace(/\s/g, ''), 10);
    salaryMax = parseInt(salaryMatch[2].replace(/\s/g, ''), 10);
  }

  // Extract skills from the full markdown text
  const skills = extractSkills(`${title} ${markdown}`);

  // Determine work type
  const mdLower = markdown.toLowerCase();
  let type = 'hybrid';
  if (mdLower.includes('zdaln') || mdLower.includes('remote')) type = 'remote';
  else if (mdLower.includes('stacjonarn') || mdLower.includes('on-site') || mdLower.includes('onsite')) type = 'onsite';

  return {
    title,
    company,
    location,
    type,
    experience: 'mid',
    contractType: mdLower.includes('b2b') ? 'B2B' : 'UoP',
    salaryMin,
    salaryMax,
    skills,
    description: markdown.slice(0, 500),
    url,
    source: 'gowork',
    postedDate: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    scrapedAt: new Date().toISOString()
  };
}

export async function scrape(config = {}) {
  const results = [];
  const seenUrls = new Set();
  const diag = { source_url: null, http_status: null, firecrawl_error_code: null, selector_count: 0 };
  console.log('[gowork-jobs] Searching DuckDuckGo for GoWork job listings...');

  const queries = [
    'site:gowork.pl AI ML Warsaw oferta',
    'site:gowork.pl machine learning Warszawa oferta',
    'site:gowork.pl artificial intelligence Warszawa',
    'site:gowork.pl data scientist Warszawa oferta',
    'site:gowork.pl NLP engineer Warszawa',
    'site:gowork.pl LLM engineer Warszawa'
  ];

  // Add user-specified keywords
  for (const kw of (config.searchKeywords || [])) {
    queries.push(`site:gowork.pl ${kw} Warszawa oferta`);
  }

  for (const query of queries) {
    try {
      const jobUrls = await searchDDG(query, diag);
      diag.selector_count += jobUrls.length;
      console.log(`[gowork-jobs] "${query}" → ${jobUrls.length} job URLs`);

      for (const url of jobUrls) {
        if (seenUrls.has(url)) continue;
        seenUrls.add(url);

        try {
          const markdown = await fetchMarkdown(url, diag);
          if (!markdown) continue;

          const job = parseJobPage(markdown, url);
          if (!job) continue;
          if (!isAIJob(job.title, job.skills, job.description)) continue;

          results.push(job);
        } catch (err) {
          console.error(`[gowork-jobs] Error fetching ${url}:`, err.message);
        }

        // Delay between page fetches
        await new Promise(r => setTimeout(r, 1500));
      }
    } catch (err) {
      console.error(`[gowork-jobs] Error for query "${query}":`, err.message);
    }

    // Delay between DDG queries
    await new Promise(r => setTimeout(r, 2000));
  }

  console.log(`[gowork-jobs] Found ${results.length} AI jobs`);
  if (results.length === 0) results._diag = diag;
  return results;
}
