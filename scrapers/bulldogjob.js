// BulldogJob.pl scraper — reads __NEXT_DATA__ JSON embedded by Next.js SSR
// Each listing page embeds props.pageProps.jobs with full structured data,
// including title (position), company.name, salary, technologyTags, and experienceLevel.
// This avoids fragile CSS selectors against hashed Tailwind class names.
import * as cheerio from 'cheerio';
import { isAIJob } from './keywords.js';
import { extractSkills } from './extract-skills.js';

/**
 * Parse salary money string "28 000 - 32 000" → { min, max } in PLN integers.
 * Bulldogjob uses space as thousands separator and " - " as range separator.
 * Returns { min: null, max: null } when string is absent or unparseable.
 */
function parseSalaryMoney(money) {
  if (!money) return { min: null, max: null };
  // Strip all spaces (thousands separator), then split on dash surrounded by optional spaces
  const cleaned = money.replace(/\s/g, '');
  const parts = cleaned.split('-');
  if (parts.length === 2) {
    const min = parseInt(parts[0], 10);
    const max = parseInt(parts[1], 10);
    if (!isNaN(min) && !isNaN(max)) return { min, max };
  }
  if (parts.length === 1) {
    const val = parseInt(parts[0], 10);
    if (!isNaN(val)) return { min: val, max: val };
  }
  return { min: null, max: null };
}

/**
 * Extract the embedded __NEXT_DATA__ JSON from a Bulldogjob listing page.
 * Returns the parsed jobs array from props.pageProps.jobs, or [] on failure.
 */
function extractNextData(html) {
  const marker = '__NEXT_DATA__';
  const markerIdx = html.indexOf(marker);
  if (markerIdx === -1) return [];

  const start = html.indexOf('{', markerIdx);
  if (start === -1) return [];

  // Walk forward to find the matching closing brace
  let depth = 0;
  let end = -1;
  for (let i = start; i < html.length && i < start + 600000; i++) {
    if (html[i] === '{') depth++;
    else if (html[i] === '}') {
      depth--;
      if (depth === 0) { end = i; break; }
    }
  }
  if (end === -1) return [];

  try {
    const data = JSON.parse(html.slice(start, end + 1));
    return data?.props?.pageProps?.jobs || [];
  } catch {
    return [];
  }
}

/**
 * Map Bulldogjob experienceLevel string to normalised value.
 */
function mapExperience(level) {
  switch ((level || '').toLowerCase()) {
    case 'junior':  return 'junior';
    case 'medium':  return 'mid';
    case 'senior':  return 'senior';
    case 'intern':  return 'intern';
    case 'lead':    return 'lead';
    default:        return 'mid';
  }
}

/**
 * Derive primary contract type from boolean flags.
 */
function mapContractType(job) {
  if (job.contractB2b) return 'B2B';
  if (job.contractEmployment) return 'Employment';
  if (job.contractOther) return 'Other';
  return 'B2B';
}

export async function scrape(config = {}) {
  const results = [];
  const seenIds = new Set();
  console.log('[bulldogjob] Fetching offers...');

  const coreUrls = [
    'https://bulldogjob.pl/companies/jobs/s/city,Warszawa/skills,AI,Machine-Learning,Deep-Learning,NLP,LLM',
    'https://bulldogjob.pl/companies/jobs/s/city,Warszawa/skills,Python,Data-Science',
  ];
  if (config.customQuery) {
    const slug = config.customQuery.replace(/\s+/g, '-');
    coreUrls.push(`https://bulldogjob.pl/companies/jobs/s/city,Warszawa/skills,${slug}`);
  }
  for (const kw of (config.searchKeywords || [])) {
    const slug = kw.replace(/\s+/g, '-');
    coreUrls.push(`https://bulldogjob.pl/companies/jobs/s/city,Warszawa/skills,${slug}`);
  }

  const broadUrls = config.wideNet ? [
    'https://bulldogjob.pl/companies/jobs/s/city,Warszawa/skills,Data-Engineering,Analytics,Automation,Robotics'
  ] : [];

  const searchUrls = [...coreUrls, ...broadUrls];
  const coreUrlSet = new Set(coreUrls);

  for (const baseUrl of searchUrls) {
    const isBroadUrl = !coreUrlSet.has(baseUrl);

    for (let page = 1; page <= 5; page++) {
      try {
        const url = page === 1 ? baseUrl : `${baseUrl}?page=${page}`;
        const res = await fetch(url, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            'Accept': 'text/html'
          }
        });

        if (!res.ok) {
          console.log('[bulldogjob] HTTP', res.status, 'for', url);
          break;
        }

        const html = await res.text();
        const jobs = extractNextData(html);

        if (jobs.length === 0) {
          console.log(`[bulldogjob] No jobs in __NEXT_DATA__ on page ${page} of ${baseUrl}`);
          break;
        }

        let newOnPage = 0;
        for (const job of jobs) {
          const id = job.id;
          if (!id || seenIds.has(id)) continue;

          const title = (job.position || '').trim();
          const company = (job.company?.name || '').trim();

          if (!title) continue;

          const aiMatch = isAIJob(title, [], '');
          if (!aiMatch && !isBroadUrl) continue;

          seenIds.add(id);

          // Salary — money is "28 000 - 32 000", null when hidden or absent
          const salaryVisible = job.denominatedSalaryLong && !job.denominatedSalaryLong.hidden;
          const { min: salaryMin, max: salaryMax } = salaryVisible
            ? parseSalaryMoney(job.denominatedSalaryLong.money)
            : { min: null, max: null };

          // Skills from technologyTags
          const tagSkills = (job.technologyTags || []).map(t => ({ name: t, level: null }));
          const skills = tagSkills.length > 0 ? tagSkills : extractSkills(title);

          // Location — city field on card, fall back to Warsaw (our search filter)
          const location = job.city || 'Warsaw';

          // Remote / hybrid
          const remoteOk = job.remote === true || job.environment?.remotePossible === true;
          const type = remoteOk ? 'remote' : 'hybrid';

          const jobEntry = {
            title,
            company: company || 'Unknown',
            location,
            type,
            experience: mapExperience(job.experienceLevel),
            contractType: mapContractType(job),
            salaryMin,
            salaryMax,
            skills,
            description: title,
            url: `https://bulldogjob.pl/companies/jobs/${id}`,
            source: 'bulldogjob',
            postedDate: new Date().toISOString(),
            scrapedAt: new Date().toISOString()
          };

          if (!aiMatch && isBroadUrl) jobEntry._needsClassification = true;
          results.push(jobEntry);
          newOnPage++;
        }

        console.log(`[bulldogjob] Page ${page}: ${newOnPage} new jobs (${jobs.length} total on page)`);

        // Stop paginating if the page returned fewer than 50 results — last page
        if (jobs.length < 50) break;

        if (page < 5) await new Promise(r => setTimeout(r, 1000));
      } catch (err) {
        console.error('[bulldogjob] Error:', err.message);
        break;
      }
    }
  }

  console.log(`[bulldogjob] Found ${results.length} AI jobs`);
  return results;
}
