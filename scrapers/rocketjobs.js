// RocketJobs scraper — uses api.rocketjobs.pl (same parent as JustJoin.it)
// Note: Unlike JustJoin, the RocketJobs API ignores slug/search params —
// we must fetch all Warsaw jobs and filter client-side with isAIJob().
import { isAIJob } from './keywords.js';
import { extractSkills } from './extract-skills.js';

const API_URL = 'https://api.rocketjobs.pl/v2/user-panel/offers';

function mapExperience(level) {
  if (!level) return 'mid';
  const l = level.toLowerCase();
  if (l.includes('junior')) return 'junior';
  if (l.includes('senior')) return 'senior';
  if (l.includes('intern') || l.includes('trainee')) return 'intern';
  return 'mid';
}

export async function scrape(config = {}) {
  const results = [];
  const diag = { source_url: null, http_status: null, firecrawl_error_code: null, selector_count: 0 };
  console.log('[rocketjobs] Fetching offers...');

  // RocketJobs API doesn't support slug/search filtering (tested 2026-03-31).
  // Fetch more pages to increase coverage — 30 pages × 100 = 3000 listings.
  const pagesToFetch = 30;

  for (let page = 1; page <= pagesToFetch; page++) {
    try {
      const params = new URLSearchParams({
        city: 'warszawa',
        page: String(page),
        perPage: '100',
        sortBy: 'published',
        orderBy: 'DESC'
      });

      const requestUrl = `${API_URL}?${params}`;
      if (diag.source_url == null) diag.source_url = requestUrl;
      const res = await fetch(requestUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          'Accept': 'application/json',
          'Version': '2'
        }
      });

      if (!res.ok) {
        diag.http_status = res.status;
        console.log(`[rocketjobs] HTTP ${res.status} on page ${page}`);
        break;
      }
      if (diag.http_status == null) diag.http_status = res.status;

      const data = await res.json();
      const offers = data.data || [];
      diag.selector_count += offers.length;

      if (offers.length === 0) break;

      for (const offer of offers) {
        const title = offer.title || '';
        const apiSkills = [
          ...(offer.requiredSkills || []).map(s =>
            typeof s === 'string' ? { name: s, level: null } : { name: s.name, level: s.level || null }
          ),
          ...(offer.niceToHaveSkills || []).map(s =>
            typeof s === 'string' ? { name: s, level: 'nice to have' } : { name: s.name, level: 'nice to have' }
          )
        ];
        // Supplement with description-based extraction if API skills are sparse
        const descText = offer.body || offer.description || '';
        const descSkills = extractSkills(descText);
        const apiNames = new Set(apiSkills.map(s => s.name.toLowerCase()));
        const skills = [
          ...apiSkills,
          ...descSkills.filter(s => !apiNames.has(s.name.toLowerCase()))
        ];

        if (!isAIJob(title, skills, descText)) continue;

        const emp = offer.employmentTypes?.[0];
        const salary = emp?.fromPln || emp?.from || null;
        const salaryMax = emp?.toPln || emp?.to || null;

        results.push({
          title,
          company: offer.companyName || '',
          location: offer.city || 'Warsaw',
          type: (offer.workplaceType || '').toLowerCase().includes('remote') ? 'remote'
            : (offer.workplaceType || '').toLowerCase().includes('hybrid') ? 'hybrid' : 'onsite',
          experience: mapExperience(offer.experienceLevel),
          contractType: emp?.type === 'b2b' ? 'B2B' : 'UoP',
          salaryMin: salary,
          salaryMax: salaryMax,
          skills,
          description: descText,
          url: `https://rocketjobs.pl/oferta-pracy/${offer.slug}`,
          source: 'rocketjobs',
          postedDate: offer.publishedAt || new Date().toISOString(),
          // rocketjobs (same v2 API as justjoin.it) exposes real expiry as `expiredAt`.
          // Fallback: `publishedAt + 30d`.
          expiresAt: offer.expiredAt
            || (offer.publishedAt ? new Date(new Date(offer.publishedAt).getTime() + 30 * 24 * 60 * 60 * 1000).toISOString() : null),
          scrapedAt: new Date().toISOString()
        });
      }

      // Check if there are more pages
      const totalPages = data.meta?.lastPage || 1;
      if (page >= totalPages) break;

      // Delay between pages to avoid rate limiting
      await new Promise(r => setTimeout(r, 1000));
    } catch (err) {
      console.error(`[rocketjobs] Error on page ${page}:`, err.message);
      break;
    }
  }

  console.log(`[rocketjobs] Found ${results.length} AI jobs`);
  if (results.length === 0) results._diag = diag;
  return results;
}
