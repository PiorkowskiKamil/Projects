// Pracuj.pl scraper — uses Firecrawl for page fetching (handles Cloudflare)
import { fetchPage } from './firecrawl-client.js';
import { isAIJob } from './keywords.js';
import { extractSkills } from './extract-skills.js';

function mapExperience(levels) {
  if (!levels || levels.length === 0) return 'mid';
  const l = levels[0].toLowerCase();
  if (l.includes('junior') || l.includes('początkujący') || l.includes('asystent')) return 'junior';
  if (l.includes('senior') || l.includes('starszy') || l.includes('kierownik') || l.includes('ekspert')) return 'senior';
  if (l.includes('staż') || l.includes('praktyk') || l.includes('intern')) return 'intern';
  return 'mid';
}

function mapWorkType(modes) {
  if (!modes || modes.length === 0) return 'hybrid';
  const m = modes[0].toLowerCase();
  if (m.includes('zdaln') || m.includes('remote')) return 'remote';
  if (m.includes('hybryd') || m.includes('hybrid')) return 'hybrid';
  return 'onsite';
}

function parseSalary(salaryText) {
  if (!salaryText) return { min: null, max: null };

  // Detect "tys." (Polish abbreviation for thousands) before stripping
  const hasTys = /tys\.?/i.test(salaryText);
  const isAnnual = /\/(yr|year|rok|rocznie|annual)/i.test(salaryText);
  const isHourly = /\/(h|hr|hour|godz)/i.test(salaryText);
  const isDaily = /\/(d|day|dzie[ńn]|dnia)/i.test(salaryText);

  // Strip whitespace first, then remove unit words (tys., PLN, zł, etc.) and stray dots
  // but keep digits, commas (decimal/thousands sep), and range separators (–-~)
  const cleaned = salaryText
    .replace(/\s/g, '')
    .replace(/tys\.?/gi, 'tys')   // normalise "tys." → "tys" before word-strip
    .replace(/[a-zA-ZąćęłńóśźżĄĆĘŁŃÓŚŹŻ]+/g, '') // strip all letters (PLN, zł, tys, h, rok…)
    .replace(/\./g, '');           // remove stray dots left after word-strip

  function parsePolishNumber(str) {
    const parts = str.split(',');
    if (parts.length === 1) return parseFloat(parts[0]);
    if (parts[parts.length - 1].length === 3 && parts.length <= 3) {
      return parseFloat(parts.join(''));
    }
    return parseFloat(parts.join('.'));
  }

  // --- Range match (two numbers separated by –, -, or ~) ---
  const rangeMatch = cleaned.match(/([\d,]+)[–\-~]([\d,]+)/);
  if (rangeMatch) {
    let min = parsePolishNumber(rangeMatch[1]);
    let max = parsePolishNumber(rangeMatch[2]);

    if (hasTys) {
      min = Math.round(min * 1000);
      max = Math.round(max * 1000);
    } else {
      min = Math.round(min);
      max = Math.round(max);
    }

    if (isHourly || (min < 500 && max < 500)) {
      min = Math.round(min * 168);
      max = Math.round(max * 168);
    }
    if (isDaily) { min = Math.round(min * 21); max = Math.round(max * 21); }
    if (isAnnual) { min = Math.round(min / 12); max = Math.round(max / 12); }
    return { min, max };
  }

  // --- Single-value match ---
  const singleMatch = cleaned.match(/([\d,]+)/);
  if (singleMatch) {
    let val = parsePolishNumber(singleMatch[1]);
    if (hasTys) val *= 1000;
    val = Math.round(val);
    if (isHourly || val < 500) val = Math.round(val * 168);
    if (isDaily) val = Math.round(val * 21);
    if (isAnnual) val = Math.round(val / 12);

    const isDo = /\bdo\b/i.test(salaryText);
    const isOd = /\bod\b/i.test(salaryText);
    if (isDo) return { min: null, max: val };
    if (isOd) return { min: val, max: null };
    return { min: val, max: val };
  }

  return { min: null, max: null };
}

export async function scrape(config = {}) {
  const results = [];
  console.log('[pracuj.pl] Fetching offers via Firecrawl...');

  const coreQueries = [
    'artificial intelligence',
    'machine learning',
    'AI engineer',
    'data scientist',
    'LLM',
    'prompt engineer',
    'deep learning',
    'NLP',
    'computer vision',
    'Claude Anthropic',
    'generative AI',
    'MLOps',
    'AI support',
    'AI operations'
  ];
  if (config.customQuery) coreQueries.push(config.customQuery);
  for (const kw of (config.searchKeywords || [])) {
    if (!coreQueries.some(q => q.toLowerCase() === kw.toLowerCase())) coreQueries.push(kw);
  }

  const broadQueries = config.wideNet ? [
    'data engineer',
    'automation engineer',
    'research scientist',
    'predictive analytics',
    'Python developer',
    'robotics engineer'
  ] : [];

  const queries = [...coreQueries, ...broadQueries];

  const PAGES_PER_QUERY = 5;
  const coreQuerySet = new Set(coreQueries.map(q => q.toLowerCase()));

  for (const query of queries) {
    const isBroadQuery = !coreQuerySet.has(query.toLowerCase());
    for (let pageNum = 1; pageNum <= PAGES_PER_QUERY; pageNum++) {
      try {
        const encodedQuery = encodeURIComponent(query);
        const url = `https://www.pracuj.pl/praca/${encodedQuery};kw/warszawa;wp?rd=30&pn=${pageNum}`;

        const html = await fetchPage(url, { waitFor: 3000, timeout: 30000 });

        if (!html) {
          console.log(`[pracuj.pl] Page load failed for "${query}" page ${pageNum}`);
          break;
        }

        // Extract __NEXT_DATA__
        const nextDataMatch = html.match(/<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/s);
        if (!nextDataMatch) {
          console.log(`[pracuj.pl] No __NEXT_DATA__ for "${query}" page ${pageNum}`);
          break;
        }

        const nextData = JSON.parse(nextDataMatch[1]);
        const queriesData = nextData.props?.pageProps?.dehydratedState?.queries || [];

        let pageJobCount = 0;
        for (const q of queriesData) {
          const offers = q.state?.data?.groupedOffers;
          if (!offers || !Array.isArray(offers)) continue;
          pageJobCount += offers.length;

          for (const offer of offers) {
            const title = offer.jobTitle || '';
            const company = offer.companyName || '';
            const desc = offer.jobDescription || '';

            const aiMatch = isAIJob(title, desc);
            if (!aiMatch && !isBroadQuery) continue;
            if (results.some(r => r.groupId === offer.groupId)) continue;

            const salaryText = offer.salaryDisplayText
              || offer.offers?.find(o => o.salaryDisplayText)?.salaryDisplayText
              || offer.offers?.find(o => o.salary)?.salary
              || '';
            const salary = parseSalary(salaryText);
            const offerUrl = offer.offers?.[0]?.offerAbsoluteUri || '';
            const workplace = offer.offers?.[0]?.displayWorkplace || 'Warsaw';

            const techTags = (offer.technologies || offer.expectedTechnologies || []).join(' ');
            const skillText = `${title} ${desc} ${techTags}`;

            const jobEntry = {
              groupId: offer.groupId,
              title,
              company,
              location: workplace,
              type: mapWorkType(offer.workModes),
              experience: mapExperience(offer.positionLevels),
              contractType: (offer.typesOfContract || []).some(t => t.toLowerCase().includes('b2b')) ? 'B2B' : 'UoP',
              salaryMin: salary.min,
              salaryMax: salary.max,
              skills: extractSkills(skillText),
              description: desc.slice(0, 500),
              url: offerUrl || 'https://www.pracuj.pl',
              source: 'pracuj.pl',
              postedDate: offer.lastPublicated || new Date().toISOString(),
              expiresAt: offer.expirationDate || offer.offerValidUntil || offer.offers?.[0]?.offerValidUntil || null,
              scrapedAt: new Date().toISOString()
            };
            if (!aiMatch && isBroadQuery) jobEntry._needsClassification = true;
            results.push(jobEntry);
          }
        }

        if (pageJobCount === 0) {
          console.log(`[pracuj.pl] No more results for "${query}" at page ${pageNum}`);
          break;
        }

        console.log(`[pracuj.pl] "${query}" page ${pageNum}: ${pageJobCount} offers`);
        await new Promise(r => setTimeout(r, 1500));
      } catch (err) {
        console.error(`[pracuj.pl] Error for "${query}" page ${pageNum}:`, err.message);
        break;
      }
    }
    await new Promise(r => setTimeout(r, 2000));
  }

  // Deduplicate
  const unique = [];
  const seen = new Set();
  for (const r of results) {
    const key = r.groupId || `${r.title}|${r.company}`.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      delete r.groupId;
      unique.push(r);
    }
  }

  console.log(`[pracuj.pl] Found ${unique.length} AI jobs`);
  return unique;
}

// ── Exports for testing ──────────────────────────────────────
export { parseSalary };
