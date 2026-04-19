// ── Data loading & SSE scrape progress ───────────────────────

let scrapeSSE = null;
let scrapeTotal = 0;
let scrapeCompleted = 0;

function initScrapeSSE() {
  if (scrapeSSE) return;
  try {
    scrapeSSE = new EventSource('/api/scrape-events');
    scrapeSSE.onmessage = (event) => {
      try { handleScrapeEvent(JSON.parse(event.data)); }
      catch { /* ignore */ }
    };
    scrapeSSE.onerror = () => {
      scrapeSSE?.close();
      scrapeSSE = null;
      setTimeout(initScrapeSSE, 5000);
    };
  } catch { /* server offline */ }
}

function handleScrapeEvent(event) {
  const progress = document.getElementById('scrapeProgress');
  const text = document.getElementById('scrapeProgressText');
  const count = document.getElementById('scrapeProgressCount');
  const fill = document.getElementById('scrapeProgressFill');
  const details = document.getElementById('scrapeProgressDetails');
  if (!progress) return;

  switch (event.type) {
    case 'scrape_start':
      scrapeTotal = event.total;
      scrapeCompleted = 0;
      progress.style.display = 'block';
      text.textContent = `Scraping ${event.total} portals...`;
      count.textContent = `0/${event.total}`;
      fill.style.width = '0%';
      details.innerHTML = event.scrapers.map(name =>
        `<span class="scraper-status pending" data-scraper="${esc(name)}">${esc(name)}</span>`
      ).join('');
      break;

    case 'scraper_retrying': {
      const badge = details.querySelector(`[data-scraper="${event.name}"]`);
      if (badge) {
        badge.className = 'scraper-status retrying';
        badge.textContent = `${event.name} retrying...`;
      }
      break;
    }

    case 'scraper_done': {
      scrapeCompleted = event.completed || (scrapeCompleted + 1);
      const pct = scrapeTotal > 0 ? (scrapeCompleted / scrapeTotal) * 100 : 0;
      fill.style.width = `${pct}%`;
      count.textContent = `${scrapeCompleted}/${scrapeTotal}`;
      text.textContent = `Scraping... ${scrapeCompleted}/${scrapeTotal} done`;

      const badge = details.querySelector(`[data-scraper="${event.name}"]`);
      if (badge) {
        if (event.status === 'failed') {
          badge.className = 'scraper-status failed';
          badge.textContent = `${event.name} failed`;
        } else {
          badge.className = 'scraper-status done';
          badge.textContent = `${event.name} ${event.found}${event.retry ? ' (retry)' : ''}`;
        }
      }
      break;
    }

    case 'scrape_complete':
      fill.style.width = '100%';
      text.textContent = `Done — +${event.newJobs} new (${event.totalJobs} total)`;
      count.textContent = '';
      loadData();
      setTimeout(() => { progress.style.display = 'none'; }, 6000);
      break;
  }
}

async function loadData() {
  try {
    const res = await fetch('/api/jobs');
    if (res.ok) {
      const data = await res.json();
      jobs = data.jobs || [];
      runs = data.runs || [];
    } else {
      throw new Error('API not available');
    }
  } catch (e) {
    try {
      const res = await fetch('data/mock-jobs.json');
      const data = await res.json();
      jobs = data.jobs || [];
      runs = data.runs || [];
    } catch (e2) {
      console.warn('Fetch failed (file:// protocol?), loading via script tag fallback.');
      await loadDataViaScript();
    }
  }
  await loadState();
  scoreAllJobs();
  injectSourceLogos();
  loadProfileForm();
  restoreFilterState();
  render();
  loadSkillClusters().then(() => renderSkillGap()).catch(() => {});
  queueHighScoreJobs().catch(() => {});
}

function loadDataViaScript() {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'data/mock-jobs.js';
    script.onload = () => {
      if (window.MOCK_DATA) {
        jobs = window.MOCK_DATA.jobs;
        runs = window.MOCK_DATA.runs;
      }
      resolve();
    };
    script.onerror = () => {
      console.error('Could not load job data.');
      resolve();
    };
    document.head.appendChild(script);
  });
}

function injectSourceLogos() {
  document.querySelectorAll('.source-toggle[data-source]').forEach(el => {
    const svg = getSourceLogo(el.dataset.source)
      .replace(/width="16"/g, 'width="28"')
      .replace(/height="16"/g, 'height="28"')
      .replace(/width="40"/g, 'width="70"')
      .replace(/width="32"/g, 'width="56"');
    el.innerHTML = svg;
  });
}
