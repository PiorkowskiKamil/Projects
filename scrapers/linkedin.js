// LinkedIn scraper — uses public job search (no auth required)
import * as cheerio from 'cheerio';
import { isAIJob } from './keywords.js';
import { extractSkills } from './extract-skills.js';

// Import and re-export unified salary parser
import { parseSalaryText } from '../lib/salary-parser.js';
export { parseSalaryText };

export async function scrape(config = {}) {
  const results = [];
  const diag = { source_url: null, http_status: null, firecrawl_error_code: null, selector_count: 0 };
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
        if (diag.source_url == null) diag.source_url = url;

        const res = await fetch(url, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Accept': 'text/html',
            'Accept-Language': 'en-US,en;q=0.9'
          }
        });

        if (!res.ok) {
          diag.http_status = res.status;
          console.log(`[linkedin] HTTP ${res.status} for query "${query}" (start=${start})`);
          break;
        }
        if (diag.http_status == null) diag.http_status = res.status;

        const html = await res.text();
        const $ = cheerio.load(html);

        const cardSelection = $('li');
        diag.selector_count += cardSelection.length;
        let pageHits = 0;
        cardSelection.each((_, el) => {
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

          // Extract any extra text from the card (subtitle, metadata)
          const cardText = $el.text().replace(/\s+/g, ' ').trim();

          // Salary: LinkedIn's public guest API cards do NOT expose salary data
          // (confirmed 2026-04-13 — zero salary/compensation/pay elements in HTML).
          // Keep selectors in case LinkedIn re-adds salary to guest cards in the future.
          const salaryRaw = (
            $el.find('.job-search-card__salary-info').text().trim() ||
            $el.find('.job-card-container__salary-info').text().trim() ||
            $el.find('[class*="salary"]').first().text().trim() ||
            ''
          );

          // Extract badge metadata (e.g. "Actively Hiring", "Be an early applicant")
          const benefitText = $el.find('.job-posting-benefits__text').text().trim();
          const salary = parseSalaryText(salaryRaw);

          // LinkedIn's public job search API exposes no portal-published expiry
          // (confirmed: zero `expir`/`deadline`/`valid`/`close` tokens in card HTML).
          // Synthesize from `postedDate + 30d` — the typical listing window.
          const postedDate = dateStr || new Date().toISOString();
          const postedMs = new Date(postedDate).getTime();
          const syntheticExpiry = Number.isFinite(postedMs)
            ? new Date(postedMs + 30 * 24 * 60 * 60 * 1000).toISOString()
            : null;

          const jobEntry = {
            title,
            company: company || 'Unknown',
            location: location || 'Warsaw',
            type: 'hybrid',
            experience: 'mid',
            contractType: 'UoP',
            salaryMin: salary.min,
            salaryMax: salary.max,
            skills: extractSkills(`${title} ${cardText}`),
            description: cardText.length > title.length ? cardText.slice(0, 500) : title,
            ...(benefitText && { badge: benefitText }),
            url: link.split('?')[0] || 'https://linkedin.com/jobs',
            source: 'linkedin',
            postedDate,
            expiresAt: syntheticExpiry,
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
  if (results.length === 0) results._diag = diag;
  return results;
}
