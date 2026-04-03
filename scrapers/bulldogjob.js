// BulldogJob.pl scraper — server-rendered HTML
import * as cheerio from 'cheerio';
import { isAIJob } from './keywords.js';

export async function scrape(config = {}) {
  const results = [];
  console.log('[bulldogjob] Fetching offers...');

  const coreUrls = [
    'https://bulldogjob.pl/companies/jobs/s/city,Warszawa/skills,AI,Machine-Learning,Deep-Learning,NLP,LLM',
    'https://bulldogjob.pl/companies/jobs/s/city,Warszawa/skills,Python,Data-Science',
  ];
  if (config.customQuery) {
    const slug = config.customQuery.replace(/\s+/g, '-');
    coreUrls.push(`https://bulldogjob.pl/companies/jobs/s/city,Warszawa/skills,${slug}`);
  }
  // User-specified search keywords from Profile
  for (const kw of (config.searchKeywords || [])) {
    const slug = kw.replace(/\s+/g, '-');
    coreUrls.push(`https://bulldogjob.pl/companies/jobs/s/city,Warszawa/skills,${slug}`);
  }

  // Broader skill URLs — results that fail isAIJob() get flagged for LLM classification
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
        const $ = cheerio.load(html);

        // BulldogJob uses job cards with links
        const jobCards = $('a[href*="/companies/jobs/"]');
        if (jobCards.length === 0) {
          console.log(`[bulldogjob] No job cards on page ${page}, moving to next URL`);
          break;
        }

        jobCards.each((_, el) => {
          const $el = $(el);
          const href = $el.attr('href') || '';

          // Skip non-job links
          if (href.includes('/s/') || href === url) return;

          const title = $el.find('h3, .job-title, [class*="title"]').first().text().trim()
            || $el.find('strong').first().text().trim();
          const company = $el.find('.company-name, [class*="company"]').first().text().trim();
          const skills = [];
          $el.find('.badge, .tag, .skill, [class*="skill"], [class*="tech"]').each((_, s) => {
            const skill = $(s).text().trim();
            if (skill && skill.length < 30) skills.push({ name: skill, level: null });
          });

          if (!title) return;
          const aiMatch = isAIJob(title, skills, '');
          if (!aiMatch && !isBroadUrl) return;
          if (results.some(r => r.title === title && r.company === company)) return;

          const jobEntry = {
            title,
            company: company || 'Unknown',
            location: 'Warsaw',
            type: 'hybrid',
            experience: 'mid',
            contractType: 'B2B',
            salaryMin: null,
            salaryMax: null,
            skills,
            description: title,
            url: href.startsWith('http') ? href : `https://bulldogjob.pl${href}`,
            source: 'bulldogjob',
            postedDate: new Date().toISOString(),
            scrapedAt: new Date().toISOString()
          };
          if (!aiMatch && isBroadUrl) jobEntry._needsClassification = true;
          results.push(jobEntry);
        });

        // Also try JSON-LD
        $('script[type="application/ld+json"]').each((_, el) => {
          try {
            const data = JSON.parse($(el).html());
            const items = data['@graph'] || (Array.isArray(data) ? data : [data]);
            for (const item of items) {
              if (item['@type'] !== 'JobPosting') continue;
              const title = item.title || '';
              const company = item.hiringOrganization?.name || '';
              if (results.some(r => r.title === title && r.company === company)) continue;
              const aiMatchLd = isAIJob(title, [], item.description || '');
              if (!aiMatchLd && !isBroadUrl) continue;

              const ldEntry = {
                title,
                company,
                location: item.jobLocation?.address?.addressLocality || 'Warsaw',
                type: 'hybrid',
                experience: 'mid',
                contractType: 'B2B',
                salaryMin: item.baseSalary?.value?.minValue || null,
                salaryMax: item.baseSalary?.value?.maxValue || null,
                skills: [],
                description: (item.description || '').replace(/<[^>]+>/g, '').slice(0, 500),
                url: item.url || href,
                source: 'bulldogjob',
                expiresAt: item.validThrough || null,
                postedDate: item.datePosted || new Date().toISOString(),
                scrapedAt: new Date().toISOString()
              };
              if (!aiMatchLd && isBroadUrl) ldEntry._needsClassification = true;
              results.push(ldEntry);
            }
          } catch { /* ignore */ }
        });

        // Delay 1s between pages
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
