// BulldogJob.pl scraper — uses Firecrawl for page fetching, parses __NEXT_DATA__ JSON
import { fetchPage } from './firecrawl-client.js';
import { isAIJob } from './keywords.js';
import { extractSkills } from './extract-skills.js';

/**
 * Parse salary money string "28 000 - 32 000" → { min, max } in PLN integers.
 */
function parseSalaryMoney(money) {
  if (!money) return { min: null, max: null };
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
 * Extract the raw __NEXT_DATA__ pageProps from a Bulldogjob page.
 */
function extractPageProps(html) {
  const marker = '__NEXT_DATA__';
  const markerIdx = html.indexOf(marker);
  if (markerIdx === -1) return null;

  const start = html.indexOf('{', markerIdx);
  if (start === -1) return null;

  let depth = 0;
  let end = -1;
  for (let i = start; i < html.length && i < start + 600000; i++) {
    if (html[i] === '{') depth++;
    else if (html[i] === '}') {
      depth--;
      if (depth === 0) { end = i; break; }
    }
  }
  if (end === -1) return null;

  try {
    const data = JSON.parse(html.slice(start, end + 1));
    return data?.props?.pageProps || null;
  } catch {
    return null;
  }
}

/**
 * Extract jobs array from a listing page's __NEXT_DATA__.
 */
function extractNextData(html) {
  const pageProps = extractPageProps(html);
  return pageProps?.jobs || [];
}

/**
 * Fetch a single job's detail page and extract description + extra skills.
 * Returns { description, extraSkills } or null on failure.
 */
async function fetchJobDetail(jobUrl) {
  try {
    const html = await fetchPage(jobUrl, { waitFor: 2000, timeout: 20000 });
    if (!html) return null;

    const pageProps = extractPageProps(html);
    if (!pageProps) return null;

    // Detail page may store the offer under various keys
    const offer = pageProps.offer || pageProps.job || pageProps;

    // Build description from available fields
    const parts = [];
    for (const key of ['description', 'body', 'content', 'responsibilities', 'requirements', 'aboutProject']) {
      const val = offer[key];
      if (typeof val === 'string' && val.trim()) {
        // Strip HTML tags if present
        parts.push(val.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
      }
    }
    // Also check nested sections array (common in Bulldogjob detail pages)
    if (Array.isArray(offer.sections)) {
      for (const section of offer.sections) {
        const text = section.body || section.content || section.description || '';
        if (typeof text === 'string' && text.trim()) {
          parts.push(text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
        }
      }
    }

    const description = parts.join(' ').slice(0, 1000) || null;

    // Collect extra skill names from detail page
    const extraSkillNames = [];
    // Technology tags (may have more than listing)
    for (const t of (offer.technologyTags || [])) {
      if (typeof t === 'string') extraSkillNames.push(t);
    }
    // Requirements / must-haves
    for (const key of ['mustHave', 'requirements', 'niceToHave']) {
      const arr = offer[key];
      if (Array.isArray(arr)) {
        for (const item of arr) {
          const name = typeof item === 'string' ? item : (item?.name || item?.value || '');
          if (name) extraSkillNames.push(name);
        }
      }
    }

    return { description, extraSkillNames };
  } catch (err) {
    console.log(`[bulldogjob] Detail fetch failed for ${jobUrl}: ${err.message}`);
    return null;
  }
}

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

function mapContractType(job) {
  if (job.contractB2b) return 'B2B';
  if (job.contractEmployment) return 'Employment';
  if (job.contractOther) return 'Other';
  return 'B2B';
}

export async function scrape(config = {}) {
  const results = [];
  const seenIds = new Set();
  const diag = { source_url: null, http_status: null, firecrawl_error_code: null, selector_count: 0 };
  console.log('[bulldogjob] Fetching offers via Firecrawl...');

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
        if (diag.source_url == null) diag.source_url = url;

        const html = await fetchPage(url, { waitFor: 2000, timeout: 25000 });
        if (!html) {
          console.log(`[bulldogjob] Page load failed for page ${page} of ${baseUrl}`);
          break;
        }

        const jobs = extractNextData(html);
        diag.selector_count += jobs.length;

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

          const salaryVisible = job.denominatedSalaryLong && !job.denominatedSalaryLong.hidden;
          const { min: salaryMin, max: salaryMax } = salaryVisible
            ? parseSalaryMoney(job.denominatedSalaryLong.money)
            : { min: null, max: null };

          const tagSkills = (job.technologyTags || []).map(t => ({ name: t, level: null }));
          const skills = tagSkills.length > 0 ? tagSkills : extractSkills(title);

          const location = job.city || 'Warsaw';
          const remoteOk = job.remote === true || job.environment?.remotePossible === true;
          const type = remoteOk ? 'remote' : 'hybrid';

          const postedDate = new Date().toISOString();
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
            postedDate,
            expiresAt: new Date(new Date(postedDate).getTime() + 30 * 24 * 60 * 60 * 1000).toISOString(),
            scrapedAt: new Date().toISOString()
          };

          if (!aiMatch && isBroadUrl) jobEntry._needsClassification = true;
          results.push(jobEntry);
          newOnPage++;
        }

        console.log(`[bulldogjob] Page ${page}: ${newOnPage} new jobs (${jobs.length} total on page)`);

        if (jobs.length < 50) break;
        if (page < 5) await new Promise(r => setTimeout(r, 1000));
      } catch (err) {
        if (err.firecrawlCode && diag.firecrawl_error_code == null) diag.firecrawl_error_code = err.firecrawlCode;
        console.error('[bulldogjob] Error:', err.message);
        break;
      }
    }
  }

  // Enrich jobs that have no real description by fetching detail pages
  const thinJobs = results.filter(j => j.description === j.title);
  const toEnrich = thinJobs.slice(0, 50);
  if (toEnrich.length > 0) {
    console.log(`[bulldogjob] Enriching ${toEnrich.length} jobs from detail pages...`);
    let enriched = 0;
    for (const job of toEnrich) {
      const detail = await fetchJobDetail(job.url);
      if (detail) {
        if (detail.description) {
          job.description = detail.description;
          enriched++;
        }
        // Merge extra skills
        if (detail.extraSkillNames.length > 0) {
          const fullText = `${job.title} ${detail.description || ''} ${detail.extraSkillNames.join(' ')}`;
          const detailSkills = extractSkills(fullText);
          const existingNames = new Set(job.skills.map(s => s.name.toLowerCase()));
          for (const ds of detailSkills) {
            if (!existingNames.has(ds.name.toLowerCase())) {
              job.skills.push(ds);
              existingNames.add(ds.name.toLowerCase());
            }
          }
        }
      }
      // Polite delay between requests
      await new Promise(r => setTimeout(r, 500 + Math.random() * 500));
    }
    console.log(`[bulldogjob] Enriched ${enriched}/${toEnrich.length} jobs with descriptions`);
  }

  console.log(`[bulldogjob] Found ${results.length} AI jobs`);
  if (results.length === 0) results._diag = diag;
  return results;
}

export { parseSalaryMoney };
