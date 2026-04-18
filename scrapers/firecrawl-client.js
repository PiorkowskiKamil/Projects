// Shared Firecrawl client — fetches page HTML via local self-hosted Firecrawl instance
// Replaces Puppeteer for pages that need JS rendering or Cloudflare bypass

const FIRECRAWL_URL = process.env.FIRECRAWL_URL || 'http://localhost:3002';
const FIRECRAWL_KEY = process.env.FIRECRAWL_KEY || 'fc-test';

/**
 * Fetch a page's raw HTML via Firecrawl (Playwright-based, handles Cloudflare).
 * @param {string} url - The URL to scrape
 * @param {object} [options]
 * @param {number} [options.waitFor=2000] - ms to wait after page load for JS to settle
 * @param {number} [options.timeout=30000] - overall timeout in ms
 * @returns {Promise<string|null>} Raw HTML string, or null on failure
 */
export async function fetchPage(url, options = {}) {
  const { waitFor = 2000, timeout = 30000 } = options;

  const res = await fetch(`${FIRECRAWL_URL}/v1/scrape`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${FIRECRAWL_KEY}`
    },
    body: JSON.stringify({
      url,
      formats: ['rawHtml'],
      waitFor,
      timeout
    }),
    signal: AbortSignal.timeout(timeout + 10000)
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    const err = new Error(`Firecrawl HTTP ${res.status}: ${text.slice(0, 200)}`);
    // Attach structured code so scrapers can distinguish timeout vs other errors
    try { err.firecrawlCode = JSON.parse(text).code; } catch (_) {}
    throw err;
  }

  const data = await res.json();
  if (!data.success) {
    throw new Error(`Firecrawl error: ${data.error || 'unknown'}`);
  }

  return data.data?.rawHtml || data.data?.html || null;
}
