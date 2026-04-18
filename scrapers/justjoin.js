// JustJoin.it scraper — uses their public API
import { isAIJob } from './keywords.js';
import { extractSkills } from './extract-skills.js';

const API_URL = 'https://api.justjoin.it/v2/user-panel/offers';

function mapExperience(levels) {
  if (!levels || levels.length === 0) return 'mid';
  const l = levels[0].toLowerCase();
  if (l.includes('junior') || l.includes('jun')) return 'junior';
  if (l.includes('senior') || l.includes('sen')) return 'senior';
  if (l.includes('intern') || l.includes('trainee')) return 'intern';
  return 'mid';
}

function mapWorkType(workplace) {
  if (!workplace) return 'hybrid';
  const w = workplace.toLowerCase();
  if (w.includes('remote')) return 'remote';
  if (w.includes('office') || w.includes('onsite') || w.includes('stationary')) return 'onsite';
  return 'hybrid';
}

export async function scrape(config = {}) {
  const results = [];
  const diag = { source_url: null, http_status: null, firecrawl_error_code: null, selector_count: 0 };
  console.log('[justjoin.it] Fetching offers...');

  // Core slug + broader slugs when wideNet is enabled
  const slugPasses = [{ slug: 'ai', broad: false }];
  if (config.wideNet) slugPasses.push({ slug: 'data', broad: true });

  try {
    for (const { slug: categorySlug, broad: isBroadPass } of slugPasses) {
    for (let page = 1; page <= 10; page++) {
      try {
      // Try the v2 API with query params for Warsaw + category
      const params = new URLSearchParams({
        slug: categorySlug,
        city: 'warszawa',
        page: String(page),
        sortBy: 'published',
        orderBy: 'DESC',
        perPage: '100'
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
        if (page === 1 && !isBroadPass) {
          // Fallback: try the older v1 API (only for core AI slug)
          console.log('[justjoin.it] v2 API returned', res.status, '- trying fallback...');
          return await scrapeFallback(diag);
        }
        console.log(`[justjoin.it] [${categorySlug}] Page ${page} returned ${res.status}, stopping pagination.`);
        break;
      }
      if (diag.http_status == null) diag.http_status = res.status;

      const data = await res.json();
      const offers = data.data || data.offers || data || [];
      const offerList = Array.isArray(offers) ? offers : [];
      diag.selector_count += offerList.length;

      if (offerList.length === 0) {
        console.log(`[justjoin.it] Page ${page} returned 0 offers, stopping pagination.`);
        break;
      }

      for (const offer of offerList) {
        const title = offer.title || '';
        const LANG_CODES = { pl: 'Polish', en: 'English', de: 'German', fr: 'French', es: 'Spanish', uk: 'Ukrainian', ru: 'Russian', it: 'Italian', nl: 'Dutch' };
        const requiredSkills = (offer.requiredSkills || []).map(s =>
          typeof s === 'string' ? { name: s, level: null } : { name: s.name, level: s.level || null }
        );
        const niceSkills = (offer.niceToHaveSkills || []).map(s =>
          typeof s === 'string' ? { name: s, level: 'nice to have' } : { name: s.name, level: 'nice to have' }
        );
        const apiSkills = [...requiredSkills, ...niceSkills];
        // Append language requirements as skills with CEFR levels
        for (const lang of (offer.languages || [])) {
          const name = LANG_CODES[lang.code] || lang.name || lang.code;
          if (name) apiSkills.push({ name, level: (lang.level || '').toUpperCase() || null });
        }
        const desc = offer.body || offer.description || '';
        // Supplement with description-based extraction when API skills are sparse
        const descSkills = extractSkills(`${title} ${desc}`);
        const apiNames = new Set(apiSkills.map(s => s.name.toLowerCase()));
        const skills = [
          ...apiSkills,
          ...descSkills.filter(s => !apiNames.has(s.name.toLowerCase()))
        ];

        const aiMatch = isAIJob(title, skills, desc);
        if (!aiMatch && !isBroadPass) continue;

        const salary = offer.employmentTypes?.[0]?.fromPln || offer.employmentTypes?.[0]?.from;
        const salaryMax = offer.employmentTypes?.[0]?.toPln || offer.employmentTypes?.[0]?.to;

        const jobEntry = {
          title,
          company: offer.companyName || offer.company_name || '',
          location: offer.city || 'Warsaw',
          type: mapWorkType(offer.workplaceType || offer.workplace_type),
          experience: mapExperience(offer.experienceLevel ? [offer.experienceLevel] : offer.experience_level ? [offer.experience_level] : []),
          contractType: offer.employmentTypes?.[0]?.type === 'b2b' ? 'B2B' : 'UoP',
          salaryMin: salary || null,
          salaryMax: salaryMax || null,
          skills,
          description: desc,
          url: `https://justjoin.it/offers/${offer.slug || offer.id}`,
          source: 'justjoin.it',
          postedDate: offer.publishedAt || offer.published_at || new Date().toISOString(),
          // justjoin.it v2 API exposes real portal-published expiry as `expiredAt`.
          // Fallback: `publishedAt + 30d` — matches the typical listing window.
          expiresAt: offer.expiredAt
            || (offer.publishedAt ? new Date(new Date(offer.publishedAt).getTime() + 30 * 24 * 60 * 60 * 1000).toISOString() : null),
          scrapedAt: new Date().toISOString()
        };
        if (!aiMatch && isBroadPass) jobEntry._needsClassification = true;
        results.push(jobEntry);
      }

      console.log(`[justjoin.it] [${categorySlug}] Page ${page}: ${offerList.length} offers fetched, ${results.length} jobs so far`);

      // Stop if we've reached the last page
      if (data.meta?.lastPage && page >= data.meta.lastPage) {
        console.log(`[justjoin.it] Reached last page (${data.meta.lastPage}).`);
        break;
      }

      // Delay between pages to be polite
      if (page < 10) {
        await new Promise(r => setTimeout(r, 1000));
      }
      } catch (err) {
        console.error(`[justjoin.it] Error on page ${page} for slug "${categorySlug}":`, err.message);
        continue;
      }
    }
    } // end slugPasses loop

    console.log(`[justjoin.it] Found ${results.length} AI jobs total`);
  } catch (err) {
    console.error('[justjoin.it] Error:', err.message);
    return await scrapeFallback(diag);
  }

  if (results.length === 0) results._diag = diag;
  return results;
}

async function scrapeFallback(parentDiag) {
  const results = [];
  const diag = parentDiag || { source_url: null, http_status: null, firecrawl_error_code: null, selector_count: 0 };
  try {
    // Older API endpoint
    const fallbackUrl = 'https://justjoin.it/api/offers';
    if (diag.source_url == null) diag.source_url = fallbackUrl;
    const res = await fetch(fallbackUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept': 'application/json'
      }
    });

    if (!res.ok) {
      diag.http_status = res.status;
      console.log('[justjoin.it] Fallback API also failed:', res.status);
      results._diag = diag;
      return results;
    }
    if (diag.http_status == null) diag.http_status = res.status;

    const offers = await res.json();
    if (Array.isArray(offers)) diag.selector_count += offers.length;

    for (const offer of offers) {
      const title = offer.title || '';
      const city = (offer.city || '').toLowerCase();
      if (!city.includes('warszawa') && !city.includes('warsaw') && offer.workplace_type !== 'remote') continue;

      const LANG_CODES2 = { pl: 'Polish', en: 'English', de: 'German', fr: 'French', es: 'Spanish', uk: 'Ukrainian', ru: 'Russian' };
      const apiSkills2 = (offer.skills || offer.requiredSkills || []).map(s =>
        typeof s === 'string' ? { name: s, level: null } : { name: s.name, level: s.level || null }
      );
      for (const lang of (offer.languages || [])) {
        const name = LANG_CODES2[lang.code] || lang.name || lang.code;
        if (name) apiSkills2.push({ name, level: (lang.level || '').toUpperCase() || null });
      }
      const desc = offer.body || '';
      const descSkills2 = extractSkills(`${title} ${desc}`);
      const apiNames2 = new Set(apiSkills2.map(s => s.name.toLowerCase()));
      const skills = [
        ...apiSkills2,
        ...descSkills2.filter(s => !apiNames2.has(s.name.toLowerCase()))
      ];

      if (!isAIJob(title, skills, desc)) continue;

      const emp = offer.employment_types?.[0];
      results.push({
        title,
        company: offer.company_name || '',
        location: offer.city || 'Warsaw',
        type: mapWorkType(offer.workplace_type),
        experience: mapExperience(offer.experience_level ? [offer.experience_level] : []),
        contractType: emp?.type === 'b2b' ? 'B2B' : 'UoP',
        salaryMin: emp?.salary?.from || null,
        salaryMax: emp?.salary?.to || null,
        skills,
        description: desc,
        url: `https://justjoin.it/offers/${offer.id}`,
        source: 'justjoin.it',
        postedDate: offer.published_at || new Date().toISOString(),
        expiresAt: offer.expired_at || offer.expires_at
          || (offer.published_at ? new Date(new Date(offer.published_at).getTime() + 30 * 24 * 60 * 60 * 1000).toISOString() : null),
        scrapedAt: new Date().toISOString()
      });
    }

    console.log(`[justjoin.it] Fallback found ${results.length} AI jobs`);
  } catch (err) {
    console.error('[justjoin.it] Fallback error:', err.message);
  }
  if (results.length === 0) results._diag = diag;
  return results;
}
