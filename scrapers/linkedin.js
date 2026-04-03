// LinkedIn scraper — uses public job search (no auth required)
import * as cheerio from 'cheerio';
import { isAIJob } from './keywords.js';

export async function scrape(config = {}) {
  const results = [];
  console.log('[linkedin] Fetching offers...');

  // LinkedIn public job search (no login needed for basic listing)
  const coreQueries = [
    'artificial+intelligence',
    'machine+learning',
    'AI+engineer',
    'data+scientist+AI',
    'prompt+engineer',
    'LLM+engineer',
    'NLP+engineer',
    'Claude+AI'
  ];
  if (config.customQuery) coreQueries.push(config.customQuery.replace(/\s+/g, '+'));
  // User-specified search keywords from Profile
  for (const kw of (config.searchKeywords || [])) {
    const formatted = kw.replace(/\s+/g, '+');
    if (!coreQueries.some(q => q.toLowerCase() === formatted.toLowerCase())) coreQueries.push(formatted);
  }

  // Broader queries — results that fail isAIJob() get flagged for LLM classification
  const broadQueries = config.wideNet ? [
    'data+engineer',
    'automation+specialist',
    'research+scientist',
    'analytics+engineer',
    'Python+developer',
    'robotics+engineer'
  ] : [];

  const queries = [...coreQueries, ...broadQueries];
  const coreQuerySet = new Set(coreQueries);

  const pageStarts = [0, 25, 50, 75];

  for (const query of queries) {
    const isBroadQuery = !coreQuerySet.has(query);
    for (const start of pageStarts) {
      try {
        // LinkedIn public job search API (guest)
        const url = `https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search?keywords=${query}&location=Warsaw%2C+Masovian+District%2C+Poland&geoId=105076658&start=${start}&count=25`;

        const res = await fetch(url, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Accept': 'text/html',
            'Accept-Language': 'en-US,en;q=0.9'
          }
        });

        if (!res.ok) {
          console.log(`[linkedin] HTTP ${res.status} for query "${query}" (start=${start})`);
          break;
        }

        const html = await res.text();
        const $ = cheerio.load(html);

        let pageHits = 0;
        $('li').each((_, el) => {
          const $el = $(el);
          const title = $el.find('.base-search-card__title, h3').text().trim();
          const company = $el.find('.base-search-card__subtitle, h4').text().trim();
          const location = $el.find('.job-search-card__location').text().trim();
          const link = $el.find('a.base-card__full-link, a[href*="linkedin.com/jobs"]').attr('href') || '';
          const dateStr = $el.find('time').attr('datetime') || '';

          if (!title) return;
          pageHits++;
          const aiMatch = isAIJob(title, '');
          if (!aiMatch && !isBroadQuery) return;
          if (results.some(r => r.title === title && r.company === company)) return;

          const jobEntry = {
            title,
            company: company || 'Unknown',
            location: location || 'Warsaw',
            type: 'hybrid',
            experience: 'mid',
            contractType: 'UoP',
            salaryMin: null,
            salaryMax: null,
            skills: [],
            description: title,
            url: link.split('?')[0] || 'https://linkedin.com/jobs',
            source: 'linkedin',
            postedDate: dateStr || new Date().toISOString(),
            scrapedAt: new Date().toISOString()
          };
          if (!aiMatch && isBroadQuery) jobEntry._needsClassification = true;
          results.push(jobEntry);
        });

        // Stop paginating this query if no results on the current page
        if (pageHits === 0) {
          console.log(`[linkedin] No results for "${query}" at start=${start}, moving to next query`);
          break;
        }

        // Delay between pages within the same query
        await new Promise(r => setTimeout(r, 1500));
      } catch (err) {
        console.error(`[linkedin] Error for "${query}" (start=${start}):`, err.message);
        break;
      }
    }

    // Delay between queries
    await new Promise(r => setTimeout(r, 1000));
  }

  console.log(`[linkedin] Found ${results.length} AI jobs`);
  return results;
}
