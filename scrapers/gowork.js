// GoWork.pl company rating scraper — Puppeteer-based
// Uses headless Chrome to search GoWork's autocomplete, navigate to company pages,
// and extract aggregate ratings from the rendered DOM.
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import puppeteer from 'puppeteer';
import * as cheerio from 'cheerio';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CACHE_PATH = join(__dirname, '..', 'data', 'company-ratings.json');

// Known GoWork URLs discovered via standalone DDG search — bypasses DDG rate limiting
const KNOWN_GOWORK_URLS = {
  'ey': 'https://www.gowork.pl/opinie_czytaj,4506',
  'nask': 'https://www.gowork.pl/opinie_czytaj,948873',
  'it factory': 'https://www.gowork.pl/opinie_czytaj,26890349',
  'b2bnetwork': 'https://www.gowork.pl/opinie_czytaj,24093544',
  'jetbrains': 'https://www.gowork.pl/opinie_czytaj,25123863',
  'techtree': 'https://www.gowork.pl/opinie_czytaj,25417284',
  'virtusa': 'https://www.gowork.pl/opinie_czytaj,24074507',
  'talan': 'https://www.gowork.pl/opinie_czytaj,27084824',
  'ds stream': 'https://www.gowork.pl/opinie_czytaj,21475780',
  'personit': 'https://www.gowork.pl/opinie_czytaj,25021769',
  'coherent solutions': 'https://www.gowork.pl/opinie_czytaj,24123252',
  'ardentcode': 'https://www.gowork.pl/opinie_czytaj,24945425',
  'codetalent': 'https://www.gowork.pl/opinie_czytaj,27241905',
  'er group': 'https://www.gowork.pl/opinie_czytaj,25067431',
  'ludus ai': 'https://www.gowork.pl/opinie_czytaj,24701495',
  'fetcherr': 'https://www.gowork.pl/opinie_czytaj,25973177',
  'cosmose': 'https://www.gowork.pl/opinie_czytaj,21664371',
  'pragmatike': 'https://www.gowork.pl/opinie_czytaj,21649389',
  'meetup': 'https://www.gowork.pl/opinie_czytaj,24052617',
  'squareone': 'https://www.gowork.pl/opinie_czytaj,600521',
  'pathway': 'https://www.gowork.pl/opinie_czytaj,20748747',
  'syncit ab': 'https://www.gowork.pl/opinie_czytaj,924',
  'aifactory': 'https://www.gowork.pl/opinie_czytaj,21597592',
  'cgfolks': 'https://www.gowork.pl/opinie_czytaj,59462',
  'kpler': 'https://www.gowork.pl/opinie_czytaj,31263',
  'projectup': 'https://www.gowork.pl/opinie_czytaj,24008155',
  'connectis': 'https://www.gowork.pl/opinie_czytaj,291125',
  'experis': 'https://www.gowork.pl/opinie_czytaj,586908',
  'us3 consulting': 'https://www.gowork.pl/opinie_czytaj,24052617',
  'neurons lab': 'https://www.gowork.pl/opinie_czytaj,24052617',
};
const CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;      // 7 days for valid ratings
const NULL_CACHE_MAX_AGE_MS = 12 * 60 * 60 * 1000;       // 12 hours for failed lookups
const DELAY_BETWEEN_COMPANIES_MS = 2000;
const MAX_GOWORK_MS = 20 * 60 * 1000; // 20-minute safety budget for entire GoWork processing

function normalizeCompanyName(name) {
  const SUFFIXES = /\b(sp\.?\s*z\s*o\.?\s*o\.?|s\.?\s*a\.?|ltd\.?|limited|inc\.?|gmbh|sp\.?\s*j\.?|spółka|spolka|sp\.?\s*k\.?|group|polska|poland)\b/gi;
  return (name || '').toLowerCase()
    .replace(SUFFIXES, '')
    .replace(/[^a-z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function loadCache() {
  if (!existsSync(CACHE_PATH)) return {};
  try {
    return JSON.parse(readFileSync(CACHE_PATH, 'utf-8'));
  } catch { return {}; }
}

function saveCache(cache) {
  writeFileSync(CACHE_PATH, JSON.stringify(cache, null, 2));
}

function isCacheFresh(entry) {
  if (!entry || !entry.fetchedAt) return false;
  const age = Date.now() - new Date(entry.fetchedAt).getTime();
  const maxAge = entry.rating ? CACHE_MAX_AGE_MS : NULL_CACHE_MAX_AGE_MS;
  return age < maxAge;
}

/**
 * Dismiss GoWork's cookie consent banner.
 */
async function dismissCookieConsent(page) {
  try {
    await page.waitForSelector('button', { timeout: 5000 });
    await page.evaluate(() => {
      for (const btn of document.querySelectorAll('button')) {
        if (btn.textContent?.trim().toLowerCase() === 'odrzuć') {
          btn.click();
          return;
        }
      }
    });
    await new Promise(r => setTimeout(r, 800));
  } catch { /* no banner or already dismissed */ }
}

/**
 * Generate name variations to try when searching GoWork.
 * E.g. "Ludus AI" → ["Ludus AI", "Ludus"], "Samsung R&D Institute Poland" → ["Samsung R&D Institute Poland", "Samsung"]
 */
const COMPANY_TECH_SUFFIXES = /\b(AI|Digital|Tech|Solutions|Software|Technologies|Consulting|Services|Engineering|Labs|Studio|Systems|Group|Hub|Europe|Global|Institute|Management|Performance|Operations|Analytics|Innovations|Platform|Network|Data|Cloud|Intelligent|Financial|Institutions|Strategy|Resources|Supply\s+Chain)\b/gi;

function generateNameVariations(companyName) {
  let name = companyName.trim();
  const variations = [];

  // Clean: strip trailing special chars, domain suffixes, Polish legal forms
  let clean = name.replace(/[_.,;:]+$/, '').trim();
  clean = clean.replace(/\.(com|ai|io|pl|eu|org)$/i, '').trim();
  // Polish legal suffixes (case-insensitive via lowercase comparison)
  const lowerClean = clean.toLowerCase();
  const POLISH_LEGAL = /(sp\.?\s*z?\s*o\.?\s*o\.?|s\.?\s*a\.?|spółka.*odpowiedzialnością|prosta spółka akcyjna|spółka komandytowa|spółka z ograniczoną).*/g;
  const legalMatch = lowerClean.match(POLISH_LEGAL);
  const legalCleaned = legalMatch ? clean.slice(0, lowerClean.indexOf(legalMatch[0])).replace(/\s+/g, ' ').trim() : clean;

  // Use the best cleaned version as primary
  if (legalCleaned.length >= 3 && legalCleaned !== name) {
    variations.push(legalCleaned);
  }
  if (clean !== name && clean !== legalCleaned && clean.length >= 2) {
    variations.push(clean);
  }
  if (!variations.includes(name)) {
    variations.push(name);
  }

  // Strip common tech/business suffixes
  const stripped = variations[0].replace(COMPANY_TECH_SUFFIXES, '').replace(/\s+/g, ' ').trim();
  if (stripped.length >= 3 && !variations.includes(stripped)) {
    variations.push(stripped);
  }

  // First word only (if multi-word and ≥3 chars)
  const words = variations[0].split(/\s+/);
  if (words.length > 1 && words[0].length >= 3 && !variations.includes(words[0])) {
    variations.push(words[0]);
  }

  return variations.slice(0, 4);
}

/**
 * Attempt a single autocomplete search on GoWork for a given search term.
 * Returns { rating, reviewCount, url } or null.
 */
async function attemptSearch(page, searchTerm) {
  // Navigate to GoWork homepage for fresh search
  await page.goto('https://www.gowork.pl', { waitUntil: 'networkidle2', timeout: 20000 });
  await new Promise(r => setTimeout(r, 1000));

  // Dismiss cookie consent if it reappeared
  await dismissCookieConsent(page);

  // Find the company search autocomplete input (first one on the page)
  const inputs = await page.$$('.MuiAutocomplete-input');
  if (inputs.length === 0) return null;
  const input = inputs[0];

  // Clear any previous text and type search term
  await input.click({ clickCount: 3 });
  await page.keyboard.press('Backspace');
  await new Promise(r => setTimeout(r, 300));
  await input.type(searchTerm, { delay: 70 });

  // Wait for autocomplete suggestions to appear
  await new Promise(r => setTimeout(r, 3000));

  // Find and click the best matching suggestion via JS (most reliable)
  const clicked = await page.evaluate((searchName) => {
    const options = Array.from(document.querySelectorAll('.MuiMenuItem-root, [role="option"]'));
    if (options.length === 0) return null;

    const searchLower = searchName.toLowerCase();
    let best = null;
    let bestScore = -1;

    for (const opt of options) {
      const text = opt.textContent?.trim() || '';
      const textLower = text.toLowerCase();

      // Extract review count from "(NNN)" pattern
      const countMatch = text.match(/\((\d+)\)/);
      const reviewCount = countMatch ? parseInt(countMatch[1]) : 0;

      // Score: name match + review count (prefer most-reviewed entry)
      let score = reviewCount;
      if (textLower.startsWith(searchLower)) score += 10000;
      else if (textLower.includes(searchLower)) score += 5000;

      if (score > bestScore) {
        bestScore = score;
        best = opt;
      }
    }

    if (best) {
      best.click();
      return best.textContent?.trim().substring(0, 100);
    }
    return null;
  }, searchTerm);

  if (!clicked) return null;

  // Wait for SPA route change (GoWork navigates via client-side routing)
  await new Promise(r => setTimeout(r, 5000));

  const url = page.url();

  // Check if we landed on a company page
  if (!url.includes('opinie_czytaj') && !url.includes('opinie_o_pracodawcy')) {
    return null;
  }

  // Extract rating from the company page
  return await extractRatingFromPage(page, url);
}

/**
 * Extract real URL from DuckDuckGo redirect href.
 * DDG wraps links like: //duckduckgo.com/l/?uddg=https%3A%2F%2Fwww.gowork.pl%2F...&rut=...
 */
function extractRealUrl(ddgHref) {
  try {
    const url = new URL(ddgHref, 'https://duckduckgo.com');
    return url.searchParams.get('uddg') || ddgHref;
  } catch { return ddgHref; }
}

/**
 * Single DuckDuckGo HTML search — fetch + parse one query.
 * Returns the first GoWork opinions URL found, or null.
 */
async function ddgSearch(query) {
  try {
    const res = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
      }
    });

    if (!res.ok) return null;

    const $ = cheerio.load(await res.text());

    // Selector cascade: primary DDG class → redirect links → direct GoWork links
    let links = $('a.result__a');
    if (links.length === 0) links = $('a[href*="duckduckgo.com/l/"]');
    if (links.length === 0) links = $('a[href*="gowork.pl"]');

    for (let i = 0; i < links.length; i++) {
      const href = $(links[i]).attr('href') || '';
      const realUrl = extractRealUrl(href);
      // Accept any GoWork company page (has numeric ID), reject job listings
      if (realUrl.includes('gowork.pl/') && /gowork\.pl\/.*\d{3,}/.test(realUrl)
          && !realUrl.includes('/oferta-zewnetrzna/') && !realUrl.includes('/oferta/')) {
        return realUrl;
      }
    }
  } catch { /* DDG search failed, try next query */ }
  return null;
}

/**
 * Search engine fallback: try multiple DDG query variations to find
 * a GoWork company page URL (matching how users Google "{name} gowork").
 * Returns a GoWork URL string or null.
 */
async function searchEngineGoworkUrl(companyName) {
  const queries = [
    `${companyName} gowork`,            // Simple — matches how users actually search
    `${companyName} site:gowork.pl`,    // DDG supports site: operator
    `${companyName} gowork opinie`,     // More specific fallback
  ];

  for (const query of queries) {
    const url = await ddgSearch(query);
    if (url) return url;
    await new Promise(r => setTimeout(r, 2000)); // Delay between DDG queries to avoid rate limiting
  }
  return null;
}

/**
 * Search for a company using GoWork's autocomplete, trying name variations.
 * Falls back to search engine if autocomplete fails.
 * Returns { rating, reviewCount, url, foundVia } or null.
 */
async function searchAndExtractRating(page, companyName) {
  // Tier 0: Check known GoWork URLs (bypasses DDG rate limiting)
  const variations = generateNameVariations(companyName);
  const lookupKey = (s) => s.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
  const findKnown = (name) => {
    const key = lookupKey(name);
    if (KNOWN_GOWORK_URLS[key]) return KNOWN_GOWORK_URLS[key];
    // Try first word as fallback (e.g. "PERSONIT sp. z o.o." → "personit")
    const firstWord = key.split(' ')[0];
    if (firstWord.length >= 3 && KNOWN_GOWORK_URLS[firstWord]) return KNOWN_GOWORK_URLS[firstWord];
    return null;
  };
  for (const v of [companyName, ...variations]) {
    const knownUrl = findKnown(v);
    if (knownUrl) {
      try {
        console.log(`[gowork] "${companyName}" → using known URL: ${knownUrl}`);
        await page.goto(knownUrl, { waitUntil: 'networkidle2', timeout: 15000 });
        await new Promise(r => setTimeout(r, 2000));
        await dismissCookieConsent(page);
        const result = await extractRatingFromPage(page, knownUrl);
        if (result) {
          result.foundVia = 'known-url';
          return result;
        }
      } catch (err) {
        console.log(`[gowork] "${companyName}" → known URL failed: ${err.message}`);
      }
    }
  }

  // Tier 1: GoWork autocomplete with name variations
  for (const variation of variations) {
    try {
      const result = await attemptSearch(page, variation);
      if (result) {
        if (variation !== companyName) {
          console.log(`[gowork] "${companyName}" → found via "${variation}"`);
        }
        result.foundVia = 'autocomplete';
        return result;
      }
    } catch (err) {
      // If a variation attempt fails, try the next one
    }
  }

  // Search engine fallback — try DDG with same name variations as autocomplete
  console.log(`[gowork] "${companyName}" → autocomplete failed, trying search engine...`);
  const ddgVariations = [companyName, ...variations.filter(v => v !== companyName)];
  for (const ddgName of ddgVariations) {
    try {
      const goworkUrl = await searchEngineGoworkUrl(ddgName);
      if (goworkUrl) {
        console.log(`[gowork] "${companyName}" → found via search engine (query: "${ddgName}"): ${goworkUrl}`);
        await page.goto(goworkUrl, { waitUntil: 'networkidle2', timeout: 15000 });
        await new Promise(r => setTimeout(r, 2000));
        await dismissCookieConsent(page);
        const result = await extractRatingFromPage(page, goworkUrl);
        if (result) {
          result.foundVia = 'search-fallback';
          return result;
        }
      }
    } catch (err) {
      console.log(`[gowork] "${companyName}" → search fallback error for "${ddgName}": ${err.message}`);
    }
  }

  return null;
}

/**
 * Extract aggregate rating and review count from a GoWork company page.
 */
async function extractRatingFromPage(page, url) {
  const data = await page.evaluate(() => {
    const text = document.body.innerText || '';

    // --- Rating extraction (try multiple strategies) ---
    let rating = null;

    // Strategy 1a: "X.X/5" or "X,X/5" pattern (decimal aggregate rating)
    const decimalMatch = text.match(/(\d[.,]\d)\s*\/\s*5/);
    if (decimalMatch) {
      rating = parseFloat(decimalMatch[1].replace(',', '.'));
    }

    // Strategy 1b: "X/5" whole-number rating (e.g. "2/5", "4/5")
    if (!rating) {
      const wholeMatch = text.match(/\b([1-5])\s*\/\s*5\b/);
      if (wholeMatch) rating = parseFloat(wholeMatch[1]);
    }

    // Strategy 1c: Structured data meta tag
    if (!rating) {
      const metaRating = document.querySelector('meta[itemprop="ratingValue"]');
      if (metaRating) {
        const val = parseFloat(metaRating.getAttribute('content'));
        if (val > 0 && val <= 5) rating = val;
      }
    }

    // --- Review count extraction (try multiple strategies) ---
    let reviewCount = null;

    // Strategy 2a: "Na podstawie NNN ocen" pattern
    const countMatch = text.match(/Na podstawie\s+(\d+)\s+ocen/);
    if (countMatch) reviewCount = parseInt(countMatch[1]);

    // Strategy 2b: "Opinie (NNN)" in header
    if (!reviewCount) {
      const opinieMatch = text.match(/Opinie\s*\((\d+)\)/i);
      if (opinieMatch) reviewCount = parseInt(opinieMatch[1]);
    }

    // Strategy 2c: "NNN opinii/opinie/opinia" anywhere in text
    if (!reviewCount) {
      const opiniiMatch = text.match(/(\d+)\s+opini[ie]?/i);
      if (opiniiMatch) reviewCount = parseInt(opiniiMatch[1]);
    }

    // Strategy 2d: Page title (e.g. "Opinie ITMAGINATION Warszawa - 557 opinii")
    if (!reviewCount) {
      const titleMatch = document.title.match(/(\d+)\s+opini/);
      if (titleMatch) reviewCount = parseInt(titleMatch[1]);
    }

    // Strategy 2e: Structured data meta tag
    if (!reviewCount) {
      const metaCount = document.querySelector('meta[itemprop="reviewCount"]');
      if (metaCount) {
        const val = parseInt(metaCount.getAttribute('content'));
        if (val > 0) reviewCount = val;
      }
    }

    return { rating, reviewCount };
  });

  if (data.rating && data.rating > 0 && data.rating <= 5) {
    return {
      rating: Math.round(data.rating * 10) / 10,
      reviewCount: data.reviewCount || null,
      url
    };
  }

  return null;
}

/**
 * Fetch ratings for a list of company names.
 * Uses Puppeteer autocomplete + per-company DDG fallback.
 * Batch limit + 20-min timeout ensure processing stays within the scrape interval.
 * Results are cached to avoid repeated lookups.
 */
export async function fetchRatings(companyNames, batchLimit = Infinity) {
  const cache = loadCache();
  const uniqueCompanies = [...new Set(companyNames.filter(Boolean))];

  // Prioritize: never-seen companies first, then stale nulls, then stale valid entries
  uniqueCompanies.sort((a, b) => {
    const aEntry = cache[normalizeCompanyName(a)];
    const bEntry = cache[normalizeCompanyName(b)];
    const priority = (e) => !e ? 0 : (!isCacheFresh(e) ? (e.rating ? 2 : 1) : 3);
    return priority(aEntry) - priority(bEntry);
  });

  let fetched = 0;
  let cached = 0;
  let found = 0;
  let fallbackFound = 0;
  let browser = null;
  const startTime = Date.now();

  try {
    browser = await puppeteer.launch({
      headless: 'new',
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu', '--disable-dev-shm-usage']
    });

    const page = await browser.newPage();
    await page.setViewport({ width: 1024, height: 768 });
    await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36');

    // Block heavy resources
    await page.setRequestInterception(true);
    page.on('request', req => {
      const type = req.resourceType();
      if (['image', 'font', 'media'].includes(type)) req.abort();
      else req.continue();
    });

    // Initial page load + dismiss cookies
    await page.goto('https://www.gowork.pl', { waitUntil: 'networkidle2', timeout: 20000 });
    await dismissCookieConsent(page);

    for (const company of uniqueCompanies) {
      const normName = normalizeCompanyName(company);
      if (!normName) continue;

      // Check cache
      if (cache[normName] && isCacheFresh(cache[normName])) {
        cached++;
        continue;
      }

      // Respect batch limit
      if (fetched >= batchLimit) {
        console.log(`[gowork] Reached batch limit (${batchLimit}), stopping`);
        break;
      }

      // Time budget check
      if (Date.now() - startTime > MAX_GOWORK_MS) {
        console.log(`[gowork] Time budget exceeded (20min), stopping after ${fetched} companies`);
        break;
      }

      // Search and extract
      try {
        const result = await searchAndExtractRating(page, company);
        cache[normName] = {
          company,
          rating: result?.rating || null,
          reviewCount: result?.reviewCount || null,
          url: result?.url || null,
          fetchedAt: new Date().toISOString()
        };
        fetched++;

        if (result?.rating) {
          found++;
          if (result.foundVia === 'search-fallback') fallbackFound++;
          console.log(`[gowork] ${company}: ${result.rating}/5 (${result.reviewCount || '?'} reviews) — ${result.url}`);
        }

        // Save cache periodically
        if (fetched % 5 === 0) saveCache(cache);

        // Delay between companies
        await new Promise(r => setTimeout(r, DELAY_BETWEEN_COMPANIES_MS));
      } catch (err) {
        console.warn(`[gowork] Failed for "${company}": ${err.message}`);
        cache[normName] = {
          company, rating: null, reviewCount: null, url: null,
          fetchedAt: new Date().toISOString()
        };
        fetched++;
      }
    }
  } catch (err) {
    console.error(`[gowork] Browser error: ${err.message}`);
  } finally {
    if (browser) {
      try { await browser.close(); } catch {}
    }
  }

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(0);
  saveCache(cache);
  console.log(`[gowork] Done in ${elapsed}s: ${fetched} fetched (${found} rated, ${fallbackFound} via search fallback), ${cached} from cache, ${uniqueCompanies.length} total companies`);
  return cache;
}

/**
 * Get entire ratings cache.
 */
export function getAllRatings() {
  return loadCache();
}
