// NoFluffJobs scraper — uses their public API
import * as cheerio from 'cheerio';
import { isAIJob } from './keywords.js';
import { extractSkills } from './extract-skills.js';

const API_URL = 'https://nofluffjobs.com/api/posting';

function mapExperience(seniority) {
  if (!seniority) return 'mid';
  const s = (Array.isArray(seniority) ? seniority[0] : seniority).toLowerCase();
  if (s.includes('junior')) return 'junior';
  if (s.includes('senior') || s.includes('expert')) return 'senior';
  if (s.includes('trainee') || s.includes('intern')) return 'intern';
  return 'mid';
}

function mapWorkType(location) {
  if (!location) return 'hybrid';
  const l = (typeof location === 'string' ? location : JSON.stringify(location)).toLowerCase();
  if (l.includes('remote') || l.includes('fully remote')) return 'remote';
  if (l.includes('hybrid')) return 'hybrid';
  return 'onsite';
}

/**
 * Fetch full posting details from NoFluffJobs detail API.
 * Returns { description, musts, nices, dailyTasks } or null on failure.
 */
async function fetchPostingDetail(postSlug) {
  try {
    const res = await fetch(`${API_URL}/${postSlug}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept': 'application/json'
      },
      signal: AbortSignal.timeout(10000)
    });
    if (!res.ok) return null;
    const detail = await res.json();

    const parts = [];
    // Requirements description (HTML)
    if (detail.requirements?.description) {
      const stripped = detail.requirements.description.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      if (stripped) parts.push(stripped);
    }
    // Daily tasks
    const tasks = detail.specs?.details?.custom || detail.specs?.dailyTasks;
    if (Array.isArray(tasks) && tasks.length > 0) {
      parts.push(tasks.join('. '));
    }
    // Must-have and nice-to-have skill names (for skill extraction)
    const musts = (detail.requirements?.musts || []).map(s => s.value || s.name || '').filter(Boolean);
    const nices = (detail.requirements?.nices || []).map(s => s.value || s.name || '').filter(Boolean);

    return {
      description: parts.join(' ').slice(0, 500) || null,
      musts,
      nices,
      expiresAt: detail.expiresAt || null,
      companySize: detail.company?.size || null
    };
  } catch {
    return null;
  }
}

export async function scrape(config = {}) {
  const results = [];
  const seenIds = new Set();
  const diag = { source_url: null, http_status: null, firecrawl_error_code: null, selector_count: 0 };
  console.log('[nofluffjobs] Fetching offers...');

  try {
    // Try their search API — paginate through up to 10 pages.
    // NOTE: The API currently dumps the full dataset (20k+ records) in a single response
    // regardless of page/limit params. We deduplicate by post ID and stop early when a
    // page returns the full set (> 1000 items) since further pages would be identical.
    for (let page = 1; page <= 10; page++) {
      try {
      const requestUrl = `${API_URL}?page=${page}&limit=100&criteria=city%3Dwarszawa%20category%3Dartificial-intelligence,data`;
      if (diag.source_url == null) diag.source_url = requestUrl;
      const res = await fetch(requestUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          'Accept': 'application/json'
        }
      });

      if (!res.ok) {
        diag.http_status = res.status;
        if (page === 1) {
          console.log('[nofluffjobs] API returned', res.status, '- trying HTML fallback...');
          return await scrapeHTML(diag);
        }
        console.log(`[nofluffjobs] API returned ${res.status} on page ${page} - stopping pagination`);
        break;
      }
      if (diag.http_status == null) diag.http_status = res.status;

      const data = await res.json();
      const postings = data.postings || data.results || data || [];
      const postingsArray = Array.isArray(postings) ? postings : [];
      diag.selector_count += postingsArray.length;

      if (postingsArray.length === 0) {
        console.log(`[nofluffjobs] No more results on page ${page} - stopping pagination`);
        break;
      }

      console.log(`[nofluffjobs] Page ${page}: processing ${postingsArray.length} postings...`);

      let newOnPage = 0;
      for (const post of postingsArray) {
        // Deduplicate by post ID — API may return the same full set on every page
        const postId = post.id || post.url;
        if (postId) {
          if (seenIds.has(postId)) continue;
          seenIds.add(postId);
        }
        newOnPage++;
        const title = post.title || post.name || '';
        const descText = post.description || post.requirements || post.responsibilities || '';
        const apiSkills = (post.tiles?.values || post.mulesoftSkills || post.technology || [])
          .map(s => {
            if (typeof s === 'string') return { name: s, level: null };
            return { name: s.value || s.name || '', level: s.level || null };
          });
        const descSkills = extractSkills(`${title} ${descText}`);
        const apiNames = new Set(apiSkills.map(s => s.name.toLowerCase()));
        const skills = [
          ...apiSkills,
          ...descSkills.filter(s => !apiNames.has(s.name.toLowerCase()))
        ];

        if (!isAIJob(title, skills, descText)) continue;

        // Filter: only Warsaw-based or fully remote jobs
        const places = post.location?.places || [];
        const cities = places.map(p => (p.city || '').toLowerCase());
        const isRemote = post.fullyRemote === true;
        const isWarsaw = cities.some(c => c.includes('warszawa') || c.includes('warsaw'));
        if (!isWarsaw && !isRemote) continue;

        // Fetch detail page to populate description and get real expiry.
        // company.size is absent from the listing API (confirmed); only available in the detail endpoint.
        // _nfjSizeRaw is therefore populated only for thin listings (no description).
        let fullDesc = descText;
        let detailExpiry = null;
        let nfjSizeRaw = null;
        const postSlug = post.url || post.id;
        if (!descText && postSlug) {
          const detail = await fetchPostingDetail(postSlug);
          if (detail) {
            if (detail.description) fullDesc = detail.description;
            detailExpiry = detail.expiresAt;
            nfjSizeRaw = detail.companySize || null;
            // Merge detail skills into the skill set
            const extraText = [...(detail.musts || []), ...(detail.nices || [])].join(' ');
            if (extraText) {
              const detailSkills = extractSkills(`${title} ${fullDesc} ${extraText}`);
              const existingNames = new Set(skills.map(s => s.name.toLowerCase()));
              for (const ds of detailSkills) {
                if (!existingNames.has(ds.name.toLowerCase())) {
                  skills.push(ds);
                  existingNames.add(ds.name.toLowerCase());
                }
              }
            }
          }
          // Delay between detail fetches
          await new Promise(r => setTimeout(r, 500));
        }

        const salary = post.salary;
        const displayCity = isWarsaw ? (places.find(p => (p.city||'').toLowerCase().includes('warszaw'))?.city || 'Warsaw') : 'Remote';
        results.push({
          title,
          company: post.name || post.company?.name || '',
          location: displayCity,
          type: isRemote ? 'remote' : (post.location?.hybridDesc ? 'hybrid' : 'onsite'),
          experience: mapExperience(post.seniority),
          contractType: salary?.type === 'b2b' ? 'B2B' : 'UoP',
          salaryMin: salary?.from || null,
          salaryMax: salary?.to || null,
          skills,
          description: fullDesc,
          url: `https://nofluffjobs.com/job/${postSlug}`,
          source: 'nofluffjobs',
          _nfjSizeRaw: nfjSizeRaw,
          postedDate: (() => {
            const raw = post.posted || post.renewedAt;
            if (!raw) return new Date().toISOString();
            if (typeof raw === 'number') return new Date(raw).toISOString();
            return raw;
          })(),
          expiresAt: detailExpiry || (() => {
            const base = post.renewed || post.posted;
            if (!base) return null;
            const ms = typeof base === 'number' ? base : new Date(base).getTime();
            return Number.isFinite(ms) ? new Date(ms + 30 * 24 * 60 * 60 * 1000).toISOString() : null;
          })(),
          scrapedAt: new Date().toISOString()
        });
      }

      console.log(`[nofluffjobs] Page ${page}: ${newOnPage} new unique postings processed`);

      // If the API returned the full dataset in one shot (> 1000 items), all
      // subsequent pages will be identical — no point paginating further.
      if (postingsArray.length > 1000) {
        console.log('[nofluffjobs] API returned full dataset in one page — stopping pagination');
        break;
      }

      // 1s delay between pages to be polite
      if (page < 10) await new Promise(r => setTimeout(r, 1000));
      } catch (err) {
        console.error(`[nofluffjobs] Error on page ${page}:`, err.message);
        continue;
      }
    }

    console.log(`[nofluffjobs] Found ${results.length} AI jobs`);
  } catch (err) {
    console.error('[nofluffjobs] Error:', err.message);
    return await scrapeHTML(diag);
  }

  if (results.length === 0) results._diag = diag;
  return results;
}

async function scrapeHTML(parentDiag) {
  const results = [];
  const diag = parentDiag || { source_url: null, http_status: null, firecrawl_error_code: null, selector_count: 0 };
  try {
    const fallbackUrl = 'https://nofluffjobs.com/pl/praca-it/ai?criteria=city%3Dwarszawa';
    if (diag.source_url == null) diag.source_url = fallbackUrl;
    const res = await fetch(fallbackUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept': 'text/html'
      }
    });

    if (!res.ok) {
      diag.http_status = res.status;
      console.log('[nofluffjobs] HTML fallback failed:', res.status);
      results._diag = diag;
      return results;
    }
    if (diag.http_status == null) diag.http_status = res.status;

    const html = await res.text();
    const $ = cheerio.load(html);

    // Try to extract job listings from HTML
    const cardSelection = $('a[href*="/job/"], a[href*="/pl/job/"]');
    diag.selector_count += cardSelection.length;
    cardSelection.each((_, el) => {
      const $el = $(el);
      const title = $el.find('h3, .posting-title, .title').text().trim();
      const company = $el.find('.company-name, .posting-company').text().trim();
      const href = $el.attr('href') || '';

      if (title && isAIJob(title, [], '')) {
        const postedDate = new Date().toISOString();
        results.push({
          title,
          company: company || 'Unknown',
          location: 'Warsaw',
          type: 'hybrid',
          experience: 'mid',
          contractType: 'B2B',
          salaryMin: null,
          salaryMax: null,
          skills: extractSkills(title),
          description: title,
          url: href.startsWith('http') ? href : `https://nofluffjobs.com${href}`,
          source: 'nofluffjobs',
          postedDate,
          expiresAt: new Date(new Date(postedDate).getTime() + 30 * 24 * 60 * 60 * 1000).toISOString(),
          scrapedAt: new Date().toISOString()
        });
      }
    });

    console.log(`[nofluffjobs] HTML fallback found ${results.length} AI jobs`);
  } catch (err) {
    console.error('[nofluffjobs] HTML fallback error:', err.message);
  }
  if (results.length === 0) results._diag = diag;
  return results;
}
