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

export async function scrape(config = {}) {
  const results = [];
  const seenIds = new Set();
  console.log('[nofluffjobs] Fetching offers...');

  try {
    // Try their search API — paginate through up to 10 pages.
    // NOTE: The API currently dumps the full dataset (20k+ records) in a single response
    // regardless of page/limit params. We deduplicate by post ID and stop early when a
    // page returns the full set (> 1000 items) since further pages would be identical.
    for (let page = 1; page <= 10; page++) {
      try {
      const res = await fetch(`${API_URL}?page=${page}&limit=100&criteria=city%3Dwarszawa%20category%3Dartificial-intelligence,data`, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          'Accept': 'application/json'
        }
      });

      if (!res.ok) {
        if (page === 1) {
          console.log('[nofluffjobs] API returned', res.status, '- trying HTML fallback...');
          return await scrapeHTML();
        }
        console.log(`[nofluffjobs] API returned ${res.status} on page ${page} - stopping pagination`);
        break;
      }

      const data = await res.json();
      const postings = data.postings || data.results || data || [];
      const postingsArray = Array.isArray(postings) ? postings : [];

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
          description: descText,
          url: `https://nofluffjobs.com/job/${post.url || post.id}`,
          source: 'nofluffjobs',
          postedDate: (() => {
            const raw = post.posted || post.renewedAt;
            if (!raw) return new Date().toISOString();
            if (typeof raw === 'number') return new Date(raw).toISOString();
            return raw;
          })(),
          // nofluffjobs API has no portal-published expiry field (only `posted`
          // and `renewed` numeric timestamps). Synthesize from the most recent
          // publish/renew + 30d — matches the typical listing window for the
          // portal and mirrors the synthetic approach used in the HTML fallback.
          expiresAt: (() => {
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
    return await scrapeHTML();
  }

  return results;
}

async function scrapeHTML() {
  const results = [];
  try {
    const res = await fetch('https://nofluffjobs.com/pl/praca-it/ai?criteria=city%3Dwarszawa', {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept': 'text/html'
      }
    });

    if (!res.ok) {
      console.log('[nofluffjobs] HTML fallback failed:', res.status);
      return results;
    }

    const html = await res.text();
    const $ = cheerio.load(html);

    // Try to extract job listings from HTML
    $('a[href*="/job/"], a[href*="/pl/job/"]').each((_, el) => {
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
  return results;
}
