// Indeed scraper — uses curl subprocess to bypass TLS fingerprinting
import { execSync } from 'child_process';
import { isAIJob } from './keywords.js';

function fetchWithCurl(url) {
  try {
    const html = execSync(
      `curl -s "${url}" ` +
      `-H "User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36" ` +
      `-H "Accept: text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8" ` +
      `-H "Accept-Language: pl-PL,pl;q=0.9,en-US;q=0.8,en;q=0.7" ` +
      `-H "Sec-CH-UA: \\"Chromium\\";v=\\"131\\", \\"Not_A Brand\\";v=\\"24\\"" ` +
      `-H "Sec-CH-UA-Platform: \\"Windows\\"" ` +
      `-H "Sec-Fetch-Dest: document" ` +
      `-H "Sec-Fetch-Mode: navigate" ` +
      `-H "Sec-Fetch-Site: none" ` +
      `-H "Sec-Fetch-User: ?1"`,
      { maxBuffer: 20 * 1024 * 1024, timeout: 30000, encoding: 'utf-8' }
    );
    return html;
  } catch (err) {
    return null;
  }
}

export async function scrape(config = {}) {
  const results = [];
  console.log('[indeed] Fetching offers...');

  const coreQueries = [
    'AI engineer',
    'machine learning',
    'data scientist AI',
    'artificial intelligence',
    'LLM engineer',
    'prompt engineer',
    'NLP',
    'Claude Anthropic'
  ];
  if (config.customQuery) coreQueries.push(config.customQuery);
  // User-specified search keywords from Profile
  for (const kw of (config.searchKeywords || [])) {
    if (!coreQueries.some(q => q.toLowerCase() === kw.toLowerCase())) coreQueries.push(kw);
  }

  // Broader queries — results that fail isAIJob() get flagged for LLM classification
  const broadQueries = config.wideNet ? [
    'data engineer',
    'automation specialist',
    'research scientist',
    'analytics engineer',
    'Python developer',
    'robotics engineer'
  ] : [];

  const queries = [...coreQueries, ...broadQueries];
  const coreQuerySet = new Set(coreQueries.map(q => q.toLowerCase()));

  const PAGES_PER_QUERY = 5;
  const RESULTS_PER_PAGE = 10;

  for (const query of queries) {
    const isBroadQuery = !coreQuerySet.has(query.toLowerCase());
    for (let page = 0; page < PAGES_PER_QUERY; page++) {
      const start = page * RESULTS_PER_PAGE;
      try {
        const url = `https://pl.indeed.com/jobs?q=${encodeURIComponent(query)}&l=Warszawa&sort=date&radius=25&start=${start}`;

        const html = fetchWithCurl(url);
        if (!html) {
          console.log(`[indeed] curl failed for "${query}" page ${page + 1}`);
          break;
        }

        // Extract from mosaic provider data
        const mosaicMatch = html.match(/window\.mosaic\.providerData\["mosaic-provider-jobcards"\]\s*=\s*({.*?});/s);
        if (mosaicMatch) {
          try {
            const mosaicData = JSON.parse(mosaicMatch[1]);
            const jobResults = mosaicData.metaData?.mosaicProviderJobCardsModel?.results || [];

            if (jobResults.length === 0) {
              console.log(`[indeed] No more results for "${query}" at page ${page + 1}, moving on`);
              break;
            }

            for (const job of jobResults) {
              const title = job.displayTitle || job.title || '';
              const company = job.company || '';
              const snippet = job.snippet || '';
              const jobKey = job.jobkey || '';

              const aiMatch = isAIJob(title, snippet);
              if (!aiMatch && !isBroadQuery) continue;
              if (results.some(r => r.jobKey === jobKey)) continue;

              const location = job.formattedLocation || job.jobLocationCity || 'Warsaw';

              const jobEntry = {
                jobKey,
                title,
                company,
                location,
                type: location.toLowerCase().includes('zdaln') || location.toLowerCase().includes('remote') ? 'remote' : 'hybrid',
                experience: 'mid',
                contractType: 'UoP',
                salaryMin: null,
                salaryMax: null,
                skills: [],
                description: snippet,
                url: `https://pl.indeed.com/viewjob?jk=${jobKey}`,
                source: 'indeed',
                postedDate: (() => {
                  if (job.pubDate) {
                    const d = new Date(job.pubDate * 1000);
                    if (d.getFullYear() >= 2024 && d.getFullYear() <= 2030) return d.toISOString();
                  }
                  return new Date().toISOString();
                })(),
                scrapedAt: new Date().toISOString()
              };
              if (!aiMatch && isBroadQuery) jobEntry._needsClassification = true;
              results.push(jobEntry);
            }
          } catch (err) {
            console.error(`[indeed] Error parsing mosaic data:`, err.message);
          }
        } else {
          console.log(`[indeed] No mosaic data for "${query}" page ${page + 1}`);
          break;
        }

        // Delay between pages
        await new Promise(r => setTimeout(r, 2000));
      } catch (err) {
        console.error(`[indeed] Error for "${query}" page ${page + 1}:`, err.message);
      }
    }

    // Delay between queries
    await new Promise(r => setTimeout(r, 2000));
  }

  // Deduplicate
  const unique = [];
  const seen = new Set();
  for (const r of results) {
    const key = r.jobKey || `${r.title}|${r.company}`.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      delete r.jobKey;
      unique.push(r);
    }
  }

  console.log(`[indeed] Found ${unique.length} AI jobs`);
  return unique;
}
