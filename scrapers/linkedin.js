// LinkedIn scraper — uses public job search (no auth required)
import * as cheerio from 'cheerio';
import { isAIJob } from './keywords.js';
import { extractSkills } from './extract-skills.js';

/**
 * Parse a salary text string into a { min, max } object (PLN, monthly).
 * LinkedIn cards show salary ranges like:
 *   "15 000 – 25 000 PLN/miesiąc"
 *   "15,000 - 25,000 PLN/mo"
 *   "$80,000 - $120,000/yr"  (annual — converted to monthly)
 * Returns { min: null, max: null } if nothing parseable is found.
 */
export function parseSalaryText(text) {
  if (!text) return { min: null, max: null };

  const hasTys = /tys\.?/i.test(text);
  const isAnnual = /\/(yr|year|rok|rocznie|annual)/i.test(text);
  const isDaily = /\/(d|day|dzie[ńn]|dnia)/i.test(text);

  // Strip currency symbols, whitespace, unit words (PLN, mies., tys., etc.) and stray dots
  const cleaned = text
    .replace(/\s/g, '')
    .replace(/[zł$€£]/g, '')
    .replace(/[a-zA-ZąćęłńóśźżĄĆĘŁŃÓŚŹŻ]+/g, '')
    .replace(/\./g, '');

  // Try range first: two numbers separated by –, -, or ~
  const rangeMatch = cleaned.match(/([\d,]+)[–\-~]([\d,]+)/);
  if (rangeMatch) {
    const parse = (s) => {
      const parts = s.split(',');
      if (parts.length === 1) return parseFloat(parts[0]);
      if (parts[parts.length - 1].length === 3) return parseFloat(parts.join(''));
      return parseFloat(parts.join('.'));
    };
    let min = parse(rangeMatch[1]);
    let max = parse(rangeMatch[2]);

    if (hasTys) { min *= 1000; max *= 1000; }
    min = Math.round(min);
    max = Math.round(max);
    if (min < 500 && max < 500) { min = Math.round(min * 168); max = Math.round(max * 168); }
    if (isDaily) { min = Math.round(min * 21); max = Math.round(max * 21); }
    if (isAnnual) { min = Math.round(min / 12); max = Math.round(max / 12); }
    return { min, max };
  }

  // Single value: "do 20 000 PLN" or "od 15 000 PLN" — set as min or max only
  const singleMatch = cleaned.match(/([\d,]+)/);
  if (singleMatch) {
    const parse = (s) => {
      const parts = s.split(',');
      if (parts.length === 1) return parseFloat(parts[0]);
      if (parts[parts.length - 1].length === 3) return parseFloat(parts.join(''));
      return parseFloat(parts.join('.'));
    };
    let val = parse(singleMatch[1]);
    if (hasTys) val *= 1000;
    val = Math.round(val);
    if (val < 500) val = Math.round(val * 168);
    if (isDaily) val = Math.round(val * 21);
    if (isAnnual) val = Math.round(val / 12);

    const isDo = /\bdo\b/i.test(text);    // "do" = "up to" → it's the max
    const isOd = /\bod\b/i.test(text);    // "od" = "from" → it's the min
    if (isDo) return { min: null, max: val };
    if (isOd) return { min: val, max: null };
    return { min: val, max: val };        // single number, treat as both
  }

  return { min: null, max: null };
}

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
  return results;
}
