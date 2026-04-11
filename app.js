// AI Job Hunter - Warsaw
// Single-page job aggregator dashboard

// ── Theme (load early to prevent flash) ────────────────────────
(function initTheme() {
  const saved = localStorage.getItem('theme');
  if (saved) document.documentElement.dataset.theme = saved;
})();

// Helper: extract skill name from string or {name, level} object
const skillName = (s) => typeof s === 'string' ? s : (s?.name || '');
const norm = (s) => (s || '').trim().toLowerCase();
const langRank = { native: 4, fluent: 3, intermediate: 2, basic: 1 };
const profWeights = { expert: 1.15, proficient: 1.0, familiar: 0.75, learning: 0.5 };
function migrateSkills(skills) {
  if (!Array.isArray(skills)) return [];
  return skills.map(s => typeof s === 'string' ? { name: s, level: 'proficient' } : s);
}

let jobs = [];
let runs = [];
let bookmarks = new Set();
let profile = {};
let genLanguage = 'en';
let aiSkillClusters = null; // LLM-generated skill clusters, loaded on demand

// ── Debounce utility ───────────────────────────────────────────
function debounce(fn, ms) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

// ── Pagination ─────────────────────────────────────────────────
let visibleCount = 50;

// ── Persistence (localStorage) ──────────────────────────────────
const STORAGE_KEY = 'ai-job-hunter';

const DEFAULT_PROFILE = {
  name: 'Jan Kowalski',
  title: 'ML Engineer',
  skills: [
    { name: 'Python', level: 'expert' }, { name: 'PyTorch', level: 'proficient' }, { name: 'TensorFlow', level: 'proficient' },
    { name: 'NLP', level: 'proficient' }, { name: 'LLM', level: 'proficient' }, { name: 'RAG', level: 'familiar' },
    { name: 'SQL', level: 'proficient' }, { name: 'Docker', level: 'familiar' }, { name: 'Kubernetes', level: 'familiar' },
    { name: 'AWS', level: 'familiar' }, { name: 'MLOps', level: 'familiar' }, { name: 'Scikit-learn', level: 'proficient' }, { name: 'Pandas', level: 'proficient' }
  ],
  experience: 'mid',
  preferredType: 'hybrid',
  minSalary: 18000,
  summary: 'Machine Learning Engineer with 3 years of experience building NLP pipelines and deploying models to production. Worked on recommendation systems, search ranking, and LLM-powered features. Comfortable with full ML lifecycle from data exploration to model serving. Looking for a team pushing the boundaries of generative AI in Warsaw.',
  workHistory: [
    { title: 'IT Helpdesk Specialist', company: '', from: '', to: 'Present', description: 'First and second line IT support, Active Directory, PowerShell scripting, troubleshooting hardware and software issues.' }
  ],
  education: [],
  projects: [
    { name: 'Open Mind Property (Booking-to-Clean)', techStack: 'React Native, Expo, Node.js, SQLite, MCP', description: 'Full-stack cleaning business management app with 46 properties, role-based auth, iCal booking sync, route optimisation, multi-language support.', link: '' },
    { name: 'AI Job Hunter', techStack: 'Node.js, Express, Cheerio, vanilla JS', description: 'Job aggregator scraping 7 Polish job boards with match scoring, deduplication, and AI-powered CV/cover letter generation.', link: '' }
  ],
  certifications: [],
  languages: [
    { language: 'Polish', level: 'native' },
    { language: 'English', level: 'C2' }
  ],
  blockedCompanies: [],
  boostedCompanies: [],
  savedSearches: []
};

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    bookmarks = new Set(saved.bookmarks || []);
    profile = { ...DEFAULT_PROFILE, ...(saved.profile || {}) };
    profile.skills = migrateSkills(profile.skills);
    if (saved.jobStates) {
      for (const job of jobs) {
        const s = saved.jobStates[job.id];
        if (s) {
          job.status = s.status || job.status;
          job.notes = s.notes || job.notes;
          if (s.appliedAt) job.appliedAt = s.appliedAt;
          if (s.appliedVia) job.appliedVia = s.appliedVia;
          if (s.followUpDate) job.followUpDate = s.followUpDate;
          if (s.interviewAt) job.interviewAt = s.interviewAt;
          if (s.rejectedAt) job.rejectedAt = s.rejectedAt;
          if (s.coverLetter) job.coverLetter = s.coverLetter;
          if (s.coverLetterLang) job.coverLetterLang = s.coverLetterLang;
          if (s.interviewPrep) job.interviewPrep = s.interviewPrep;
          if (s.generatedCV) job.generatedCV = s.generatedCV;
          if (s.generatedCVLang) job.generatedCVLang = s.generatedCVLang;
          if (s.generatedCVPdf) job.generatedCVPdf = s.generatedCVPdf;
        }
      }
    }
  } catch { /* ignore */ }
}

function saveState() {
  const jobStates = {};
  for (const job of jobs) {
    const state = { status: job.status, notes: job.notes };
    if (job.appliedAt) state.appliedAt = job.appliedAt;
    if (job.appliedVia) state.appliedVia = job.appliedVia;
    if (job.followUpDate) state.followUpDate = job.followUpDate;
    if (job.interviewAt) state.interviewAt = job.interviewAt;
    if (job.rejectedAt) state.rejectedAt = job.rejectedAt;
    if (job.coverLetter) state.coverLetter = job.coverLetter;
    if (job.coverLetterLang) state.coverLetterLang = job.coverLetterLang;
    if (job.interviewPrep) state.interviewPrep = job.interviewPrep;
    if (job.generatedCV) state.generatedCV = job.generatedCV;
    if (job.generatedCVLang) state.generatedCVLang = job.generatedCVLang;
    if (job.generatedCVPdf) state.generatedCVPdf = job.generatedCVPdf;
    jobStates[job.id] = state;
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify({
    bookmarks: [...bookmarks],
    jobStates,
    profile
  }));
}

// ── Profile ─────────────────────────────────────────────────────
function loadProfileForm() {
  document.getElementById('profileName').value = profile.name || '';
  document.getElementById('profileTitle').value = profile.title || '';
  renderSkillEntries();
  document.getElementById('profileSearchKeywords').value = (profile.searchKeywords || []).join(', ');
  document.getElementById('profileDiscordWebhook').value = profile.discordWebhook || '';
  document.getElementById('profileExperience').value = profile.experience || 'mid';
  document.getElementById('profilePreferredType').value = profile.preferredType || 'any';
  document.getElementById('profileMinSalary').value = profile.minSalary || '';
  document.getElementById('profileSummary').value = profile.summary || '';
  // Photo
  const photoPreview = document.getElementById('photoPreview');
  const removeBtn = document.getElementById('removePhoto');
  if (profile.photo) {
    photoPreview.innerHTML = `<img src="${profile.photo}" alt="Profile photo">`;
    if (removeBtn) removeBtn.style.display = 'inline-block';
  } else {
    photoPreview.innerHTML = 'No photo';
    if (removeBtn) removeBtn.style.display = 'none';
  }
  renderWorkEntries();
  renderEducationEntries();
  renderProjectEntries();
  renderCertEntries();
  renderLanguageEntries();
}

function collectEntries(containerId, fields) {
  const container = document.getElementById(containerId);
  if (!container) return [];
  const cards = container.querySelectorAll('.entry-card');
  return Array.from(cards).map(card => {
    const entry = {};
    fields.forEach(f => {
      const el = card.querySelector(`[data-field="${f}"]`);
      entry[f] = el ? el.value.trim() : '';
    });
    return entry;
  }).filter(e => Object.values(e).some(v => v));
}

function saveProfile() {
  profile = {
    name: document.getElementById('profileName').value.trim(),
    title: document.getElementById('profileTitle').value.trim(),
    skills: collectEntries('skillEntries', ['name', 'level']),
    searchKeywords: document.getElementById('profileSearchKeywords').value
      .split(',').map(s => s.trim()).filter(Boolean),
    discordWebhook: document.getElementById('profileDiscordWebhook').value.trim(),
    experience: document.getElementById('profileExperience').value,
    preferredType: document.getElementById('profilePreferredType').value,
    minSalary: parseInt(document.getElementById('profileMinSalary').value) || 0,
    summary: document.getElementById('profileSummary').value.trim(),
    workHistory: collectEntries('workHistoryEntries', ['title', 'company', 'from', 'to', 'description']),
    education: collectEntries('educationEntries', ['institution', 'degree', 'from', 'to']),
    projects: collectEntries('projectEntries', ['name', 'techStack', 'description', 'link']),
    certifications: collectEntries('certEntries', ['name', 'issuer', 'date']),
    languages: collectEntries('languageEntries', ['language', 'level']),
    photo: profile.photo || null
  };
  scoreAllJobs();
  saveState();
  render();
  // Sync search keywords + webhook to server (so auto-scrapes use them)
  if (profile.searchKeywords?.length) {
    fetch('/api/search-keywords', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(profile.searchKeywords)
    }).catch(() => {});
  }
  if (profile.discordWebhook) {
    fetch('/api/webhook-config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ discordWebhook: profile.discordWebhook })
    }).catch(() => {});
  }
  const status = document.getElementById('saveStatus');
  status.textContent = 'Saved & re-scored!';
  setTimeout(() => { status.textContent = ''; }, 2000);
}

// ── Company blacklist / boost ──────────────────────────────────
function blockCompany(company) {
  if (!company) return;
  if (!profile.blockedCompanies) profile.blockedCompanies = [];
  const norm = company.trim();
  if (!profile.blockedCompanies.some(c => c.toLowerCase() === norm.toLowerCase())) {
    profile.blockedCompanies.push(norm);
    saveState();
    render();
  }
}

function unblockCompany(company) {
  if (!profile.blockedCompanies) return;
  profile.blockedCompanies = profile.blockedCompanies.filter(
    c => c.toLowerCase() !== company.toLowerCase()
  );
  saveState();
  render();
}

function boostCompany(company) {
  if (!company) return;
  if (!profile.boostedCompanies) profile.boostedCompanies = [];
  const norm = company.trim();
  if (!profile.boostedCompanies.some(c => c.toLowerCase() === norm.toLowerCase())) {
    profile.boostedCompanies.push(norm);
    saveState();
    scoreAllJobs();
    render();
  }
}

// ── Outsourcing / staffing firm detection ─────────────────────

const KNOWN_OUTSOURCING_FIRMS = new Set([
  // Global staffing/outsourcing
  'hays', 'randstad', 'adecco', 'manpower', 'manpowergroup', 'michael page',
  'robert half', 'kelly services', 'gi group', 'synergie', 'page personnel',
  'hudson', 'harvey nash', 'modis', 'experis', 'sprint', 'staffigo',
  // Polish market
  'devire', 'antal', 'grafton recruitment', 'cpl', 'otto workforce',
  'job impulse', 'praca.pl', 'golden line', 'it kontrakt', 'sii',
  'luxoft', 'epam', 'infosys', 'wipro', 'tcs', 'hcl', 'cognizant',
  'capgemini', 'accenture', 'atos', 'dxc technology', 'globant',
  'endava', 'n-ix', 'intellias', 'sigma software', 'ciklum',
  'stefanini', 'softserve', 'modus create', 'nearform',
  // Body leasing / consulting
  'teamquest', 'sollers consulting', 'it talents', 'talent place',
  'people force', 'natek', 'brunel', 'computer futures', 'hitachi vantara',
  'req recruitment', 'it contracting', 'talent alpha'
]);

const OUTSOURCING_NAME_PATTERNS = [
  /outsourc/i, /staffing/i, /recruitment/i, /rekrutac/i,
  /consulting group/i, /body ?leasing/i, /staff ?augmentation/i,
  /talent ?acqui/i, /hr ?partner/i, /personnel/i
];

const OUTSOURCING_DESC_PATTERNS = [
  /for (our|a) client/i, /dla (naszego|swojego) klienta/i,
  /on behalf of/i, /w imieniu/i,
  /body ?leasing/i, /staff ?augmentation/i,
  /outsourcing/i, /we are (looking|searching|hiring) for our client/i,
  /szukamy .* dla (naszego )?klienta/i,
  /undisclosed client/i, /confidential client/i,
  /rekrutujemy dla/i
];

function detectOutsourcing(job) {
  const company = (job.company || '').toLowerCase().trim();
  const desc = (job.description || '').toLowerCase();

  if (!company && !desc) return { isOutsourcing: false };

  // 1. Known firm list
  if (KNOWN_OUTSOURCING_FIRMS.has(company)) return { isOutsourcing: true, confidence: 'high', reason: 'known firm' };
  // Partial match (company name contains known firm)
  for (const firm of KNOWN_OUTSOURCING_FIRMS) {
    if (company.includes(firm) || firm.includes(company)) {
      return { isOutsourcing: true, confidence: 'high', reason: 'known firm' };
    }
  }

  // 2. Company name patterns
  for (const pattern of OUTSOURCING_NAME_PATTERNS) {
    if (pattern.test(company)) {
      return { isOutsourcing: true, confidence: 'medium', reason: 'name pattern' };
    }
  }

  // 3. Description keywords
  if (desc.length > 50) {
    const matches = OUTSOURCING_DESC_PATTERNS.filter(p => p.test(desc));
    if (matches.length >= 2) {
      return { isOutsourcing: true, confidence: 'high', reason: 'description' };
    }
    if (matches.length === 1) {
      return { isOutsourcing: true, confidence: 'low', reason: 'description hint' };
    }
  }

  return { isOutsourcing: false };
}

// ── Profile import (LinkedIn / CV) ─────────────────────────────
async function extractProfile(source, data) {
  const statusEl = document.getElementById('importStatus');
  statusEl.className = 'import-status loading';
  statusEl.textContent = source === 'linkedin'
    ? 'Scraping LinkedIn profile (this may take 15-30 seconds)...'
    : 'Extracting profile data...';

  try {
    const body = { source };
    if (source === 'linkedin') body.url = data;
    else if (source === 'cv') body.text = data;
    else if (source === 'cv-pdf') body.pdfBase64 = data;

    const res = await fetch('/api/extract-profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Server error' }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }

    const result = await res.json();
    applyExtractedProfile(result.profile);

    if (result.warnings?.length) {
      statusEl.className = 'import-status warning';
      statusEl.textContent = `Profile extracted with warnings: ${result.warnings.join('; ')}. Review the fields below.`;
      setTimeout(() => { statusEl.textContent = ''; statusEl.className = 'import-status'; }, 12000);
    } else {
      statusEl.className = 'import-status success';
      statusEl.textContent = 'Profile data extracted! Review the fields below, then click "Save Profile & Re-score Jobs".';
      setTimeout(() => { statusEl.textContent = ''; statusEl.className = 'import-status'; }, 8000);
    }
  } catch (err) {
    statusEl.className = 'import-status error';
    statusEl.textContent = `Extraction failed: ${err.message}`;
    setTimeout(() => { statusEl.textContent = ''; statusEl.className = 'import-status'; }, 10000);
  }
}

function mergeByKey(existing, incoming, keyFn, pickFn) {
  const map = new Map();
  for (const item of existing) map.set(keyFn(item), item);
  for (const item of incoming) {
    const k = keyFn(item);
    map.has(k) ? map.set(k, pickFn(map.get(k), item)) : map.set(k, item);
  }
  return [...map.values()];
}

function applyExtractedProfile(extracted) {
  // Scalars: fill only if existing is empty
  if (extracted.name && !profile.name) profile.name = extracted.name;
  if (extracted.title && !profile.title) profile.title = extracted.title;
  if (extracted.experience && !profile.experience) profile.experience = extracted.experience;
  if (extracted.summary && !profile.summary) profile.summary = extracted.summary;

  // Skills: case-insensitive union, normalize to {name, level}, existing level wins
  if (extracted.skills?.length) {
    const seen = new Map((profile.skills || []).map(s => [norm(skillName(s)), s]));
    for (const s of extracted.skills) {
      const key = norm(skillName(s));
      const incoming = typeof s === 'string' ? { name: s, level: 'proficient' } : s;
      if (!seen.has(key)) seen.set(key, incoming);
    }
    profile.skills = [...seen.values()];
  }

  // Work history: dedup by (title + company), keep longer description
  if (extracted.workHistory?.length) {
    profile.workHistory = mergeByKey(
      profile.workHistory || [], extracted.workHistory,
      w => norm(w.title) + '||' + norm(w.company),
      (a, b) => (a.description || '').length >= (b.description || '').length ? a : b
    );
  }

  // Education: dedup by (institution + degree), existing wins
  if (extracted.education?.length) {
    profile.education = mergeByKey(
      profile.education || [], extracted.education,
      e => norm(e.institution) + '||' + norm(e.degree),
      (a) => a
    );
  }

  // Projects: dedup by name, keep longer description
  if (extracted.projects?.length) {
    profile.projects = mergeByKey(
      profile.projects || [], extracted.projects,
      p => norm(p.name),
      (a, b) => (a.description || '').length >= (b.description || '').length ? a : b
    );
  }

  // Certifications: dedup by (name + issuer), existing wins
  if (extracted.certifications?.length) {
    profile.certifications = mergeByKey(
      profile.certifications || [], extracted.certifications,
      c => norm(c.name) + '||' + norm(c.issuer),
      (a) => a
    );
  }

  // Languages: one per language, higher proficiency wins
  if (extracted.languages?.length) {
    profile.languages = mergeByKey(
      profile.languages || [], extracted.languages,
      l => norm(l.language),
      (a, b) => (langRank[a.level] || 0) >= (langRank[b.level] || 0) ? a : b
    );
  }

  loadProfileForm();
  saveProfile();
  document.querySelector('.profile-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function isCompanyBoosted(company) {
  return (profile.boostedCompanies || []).some(
    c => c.toLowerCase() === (company || '').toLowerCase()
  );
}

function isCompanyBlocked(company) {
  return (profile.blockedCompanies || []).some(
    c => c.toLowerCase() === (company || '').toLowerCase()
  );
}

// ── CSV Export ─────────────────────────────────────────────────
function exportCsv() {
  const filtered = getFiltered();
  if (!filtered.length) return;

  const csvEscape = (val) => {
    if (val == null) return '';
    const str = String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  };

  const headers = ['Title', 'Company', 'Score', 'Salary Min', 'Salary Max', 'Type', 'Level', 'Contract', 'Source', 'Status', 'GoWork Rating', 'Posted Date', 'URL', 'Applied At', 'Notes'];
  const rows = filtered.map(j => [
    j.title, j.company, j.matchScore || '', j.salaryMin || j.salaryEstMin || '', j.salaryMax || j.salaryEstMax || '',
    j.type, j.experience, j.contractType, j.source, j.status,
    j.goworkRating ? j.goworkRating.toFixed(1) : '', formatDate(j.postedDate), j.url,
    j.appliedAt ? formatDate(j.appliedAt) : '', j.notes || ''
  ].map(csvEscape));

  const csv = '\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `ai-jobs-${new Date().toISOString().split('T')[0]}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

// ── Theme Toggle ───────────────────────────────────────────────
function toggleTheme() {
  const current = document.documentElement.dataset.theme;
  const next = current === 'light' ? '' : 'light';
  if (next) {
    document.documentElement.dataset.theme = next;
    localStorage.setItem('theme', next);
  } else {
    delete document.documentElement.dataset.theme;
    localStorage.removeItem('theme');
  }
}

// ── Auto Cover Letter + Interview Prep ─────────────────────────
async function autoGenerateCL(job) {
  try {
    const res = await fetch('/api/generate-cover-letter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile, job, language: genLanguage || 'en' })
    });
    if (res.ok) {
      const data = await res.json();
      job.coverLetter = data.coverLetter;
      saveState();
    }
  } catch { /* API unavailable — silent fail */ }
}

async function generateInterviewPrep(id) {
  const job = jobs.find(j => j.id === id);
  if (!job) return;
  const prepEl = document.getElementById('modalPrepContent');
  if (prepEl) prepEl.innerHTML = '<div class="generating-indicator">Generating prep sheet...</div>';

  try {
    const res = await fetch('/api/generate-interview-prep', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile, job })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      if (prepEl) prepEl.innerHTML = `<div class="error-message">${err.error || 'Failed to generate prep sheet'}</div>`;
      return;
    }
    const data = await res.json();
    job.interviewPrep = data.prep;
    saveState();
    if (prepEl) prepEl.innerHTML = `<div class="prep-content">${esc(data.prep).replace(/\n/g, '<br>')}</div>`;
  } catch (err) {
    if (prepEl) prepEl.innerHTML = `<div class="error-message">Server offline</div>`;
  }
}

// ── Live Scrape Progress (SSE) ─────────────────────────────────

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
      // Reload data
      loadData();
      // Auto-hide after 6 seconds
      setTimeout(() => { progress.style.display = 'none'; }, 6000);
      break;
  }
}

// ── Job Alerts (Browser Notifications) ─────────────────────────
let alertsEnabled = localStorage.getItem('alertsEnabled') === 'true';
let lastKnownRun = localStorage.getItem('lastKnownRun') || '';

function enableAlerts() {
  if (!('Notification' in window)) return;
  if (Notification.permission === 'granted') {
    alertsEnabled = true;
    localStorage.setItem('alertsEnabled', 'true');
    updateAlertButton();
    startAlertPolling();
  } else if (Notification.permission !== 'denied') {
    Notification.requestPermission().then(p => {
      if (p === 'granted') {
        alertsEnabled = true;
        localStorage.setItem('alertsEnabled', 'true');
        updateAlertButton();
        startAlertPolling();
      }
    });
  }
}

function disableAlerts() {
  alertsEnabled = false;
  localStorage.setItem('alertsEnabled', 'false');
  updateAlertButton();
}

function updateAlertButton() {
  const btn = document.getElementById('enableNotify');
  if (btn) btn.classList.toggle('active', alertsEnabled);
}

function startAlertPolling() {
  if (!alertsEnabled) return;
  setInterval(async () => {
    try {
      const res = await fetch('/api/status');
      const status = await res.json();
      if (status.lastRun && status.lastRun !== lastKnownRun && status.lastRunNewJobs > 0) {
        lastKnownRun = status.lastRun;
        localStorage.setItem('lastKnownRun', lastKnownRun);
        await loadData();
        // Find new high-match jobs
        const highMatch = jobs.filter(j => !j.isDuplicate && j.matchScore >= 80 && j.status === 'new');
        if (highMatch.length > 0) {
          // Browser notification
          if (Notification.permission === 'granted') {
            const top = highMatch[0];
            new Notification('New AI Job Match', {
              body: `${top.title} at ${top.company} — ${top.matchScore}% match${highMatch.length > 1 ? ` (+${highMatch.length - 1} more)` : ''}`,
              icon: '/favicon.ico',
              tag: 'job-alert'
            });
          }
          // Discord webhook (if configured)
          if (profile.discordWebhook) {
            fetch('/api/discord-alert', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ jobs: highMatch.slice(0, 10) })
            }).catch(() => {});
          }
        }
      }
    } catch { /* server offline */ }
  }, 60000);
}

// ── Filter Keywords (quick access in filter panel) ────────────

function renderFilterKeywords() {
  const container = document.getElementById('filterKeywordTags');
  if (!container) return;
  const keywords = profile.searchKeywords || [];
  if (keywords.length === 0) {
    container.innerHTML = '<span class="hint" style="font-size:0.75rem">No keywords — jobs are found using default AI/ML terms</span>';
    return;
  }
  container.innerHTML = keywords.map(kw =>
    `<span class="keyword-tag">${esc(kw)}<button class="keyword-tag-remove" onclick="removeFilterKeyword('${esc(kw)}')">&times;</button></span>`
  ).join('');
}

function addFilterKeyword() {
  const input = document.getElementById('filterKeywordInput');
  const kw = (input?.value || '').trim();
  if (!kw) return;
  if (!profile.searchKeywords) profile.searchKeywords = [];
  if (profile.searchKeywords.includes(kw)) { input.value = ''; return; }
  profile.searchKeywords.push(kw);
  input.value = '';
  saveState();
  renderFilterKeywords();
  // Sync to profile form and server
  const profileInput = document.getElementById('profileSearchKeywords');
  if (profileInput) profileInput.value = profile.searchKeywords.join(', ');
  fetch('/api/search-keywords', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(profile.searchKeywords)
  }).catch(() => {});
}

function removeFilterKeyword(kw) {
  if (!profile.searchKeywords) return;
  profile.searchKeywords = profile.searchKeywords.filter(k => k !== kw);
  saveState();
  renderFilterKeywords();
  const profileInput = document.getElementById('profileSearchKeywords');
  if (profileInput) profileInput.value = profile.searchKeywords.join(', ');
  fetch('/api/search-keywords', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(profile.searchKeywords)
  }).catch(() => {});
}

// ── Saved Search Presets ───────────────────────────────────────
function captureFilterState() {
  return {
    search: document.getElementById('searchInput').value,
    types: getCheckedValues('filterType'),
    exps: getCheckedValues('filterExperience'),
    contracts: getCheckedValues('filterContract'),
    statuses: getCheckedValues('filterStatus'),
    sources: [...document.querySelectorAll('.source-toggle.active')].map(b => b.dataset.source),
    minRating: document.querySelector('input[name="minRating"]:checked')?.value || '',
    hideUnrated: document.getElementById('hideUnrated')?.checked || false,
    sort: document.querySelector('input[name="sortBy"]:checked')?.value || 'score-desc',
    useProfileFilters: document.getElementById('useProfileFilters')?.checked || false,
    showBlocked: document.getElementById('showBlocked')?.checked || false,
    hideOutsourcing: document.getElementById('hideOutsourcing')?.checked || false
  };
}

function applyFilterState(preset) {
  if (!preset) return;
  document.getElementById('searchInput').value = preset.search || '';

  // Checkboxes
  for (const [containerId, values] of [['filterType', preset.types], ['filterExperience', preset.exps], ['filterContract', preset.contracts], ['filterStatus', preset.statuses]]) {
    const container = document.getElementById(containerId);
    if (!container) continue;
    container.querySelectorAll('input[type="checkbox"]').forEach(cb => {
      cb.checked = (values || []).includes(cb.value);
    });
  }

  // Source toggles
  document.querySelectorAll('.source-toggle').forEach(btn => {
    btn.classList.toggle('active', (preset.sources || []).includes(btn.dataset.source));
  });

  // Radio buttons
  const ratingRadio = document.querySelector(`input[name="minRating"][value="${preset.minRating || ''}"]`);
  if (ratingRadio) ratingRadio.checked = true;
  const sortRadio = document.querySelector(`input[name="sortBy"][value="${preset.sort || 'score-desc'}"]`);
  if (sortRadio) sortRadio.checked = true;

  // Toggles
  const hideUnrated = document.getElementById('hideUnrated');
  if (hideUnrated) hideUnrated.checked = preset.hideUnrated || false;
  const useProfile = document.getElementById('useProfileFilters');
  if (useProfile) useProfile.checked = preset.useProfileFilters || false;
  const showBlocked = document.getElementById('showBlocked');
  if (showBlocked) showBlocked.checked = preset.showBlocked || false;
  const hideOutsourcing = document.getElementById('hideOutsourcing');
  if (hideOutsourcing) hideOutsourcing.checked = preset.hideOutsourcing || false;

  render();
}

function savePreset() {
  const name = prompt('Name for this search preset:');
  if (!name) return;
  const state = captureFilterState();
  state.name = name.trim();
  if (!profile.savedSearches) profile.savedSearches = [];
  profile.savedSearches.push(state);
  saveState();
  loadPresets();
}

function deletePreset() {
  const select = document.getElementById('searchPresets');
  const idx = parseInt(select.value);
  if (isNaN(idx)) return;
  profile.savedSearches.splice(idx, 1);
  saveState();
  loadPresets();
  select.value = '';
}

function loadPresets() {
  const select = document.getElementById('searchPresets');
  if (!select) return;
  const presets = profile.savedSearches || [];
  select.innerHTML = '<option value="">Saved searches...</option>' +
    presets.map((p, i) => `<option value="${i}">${esc(p.name)}</option>`).join('');
}

// ── Repeatable form entry helpers ──────────────────────────────
function renderWorkEntries() {
  const entries = profile.workHistory || [];
  document.getElementById('workHistoryEntries').innerHTML = entries.map((w, i) => `
    <div class="entry-card">
      <button class="btn-remove" onclick="removeEntry('workHistory', ${i})">&times;</button>
      <div class="entry-row">
        <input data-field="title" value="${esc(w.title)}" placeholder="Job title">
        <input data-field="company" value="${esc(w.company)}" placeholder="Company">
      </div>
      <div class="entry-row">
        <input data-field="from" value="${esc(w.from)}" placeholder="From (e.g. 2023)">
        <input data-field="to" value="${esc(w.to)}" placeholder="To (e.g. Present)">
      </div>
      <textarea data-field="description" rows="2" placeholder="Brief description of responsibilities">${esc(w.description)}</textarea>
    </div>
  `).join('');
}

function renderEducationEntries() {
  const entries = profile.education || [];
  document.getElementById('educationEntries').innerHTML = entries.map((e, i) => `
    <div class="entry-card">
      <button class="btn-remove" onclick="removeEntry('education', ${i})">&times;</button>
      <div class="entry-row">
        <input data-field="institution" value="${esc(e.institution)}" placeholder="Institution">
        <input data-field="degree" value="${esc(e.degree)}" placeholder="Degree / Field">
      </div>
      <div class="entry-row">
        <input data-field="from" value="${esc(e.from)}" placeholder="From">
        <input data-field="to" value="${esc(e.to)}" placeholder="To">
      </div>
    </div>
  `).join('');
}

function renderProjectEntries() {
  const entries = profile.projects || [];
  document.getElementById('projectEntries').innerHTML = entries.map((p, i) => `
    <div class="entry-card">
      <button class="btn-remove" onclick="removeEntry('projects', ${i})">&times;</button>
      <div class="entry-row">
        <input data-field="name" value="${esc(p.name)}" placeholder="Project name">
        <input data-field="techStack" value="${esc(p.techStack)}" placeholder="Tech stack">
      </div>
      <textarea data-field="description" rows="2" placeholder="What it does, key features">${esc(p.description)}</textarea>
      <input data-field="link" value="${esc(p.link)}" placeholder="Link (optional)">
    </div>
  `).join('');
}

function renderCertEntries() {
  const entries = profile.certifications || [];
  document.getElementById('certEntries').innerHTML = entries.map((c, i) => `
    <div class="entry-card">
      <button class="btn-remove" onclick="removeEntry('certifications', ${i})">&times;</button>
      <div class="entry-row">
        <input data-field="name" value="${esc(c.name)}" placeholder="Certification name">
        <input data-field="issuer" value="${esc(c.issuer)}" placeholder="Issuer">
      </div>
      <input data-field="date" value="${esc(c.date)}" placeholder="Date (e.g. 2025)">
    </div>
  `).join('');
}

function renderLanguageEntries() {
  const entries = profile.languages || [];
  document.getElementById('languageEntries').innerHTML = entries.map((l, i) => `
    <div class="entry-card">
      <button class="btn-remove" onclick="removeEntry('languages', ${i})">&times;</button>
      <div class="entry-row">
        <input data-field="language" value="${esc(l.language)}" placeholder="Language">
        <select data-field="level">
          <option value="native" ${l.level === 'native' ? 'selected' : ''}>Native</option>
          <option value="fluent" ${l.level === 'fluent' ? 'selected' : ''}>Fluent</option>
          <option value="intermediate" ${l.level === 'intermediate' ? 'selected' : ''}>Intermediate</option>
          <option value="basic" ${l.level === 'basic' ? 'selected' : ''}>Basic</option>
        </select>
      </div>
    </div>
  `).join('');
}

function renderSkillEntries() {
  const entries = profile.skills || [];
  document.getElementById('skillEntries').innerHTML = entries.map((s, i) => `
    <div class="entry-card">
      <button class="btn-remove" onclick="removeEntry('skills', ${i})">&times;</button>
      <div class="entry-row">
        <input data-field="name" value="${esc(s.name)}" placeholder="Skill name (e.g. Python)">
        <select data-field="level">
          <option value="expert" ${s.level === 'expert' ? 'selected' : ''}>Expert</option>
          <option value="proficient" ${s.level === 'proficient' ? 'selected' : ''}>Proficient</option>
          <option value="familiar" ${s.level === 'familiar' ? 'selected' : ''}>Familiar</option>
          <option value="learning" ${s.level === 'learning' ? 'selected' : ''}>Learning</option>
        </select>
      </div>
    </div>
  `).join('');
}

function addEntry(section) {
  if (!profile[section]) profile[section] = [];
  const templates = {
    workHistory: { title: '', company: '', from: '', to: '', description: '' },
    education: { institution: '', degree: '', from: '', to: '' },
    projects: { name: '', techStack: '', description: '', link: '' },
    certifications: { name: '', issuer: '', date: '' },
    languages: { language: '', level: 'intermediate' },
    skills: { name: '', level: 'proficient' }
  };
  profile[section].push({ ...templates[section] });
  const renderers = { workHistory: renderWorkEntries, education: renderEducationEntries, projects: renderProjectEntries, certifications: renderCertEntries, languages: renderLanguageEntries, skills: renderSkillEntries };
  renderers[section]();
}

function removeEntry(section, index) {
  if (!profile[section]) return;
  profile[section].splice(index, 1);
  const renderers = { workHistory: renderWorkEntries, education: renderEducationEntries, projects: renderProjectEntries, certifications: renderCertEntries, languages: renderLanguageEntries, skills: renderSkillEntries };
  renderers[section]();
}

function esc(str) {
  if (!str) return '';
  return str.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// GoWork rating → 4-tier color: 4+ green, 3+ amber, 2+ muted gray, <2 warning red
function ratingGradient(rating) {
  let hue, sat, lit;
  if (rating >= 4.0) {
    hue = 140; sat = 70; lit = 45;
  } else if (rating >= 3.0) {
    hue = 36; sat = 85; lit = 55;
  } else if (rating >= 2.0) {
    hue = 30; sat = 10; lit = 47;
  } else {
    hue = 15; sat = 100; lit = 55;
  }
  return `color: hsl(${hue}, ${sat}%, ${lit}%); background: hsla(${hue}, ${sat}%, ${lit}%, 0.12);`;
}

// Match score → gradient color (0% gray → 50% gold → 100% bright amber)
function scoreGradient(score) {
  let hue, sat, lit;
  if (score >= 80) {
    // Bright amber: hue ~36, sat 90-100%, lit 55-65%
    const t = (score - 80) / 20;
    hue = 36;
    sat = Math.round(90 + t * 10);
    lit = Math.round(55 + t * 10);
  } else if (score >= 50) {
    // Gold to amber: hue 43→36, sat 70→90%, lit 45→55%
    const t = (score - 50) / 29;
    hue = Math.round(43 - t * 7);
    sat = Math.round(70 + t * 20);
    lit = Math.round(45 + t * 10);
  } else {
    // Gray to gold: hue 43, sat 0→70%, lit 35→47%
    const t = score / 49;
    hue = 43;
    sat = Math.round(t * 70);
    lit = Math.round(35 + t * 12);
  }
  return `color: #1a1a1a; background: hsl(${hue}, ${sat}%, ${lit}%);`;
}

// Deterministic hash for company avatar color
function hashCode(str) {
  let hash = 0;
  for (let i = 0; i < (str || '').length; i++) {
    hash = ((hash << 5) - hash) + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

function companyAvatar(name) {
  const initial = (name || '?')[0].toUpperCase();
  const hue = hashCode(name) % 360;
  return `<span class="company-avatar" style="background:hsl(${hue},45%,35%)">${initial}</span>`;
}

// ── Match Scoring — skill/language fit (70%) + GoWork company rating (30%) ──
function computeMatchScore(job) {
  if (!profile.skills || profile.skills.length === 0) return null;

  const jobSkills = (job.skills || []).map(s =>
    typeof s === 'string' ? { name: s.toLowerCase(), level: null } : { name: (s.name || '').toLowerCase(), level: s.level }
  );
  if (jobSkills.length === 0) return null;

  // Separate tech skills from language requirements (CEFR levels like B2, C1)
  const langPattern = /^[ABC]\d/i;
  const techSkills = jobSkills.filter(s => !langPattern.test(s.level || ''));
  const langSkills = jobSkills.filter(s => langPattern.test(s.level || ''));

  // --- Tech skill matching (0-100) ---
  const profileSkillsNorm = (profile.skills || []).map(s => ({
    name: skillName(s).toLowerCase(),
    weight: profWeights[s.level] || 1.0
  }));
  const profileSkillsLower = profileSkillsNorm.map(s => s.name);
  let techScore = 0;
  let techMax = 0;

  for (const skill of techSkills) {
    const weight = skill.level === 'nice to have' ? 0.5 : 1.0;
    techMax += weight;
    const matchedProfile = profileSkillsNorm.find(ps => skill.name.includes(ps.name) || ps.name.includes(skill.name));
    if (matchedProfile) techScore += weight * matchedProfile.weight;
  }

  // --- Language matching (penalty for missing required languages) ---
  const profileLangs = {};
  for (const l of (profile.languages || [])) {
    profileLangs[l.language.toLowerCase()] = (l.level || '').toUpperCase();
  }

  const cefrOrder = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
  const cefrRank = (lvl) => {
    if (!lvl) return -1;
    const upper = lvl.toUpperCase();
    if (upper === 'NATIVE') return 6;
    if (upper === 'FLUENT') return 5;
    return cefrOrder.indexOf(upper);
  };

  let langPenalty = 0;
  let langCount = 0;
  for (const lang of langSkills) {
    langCount++;
    const profileLevel = profileLangs[lang.name] || '';
    const requiredRank = cefrRank(lang.level);
    const haveRank = cefrRank(profileLevel);

    if (haveRank >= requiredRank) {
      // Have the language at required level or above — no penalty
    } else if (haveRank >= 0) {
      // Have the language but at lower level — partial penalty
      langPenalty += 0.5;
    } else {
      // Don't have the language at all — full penalty
      langPenalty += 1.0;
    }
  }

  // Skill fit score (0-100)
  let skillFit;
  if (techMax > 0) {
    skillFit = (techScore / techMax) * 100;
  } else {
    skillFit = 50; // No tech skills listed — neutral
  }

  // Apply language penalty (each missing language -15 pts, capped at -30)
  if (langCount > 0) {
    const baseScore = skillFit;
    skillFit -= langPenalty * 15;
    skillFit = Math.max(skillFit, baseScore - 30);
  }
  skillFit = Math.max(0, Math.min(100, skillFit));

  // --- GoWork company rating (0-100) ---
  // 5.0 = 100, 4.0 = 75, 3.0 = 50, 2.0 = 25, 1.0 = 0
  let goworkScore;
  if (job.goworkRating) {
    goworkScore = Math.max(0, Math.min(100, (job.goworkRating - 1) * 25));
  } else {
    goworkScore = null; // Unknown — don't penalize
  }

  // --- Description signal analysis (bonus/penalty up to ±10) ---
  let descBonus = 0;
  const desc = (job.description || '').toLowerCase();
  if (desc.length > 50) {
    // Red flags: equity-only, unpaid, mandatory 5-day onsite
    if (/\b(unpaid|no salary|equity only|volunteer)\b/.test(desc)) descBonus -= 10;
    if (/\b(mandatory|required)\b.*\b(5 days?|on[- ]?site daily)\b/.test(desc)) descBonus -= 5;
    // Positive signals: mentions profile skills in description (beyond the skills array)
    const descSkillHits = profileSkillsLower.filter(ps => ps.length > 2 && desc.includes(ps)).length;
    if (descSkillHits >= 3) descBonus += 5;
    if (descSkillHits >= 5) descBonus += 5;
  }

  // --- Final blend: 70% skill fit + 30% GoWork ---
  let score;
  if (goworkScore !== null) {
    score = skillFit * 0.7 + goworkScore * 0.3;
  } else {
    // No GoWork data — score based on skill fit alone
    score = skillFit;
  }

  score += descBonus;

  // Boosted companies get +10 bonus (capped at 100)
  const boosted = isCompanyBoosted(job.company);
  if (boosted) score += 10;

  const finalScore = Math.max(0, Math.min(100, Math.round(score)));

  // Store breakdown for tooltip display
  job._scoreBreakdown = {
    techMatched: techScore,
    techTotal: techMax,
    skillFit: Math.round(skillFit),
    goworkRating: job.goworkRating || null,
    goworkScore: goworkScore !== null ? Math.round(goworkScore) : null,
    hasGowork: goworkScore !== null,
    langPenalty: Math.round(langPenalty * 15),
    descBonus,
    boosted
  };

  return finalScore;
}

function scoreTooltip(job) {
  const b = job._scoreBreakdown;
  if (!b) return `Score: ${job.matchScore || 0}%`;
  const parts = [];
  parts.push(`Skills: ${b.skillFit}% (${b.techMatched.toFixed(1)}/${b.techTotal.toFixed(1)} matched)`);
  if (b.langPenalty > 0) parts.push(`Lang penalty: -${b.langPenalty}`);
  if (b.hasGowork) parts.push(`Rating: ${b.goworkRating.toFixed(1)}/5 → ${b.goworkScore}%`);
  if (b.descBonus !== 0) parts.push(`Desc bonus: ${b.descBonus > 0 ? '+' : ''}${b.descBonus}`);
  if (b.boosted) parts.push(`Boosted: +10`);
  const blend = b.hasGowork ? `${b.skillFit}%×70% + ${b.goworkScore}%×30%` : `${b.skillFit}% (skills only)`;
  parts.push(`Blend: ${blend} = ${job.matchScore}%`);
  return parts.join(' | ');
}

function scoreAllJobs() {
  for (const job of jobs) {
    job.matchScore = computeMatchScore(job);
    const outsourcingResult = detectOutsourcing(job);
    job.isOutsourcing = outsourcingResult.isOutsourcing;
    job.outsourcingConfidence = outsourcingResult.confidence;
    job.outsourcingReason = outsourcingResult.reason;
  }
}

async function loadSkillClusters() {
  // Collect all unique skills from job listings
  const allSkills = new Set();
  jobs.forEach(j => (j.skills || []).forEach(s => {
    const n = (typeof s === 'string' ? s : s.name || '').toLowerCase().trim();
    if (n && n.length > 1) allSkills.add(n);
  }));

  if (allSkills.size < 5) return; // not enough skills to cluster

  try {
    const res = await fetch('/api/cluster-skills', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ skills: [...allSkills] })
    });
    const data = await res.json();
    if (data.clusters && Object.keys(data.clusters).length > 0) {
      aiSkillClusters = data.clusters;
      console.log(`[skills] Loaded ${Object.keys(aiSkillClusters).length} skill clusters${data.cached ? ' (cached)' : ' (AI-generated)'}`);
    }
  } catch {
    // API unavailable — hardcoded fallback will be used
  }
}

// ── Data loading ────────────────────────────────────────────────
async function loadData() {
  try {
    // Try live server API first
    const res = await fetch('/api/jobs');
    if (res.ok) {
      const data = await res.json();
      jobs = data.jobs || [];
      runs = data.runs || [];
    } else {
      throw new Error('API not available');
    }
  } catch (e) {
    // Fallback: try static JSON file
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
  loadState();
  scoreAllJobs();
  injectSourceLogos();
  loadProfileForm();
  render();
  // Load AI skill clusters then re-render skill gap (non-blocking)
  loadSkillClusters().then(() => renderSkillGap()).catch(() => {});
  // Auto-queue high-score jobs after data loads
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

// ── Clear all filters & active filter count ───────────────────
function clearAllFilters() {
  // Uncheck all filter checkboxes
  document.querySelectorAll('#filterPanel input[type="checkbox"]').forEach(cb => { cb.checked = false; });
  // Reset radio buttons to defaults
  const defaultRating = document.querySelector('input[name="minRating"][value=""]');
  if (defaultRating) defaultRating.checked = true;
  const defaultSort = document.querySelector('input[name="sortBy"][value="score-desc"]');
  if (defaultSort) defaultSort.checked = true;
  // Deactivate source toggles
  document.querySelectorAll('.source-toggle.active').forEach(btn => btn.classList.remove('active'));
  // Clear search input
  document.getElementById('searchInput').value = '';
  visibleCount = 50;
  updateFilterCountBadge();
  render();
}

function getActiveFilterCount() {
  let count = 0;
  // Checked checkboxes in filter panel
  count += document.querySelectorAll('#filterPanel input[type="checkbox"]:checked').length;
  // Non-default rating radio
  const rating = document.querySelector('input[name="minRating"]:checked');
  if (rating && rating.value !== '') count++;
  // Non-default sort radio
  const sort = document.querySelector('input[name="sortBy"]:checked');
  if (sort && sort.value !== 'score-desc') count++;
  // Active source toggles
  count += document.querySelectorAll('.source-toggle.active').length;
  // Non-empty search
  if (document.getElementById('searchInput').value.trim() !== '') count++;
  return count;
}

function updateFilterCountBadge() {
  const count = getActiveFilterCount();
  const badge = document.getElementById('filterCountBadge');
  if (!badge) return;
  if (count > 0) {
    badge.textContent = count;
    badge.style.display = 'inline-flex';
  } else {
    badge.style.display = 'none';
  }
}

// ── Filtering & sorting ────────────────────────────────────────
function getCheckedValues(containerId) {
  const container = document.getElementById(containerId);
  return [...container.querySelectorAll('input[type="checkbox"]:checked')].map(cb => cb.value);
}

function getFiltered() {
  const search = document.getElementById('searchInput').value.toLowerCase();
  const types = getCheckedValues('filterType');
  const exps = getCheckedValues('filterExperience');
  const contracts = getCheckedValues('filterContract');
  const statuses = getCheckedValues('filterStatus');
  const sources = [...document.querySelectorAll('.source-toggle.active')].map(b => b.dataset.source);
  const minRatingEl = document.querySelector('input[name="minRating"]:checked');
  const minRating = minRatingEl?.value ? parseFloat(minRatingEl.value) : null;
  const hideUnrated = document.getElementById('hideUnrated')?.checked;
  const sortRadio = document.querySelector('input[name="sortBy"]:checked');
  const sort = sortRadio ? sortRadio.value : 'score-desc';

  // Profile-based filters
  const profileMinSalary = profile.minSalary || 0;
  const profileType = profile.preferredType || 'any';
  const applyProfileFilters = document.getElementById('useProfileFilters')?.checked;

  // Company blacklist (hidden by default, toggle to show)
  const showBlocked = document.getElementById('showBlocked')?.checked;
  const hideOutsourcing = document.getElementById('hideOutsourcing')?.checked;

  let filtered = jobs.filter(job => {
    if (job.isDuplicate) return false;
    // Company blacklist — filter toggle (hidden by default)
    if (!showBlocked && (profile.blockedCompanies || []).some(
      bc => bc.toLowerCase() === (job.company || '').toLowerCase()
    )) return false;
    // Outsourcing filter
    if (hideOutsourcing && job.isOutsourcing) return false;
    if (types.length && !types.includes(job.type)) return false;
    if (exps.length && !exps.includes(job.experience)) return false;
    if (contracts.length && !contracts.includes(job.contractType)) return false;
    if (statuses.length) {
      if (!statuses.includes(job.status)) return false;
    } else {
      // No status filter selected — hide expired and hidden by default
      if (job.status === 'expired' || job.status === 'hidden') return false;
    }
    if (sources.length && !sources.includes(job.source)) return false;
    // Profile-based salary filter: only filter jobs with confirmed salary data
    if (applyProfileFilters && profileMinSalary > 0 && job.salaryMax && job.salaryMax < profileMinSalary) return false;
    // Profile-based work type filter
    if (applyProfileFilters && profileType !== 'any' && job.type !== profileType) return false;
    if (minRating || hideUnrated) {
      if (job.goworkRating) {
        if (minRating && job.goworkRating < minRating) return false;
      } else {
        if (hideUnrated) return false;
      }
    }
    if (search) {
      const haystack = [
        job.title, job.company, job.description,
        ...(job.skills || []).map(skillName)
      ].join(' ').toLowerCase();
      if (!haystack.includes(search)) return false;
    }
    return true;
  });

  // Sort
  const [field, dir] = sort.split('-');
  const mult = dir === 'desc' ? -1 : 1;
  filtered.sort((a, b) => {
    if (field === 'score') return ((a.matchScore || 0) - (b.matchScore || 0)) * mult;
    if (field === 'salary') {
      const aMid = a.salaryMin && a.salaryMax ? (a.salaryMin + a.salaryMax) / 2 : (a.salaryEstMin && a.salaryEstMax ? (a.salaryEstMin + a.salaryEstMax) / 2 : 0);
      const bMid = b.salaryMin && b.salaryMax ? (b.salaryMin + b.salaryMax) / 2 : (b.salaryEstMin && b.salaryEstMax ? (b.salaryEstMin + b.salaryEstMax) / 2 : 0);
      return (aMid - bMid) * mult;
    }
    if (field === 'date') return (new Date(a.postedDate) - new Date(b.postedDate)) * mult;
    return 0;
  });

  return filtered;
}

function updateFilterCounts() {
  const nonDup = jobs.filter(j => !j.isDuplicate);
  const counts = {};

  nonDup.forEach(j => {
    counts['type-' + j.type] = (counts['type-' + j.type] || 0) + 1;
    counts['exp-' + j.experience] = (counts['exp-' + j.experience] || 0) + 1;
    counts['contract-' + j.contractType] = (counts['contract-' + j.contractType] || 0) + 1;
    counts['status-' + j.status] = (counts['status-' + j.status] || 0) + 1;
    counts['source-' + j.source] = (counts['source-' + j.source] || 0) + 1;
    if (!j.goworkRating) counts['rating-unrated'] = (counts['rating-unrated'] || 0) + 1;
  });

  document.querySelectorAll('.filter-count').forEach(el => {
    const key = el.dataset.count;
    el.textContent = '(' + (counts[key] || 0) + ')';
  });
}

// ── Rendering ──────────────────────────────────────────────────
function render() {
  if (currentView === 'kanban') renderKanban();
  else if (currentView === 'cards') renderJobCards();
  else renderJobs();
  renderStats();
  renderApplicationAnalytics();
  renderRuns();
  renderTrends();
  renderSkillGap();
  renderAutoApply();
  renderHeaderStats();
  updateFilterCounts();
  updateFilterCountBadge();
}

function renderHeaderStats() {
  const total = jobs.filter(j => !j.isDuplicate).length;
  const applied = jobs.filter(j => j.status === 'applied').length;
  const interested = jobs.filter(j => j.status === 'interested').length;
  const bookmarked = bookmarks.size;

  document.getElementById('headerStats').innerHTML = `
    <div class="sidebar-stat">${total} jobs</div>
    <div class="sidebar-stat">${applied} applied</div>
    <div class="sidebar-stat">${interested} interested</div>
  `;
}

function renderExpiryBar(job, forModal = false) {
  if (!job.expiresAt) return '';
  const posted = new Date(job.postedDate);
  const expires = new Date(job.expiresAt);
  if (isNaN(posted) || isNaN(expires) || expires <= posted) return '';
  const now = new Date();
  const total = expires - posted;
  const elapsed = now - posted;
  const pct = Math.min(100, Math.max(0, (elapsed / total) * 100));
  const color = pct < 50 ? '#4caf50' : pct < 80 ? '#ff9800' : '#f44336';
  const daysLeft = Math.round((expires - now) / 86400000);
  const tooltip = daysLeft >= 0
    ? `Posted: ${formatDate(job.postedDate)} · Expires: ${formatDate(job.expiresAt)} · ${daysLeft} day${daysLeft !== 1 ? 's' : ''} left`
    : `Posted: ${formatDate(job.postedDate)} · Expires: ${formatDate(job.expiresAt)} · Expired ${Math.abs(daysLeft)} day${Math.abs(daysLeft) !== 1 ? 's' : ''} ago`;
  if (forModal) {
    return `<div class="expiry-bar-section" title="${esc(tooltip)}">
      <span class="expiry-bar-label">Listing age</span>
      <div class="expiry-bar-wrap expiry-bar-wrap--modal"><div class="expiry-bar-fill" style="width:${pct.toFixed(1)}%;background:${color}"></div></div>
    </div>`;
  }
  return `<div class="expiry-bar-wrap" title="${esc(tooltip)}"><div class="expiry-bar-fill" style="width:${pct.toFixed(1)}%;background:${color}"></div></div>`;
}

function renderJobs() {
  const filtered = getFiltered();
  const profileMinSalary = profile.minSalary || 0;
  const tbody = document.getElementById('jobsBody');
  const noResults = document.getElementById('noResults');

  if (filtered.length === 0) {
    tbody.innerHTML = '';
    noResults.style.display = 'block';
    return;
  }
  noResults.style.display = 'none';

  const paginated = filtered.slice(0, visibleCount);

  tbody.innerHTML = paginated.map(job => {
    const ms = job.matchScore || 0;
    const typeClass = `type-${job.type}`;
    const topSkills = (job.skills || []).slice(0, 3).map(s => skillName(s)).filter(Boolean);
    let salaryStr;
    if (job.salaryMin && job.salaryMax) {
      salaryStr = `${(job.salaryMin/1000).toFixed(0)}k–${(job.salaryMax/1000).toFixed(0)}k`;
    } else if (job.salaryEstMin && job.salaryEstMax) {
      salaryStr = `<span class="salary-est">~${(job.salaryEstMin/1000).toFixed(0)}k–${(job.salaryEstMax/1000).toFixed(0)}k</span><span class="salary-not-listed">Not listed</span>`;
    } else {
      salaryStr = '<span class="salary-not-listed">Not listed</span>';
    }
    const dateAge = getDateAge(job.postedDate);
    const dateClass = dateAge <= 1 ? 'date-fresh' : dateAge <= 5 ? 'date-recent' : 'date-old';
    const isBookmarked = bookmarks.has(job.id);
    const isExpired = job.status === 'expired';

    const belowFloor = profileMinSalary > 0 && job.salaryMax && job.salaryMax < profileMinSalary;
    const boosted = isCompanyBoosted(job.company);

    const genBadges = (job.generatedCV ? '<span class="gen-indicator" title="CV generated">CV</span>' : '') +
                      (job.coverLetter ? '<span class="gen-indicator" title="CL generated">CL</span>' : '');

    return `<tr data-id="${job.id}" class="${isExpired ? 'row-expired' : ''} ${boosted ? 'row-boosted' : ''}">
      <td class="col-score"><span class="score-pill" style="${scoreGradient(ms)}" title="${esc(scoreTooltip(job))}">${ms}%</span></td>
      <td class="col-title">
        <span class="job-title" onclick="openModal('${job.id}')">${esc(job.title)}</span>${genBadges}
        ${topSkills.length ? `<div class="inline-skills">${topSkills.map(s => `<span class="inline-skill">${esc(s)}</span>`).join('')}</div>` : ''}
      </td>
      <td class="col-company">${esc(job.company)}${boosted ? '<span class="boost-badge" title="Boosted company">&#9733;</span>' : ''}${job.isOutsourcing ? `<span class="outsourcing-badge" title="Likely outsourcing/staffing firm (${esc(job.outsourcingConfidence)}: ${esc(job.outsourcingReason)})">OUT</span>` : ''}${job.goworkRating
        ? `<a class="rating-badge" style="${ratingGradient(job.goworkRating)}" href="${esc(job.goworkUrl || '#')}" target="_blank" title="GoWork: ${job.goworkRating.toFixed(1)}/5 (${job.goworkReviewCount || 0} reviews)">${job.goworkRating.toFixed(1)}<span class="rating-count">(${job.goworkReviewCount || 0})</span></a>`
        : '<span class="rating-badge rating-niche" title="Not rated on GoWork — likely niche or international">Niche</span>'}</td>
      <td class="col-salary"><span class="salary">${salaryStr}</span>${belowFloor ? '<span class="salary-below" title="Below your minimum salary">&#9660;</span>' : ''} <span class="type-badge ${typeClass}">${capitalize(job.type)}</span></td>
      <td class="col-posted"><span class="${dateClass}">${formatDate(job.postedDate)}</span> <span class="source-inline" title="${esc(job.source)}">${getSourceLogo(job.source)}</span>${renderExpiryBar(job)}</td>
      <td class="col-status">
        <select class="status-select status-${job.status}" onchange="setStatus('${job.id}', this.value)">
          ${['new','interested','applied','interview','rejected','hidden','expired'].map(s =>
            `<option value="${s}" ${job.status === s ? 'selected' : ''}>${capitalize(s)}</option>`
          ).join('')}
        </select>
      </td>
      <td class="col-actions">
        <div class="actions">
          <button class="btn-action ${isBookmarked ? 'bookmarked' : ''}" onclick="toggleBookmark('${job.id}')" title="Bookmark">&#9733;</button>
          <button class="btn-action" onclick="openModal('${job.id}')" title="Details">View</button>
          <button class="btn-action btn-ai ${job.generatedCV ? 'has-generated' : ''}" onclick="openAICV('${job.id}')" title="${job.generatedCV ? 'View generated CV' : 'Generate AI CV'}">CV</button>
          <button class="btn-action btn-ai ${job.coverLetter ? 'has-generated' : ''}" onclick="openAICoverLetter('${job.id}')" title="${job.coverLetter ? 'View generated CL' : 'Generate AI Cover Letter'}">CL</button>
          <button class="btn-action btn-ai" id="send-cv-btn-${job.id}" onclick="event.stopPropagation(); sendCV('${job.id}')" title="Generate tailored CV + CL and apply">Send</button>
        </div>
      </td>
    </tr>`;
  }).join('');

  // Show more button
  const showMoreRow = document.getElementById('showMoreRow');
  if (showMoreRow) showMoreRow.remove();
  if (filtered.length > visibleCount) {
    const tr = document.createElement('tr');
    tr.id = 'showMoreRow';
    tr.innerHTML = `<td colspan="7" style="text-align:center;padding:12px">
      <button class="show-more-btn" onclick="showMoreJobs()">Show more (${filtered.length - visibleCount} remaining)</button>
    </td>`;
    tbody.appendChild(tr);
  }
}

function showMoreJobs() {
  visibleCount += 50;
  render();
}

// ── Card view ──────────────────────────────────────────────────
let currentView = 'table';

function renderJobCards() {
  const filtered = getFiltered();
  const container = document.getElementById('jobCards');
  const noResults = document.getElementById('noResults');

  if (filtered.length === 0) {
    container.innerHTML = '';
    noResults.style.display = 'block';
    return;
  }
  noResults.style.display = 'none';

  const paginated = filtered.slice(0, visibleCount);

  container.innerHTML = paginated.map(job => {
    const ms = job.matchScore || 0;
    const topSkills = (job.skills || []).slice(0, 5).map(s => skillName(s)).filter(Boolean);
    let salaryStr;
    if (job.salaryMin && job.salaryMax) {
      salaryStr = `${(job.salaryMin/1000).toFixed(0)}k–${(job.salaryMax/1000).toFixed(0)}k PLN`;
    } else {
      salaryStr = '';
    }

    return `<div class="job-card" onclick="openModal('${job.id}')">
      <div class="card-header">
        <div class="card-company-info">
          <span class="card-company">${esc(job.company)}</span>
          ${job.goworkRating
            ? `<span class="rating-badge rating-sm" style="${ratingGradient(job.goworkRating)}">${job.goworkRating.toFixed(1)}</span>`
            : '<span class="rating-badge rating-niche rating-sm">Niche</span>'}
        </div>
        <span class="score-pill" style="${scoreGradient(ms)}" title="${esc(scoreTooltip(job))}">${ms}%</span>
      </div>
      <h3 class="card-title">${esc(job.title)}</h3>
      <div class="card-meta">
        <span class="type-badge type-${esc(job.type)}">${capitalize(job.type)}</span>
        <span class="level-badge">${capitalize(job.experience)}</span>
        ${salaryStr ? `<span class="card-salary">${salaryStr}</span>` : ''}
        <span class="card-date">${formatDate(job.postedDate)}</span>
      </div>
      ${topSkills.length ? `<div class="card-skills">${topSkills.map(s => `<span class="inline-skill">${esc(s)}</span>`).join('')}</div>` : ''}
    </div>`;
  }).join('');

  // Show more button for card view
  if (filtered.length > visibleCount) {
    container.innerHTML += `<div style="width:100%;padding:12px 0">
      <button class="show-more-btn" onclick="showMoreJobs()">Show more (${filtered.length - visibleCount} remaining)</button>
    </div>`;
  }
}

function setView(view) {
  currentView = view;
  document.querySelectorAll('.view-btn').forEach(b => b.classList.toggle('active', b.dataset.view === view));
  document.getElementById('jobsTable').style.display = view === 'table' ? '' : 'none';
  document.getElementById('jobCards').style.display = view === 'cards' ? 'grid' : 'none';
  document.getElementById('jobKanban').style.display = view === 'kanban' ? 'flex' : 'none';
  if (view === 'kanban') renderKanban();
  else if (view === 'cards') renderJobCards();
  else renderJobs();
}

// ── Kanban Board View ──────────────────────────────────────────
function renderKanban() {
  const container = document.getElementById('jobKanban');
  if (!container) return;
  const filtered = getFiltered();

  const columns = [
    { status: 'new', title: 'New', color: 'var(--text-muted)' },
    { status: 'interested', title: 'Interested', color: '#4a9eff' },
    { status: 'applied', title: 'Applied', color: '#FFAD3A' },
    { status: 'interview', title: 'Interview', color: 'var(--purple)' },
    { status: 'rejected', title: 'Rejected', color: 'var(--red)' }
  ];

  const grouped = {};
  for (const col of columns) grouped[col.status] = [];
  for (const job of filtered) {
    if (grouped[job.status]) grouped[job.status].push(job);
  }

  container.innerHTML = columns.map(col => {
    const jobs = grouped[col.status] || [];
    return `<div class="kanban-column" data-status="${col.status}"
      ondragover="event.preventDefault(); this.classList.add('drag-over')"
      ondragleave="this.classList.remove('drag-over')"
      ondrop="kanbanDrop(event, '${col.status}'); this.classList.remove('drag-over')">
      <div class="kanban-header" style="border-color:${col.color}">
        <span>${col.title}</span>
        <span class="kanban-count">${jobs.length}</span>
      </div>
      <div class="kanban-cards">${jobs.length === 0 ? '' : jobs.map(job => {
          const ms = job.matchScore || 0;
          const salary = job.salaryMin && job.salaryMax
            ? `${(job.salaryMin/1000).toFixed(0)}k-${(job.salaryMax/1000).toFixed(0)}k`
            : '';
          return `<div class="kanban-card" draggable="true"
            ondragstart="event.dataTransfer.setData('text/plain','${job.id}'); this.classList.add('dragging')"
            ondragend="this.classList.remove('dragging')"
            onclick="openModal('${job.id}')">
            <div class="kanban-card-top">
              <span class="score-pill" style="${scoreGradient(ms)}" title="${esc(scoreTooltip(job))}">${ms}%</span>
              ${salary ? `<span class="kanban-salary">${salary}</span>` : ''}
            </div>
            <div class="kanban-card-title">${esc(job.title)}</div>
            <div class="kanban-card-company">${esc(job.company)}</div>
            <div class="kanban-card-meta">${esc(job.source)} &middot; ${formatDate(job.postedDate)}</div>
          </div>`;
        }).join('')}</div>
    </div>`;
  }).join('');
}

function kanbanDrop(event, newStatus) {
  event.preventDefault();
  const jobId = event.dataTransfer.getData('text/plain');
  if (jobId) setStatus(jobId, newStatus);
}

// ── Skill Gap Analysis ────────────────────────────────────────
function renderSkillGap() {
  const container = document.getElementById('skillGapContent');
  if (!container) return;

  const nonDup = jobs.filter(j => !j.isDuplicate && j.status !== 'expired');
  const profileSkillsLower = (profile.skills || []).map(s => skillName(s).toLowerCase());

  // Languages to exclude from skill gap (these are languages, not tech skills)
  const languageNames = new Set([
    'english', 'polish', 'german', 'french', 'spanish', 'italian', 'dutch',
    'russian', 'ukrainian', 'czech', 'swedish', 'norwegian', 'danish',
    'finnish', 'portuguese', 'japanese', 'chinese', 'korean', 'hindi',
    'arabic', 'turkish', 'hungarian', 'romanian', 'bulgarian', 'croatian',
    'angielski', 'polski', 'niemiecki', 'francuski', 'hiszpanski'
  ]);
  // Also exclude CEFR-style entries and generic terms
  const excludePatterns = /^[abc][12]$|^native$|^fluent$|^intermediate$|^basic$|^(any|other|none|see|description|required|preferred|nice to have)$/i;

  // Normalize skill names
  function normalizeSkill(s) {
    return s.toLowerCase().replace(/[-_]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  // Build cluster map from LLM-generated clusters (or hardcoded fallback)
  const clusterMap = {};
  if (aiSkillClusters && Object.keys(aiSkillClusters).length > 0) {
    for (const [canonical, variants] of Object.entries(aiSkillClusters)) {
      for (const variant of variants) {
        clusterMap[variant] = canonical;
      }
    }
  } else {
    // Minimal hardcoded fallback when API is unavailable
    const fallback = [
      ['ai', 'artificial intelligence', 'machine learning', 'ml', 'deep learning'],
      ['javascript', 'js'], ['typescript', 'ts'], ['react', 'react.js', 'reactjs'],
      ['node', 'node.js', 'nodejs'], ['python', 'python3'],
      ['postgres', 'postgresql'], ['kubernetes', 'k8s'],
      ['aws', 'amazon web services'], ['gcp', 'google cloud'],
      ['ci/cd', 'cicd', 'continuous integration'],
    ];
    for (const cluster of fallback) {
      for (const v of cluster) clusterMap[v] = cluster[0];
    }
  }

  function getCanonical(skill) {
    const norm = normalizeSkill(skill);
    return clusterMap[norm] || norm;
  }

  // Count all skills in job listings (excluding languages), clustered
  const skillCount = {};
  const skillDisplayName = {};
  const skillDisplayCount = {};

  nonDup.forEach(j => (j.skills || []).forEach(s => {
    const n = skillName(s).toLowerCase();
    if (!n || n.length <= 1) return;
    if (languageNames.has(n)) return;
    if (excludePatterns.test(n)) return;
    const canonical = getCanonical(n);
    skillCount[canonical] = (skillCount[canonical] || 0) + 1;
    if (!skillDisplayCount[canonical]) skillDisplayCount[canonical] = {};
    skillDisplayCount[canonical][n] = (skillDisplayCount[canonical][n] || 0) + 1;
  }));

  // Pick best display name per cluster (most frequent variant, title-cased)
  for (const [canonical, variants] of Object.entries(skillDisplayCount)) {
    const best = Object.entries(variants).sort((a, b) => b[1] - a[1])[0][0];
    skillDisplayName[canonical] = best.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  }

  const sorted = Object.entries(skillCount).sort((a, b) => b[1] - a[1]);
  const maxCount = sorted[0]?.[1] || 1;

  // Normalize and cluster profile skills
  const profileCanonicalized = (profile.skills || []).map(s => getCanonical(s));

  // Categorize
  const strengths = [];
  const gaps = [];
  const rare = [];

  for (const [canonical, count] of sorted) {
    const hasSkill = profileCanonicalized.includes(canonical);
    const display = skillDisplayName[canonical] || canonical;
    if (hasSkill && count >= 5) strengths.push({ skill: display, count });
    else if (!hasSkill && count >= 8) gaps.push({ skill: display, count });
    else if (hasSkill && count < 5) rare.push({ skill: display, count });
  }

  const renderList = (items, color, label) => {
    if (!items.length) return `<div class="skill-gap-empty">No ${label.toLowerCase()} found</div>`;
    return items.map((item, i) => {
      const pct = (item.count / maxCount) * 100;
      return `<div class="skill-gap-row">
        <span class="skill-gap-rank">${i + 1}</span>
        <span class="skill-gap-name">${esc(item.skill)}</span>
        <div class="skill-gap-bar-track">
          <div class="skill-gap-bar-fill" style="width:${pct}%;background:${color}"></div>
        </div>
        <span class="skill-gap-count">${item.count} jobs</span>
      </div>`;
    }).join('');
  };

  container.innerHTML = `
    <div class="skill-gap-grid">
      <div class="skill-gap-section">
        <h3 class="skill-gap-title" style="color:#FFAD3A">Your Strengths <span class="skill-gap-subtitle">${strengths.length} skills in demand</span></h3>
        ${renderList(strengths, '#FFAD3A', 'Strengths')}
      </div>
      <div class="skill-gap-section">
        <h3 class="skill-gap-title" style="color:var(--red)">Skills Gap <span class="skill-gap-subtitle">${gaps.length} to learn</span></h3>
        ${renderList(gaps, '#e5a033', 'Gaps')}
      </div>
      <div class="skill-gap-section">
        <h3 class="skill-gap-title" style="color:var(--purple)">Rare Skills You Have <span class="skill-gap-subtitle">${rare.length} niche advantages</span></h3>
        ${renderList(rare, 'var(--purple)', 'Rare skills')}
      </div>
    </div>
  `;
}

// ── Application Analytics ─────────────────────────────────────
function renderApplicationAnalytics() {
  const container = document.getElementById('applicationAnalytics');
  if (!container) return;

  const applied = jobs.filter(j => j.appliedAt);
  const interviewed = jobs.filter(j => j.interviewAt);
  const rejected = jobs.filter(j => j.rejectedAt);
  const interested = jobs.filter(j => j.status === 'interested');

  if (applied.length === 0) {
    container.innerHTML = '<div class="analytics-empty">No applications yet. Change a job\'s status to "Applied" to start tracking.</div>';
    return;
  }

  const interviewRate = applied.length ? Math.round((interviewed.length / applied.length) * 100) : 0;
  const stale = applied.filter(j => !j.interviewAt && !j.rejectedAt && daysSince(j.appliedAt) > 14).length;

  // Average response time
  const responseTimes = [...interviewed, ...rejected]
    .filter(j => j.appliedAt)
    .map(j => daysSince(j.appliedAt) - daysSince(j.interviewAt || j.rejectedAt));
  const avgResponse = responseTimes.length
    ? Math.round(responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length)
    : null;

  // Best sources (which portals lead to interviews)
  const sourceStats = {};
  for (const job of applied) {
    const src = job.source;
    if (!sourceStats[src]) sourceStats[src] = { applied: 0, interviews: 0 };
    sourceStats[src].applied++;
    if (job.interviewAt) sourceStats[src].interviews++;
  }

  const maxApplied = Math.max(...Object.values(sourceStats).map(s => s.applied), 1);

  // Funnel
  const funnelMax = Math.max(interested.length, applied.length, 1);

  container.innerHTML = `
    <div class="analytics-grid">
      <div class="analytics-metric">
        <div class="analytics-number">${applied.length}</div>
        <div class="analytics-label">Applied</div>
      </div>
      <div class="analytics-metric">
        <div class="analytics-number">${interviewed.length}</div>
        <div class="analytics-label">Interviews</div>
      </div>
      <div class="analytics-metric">
        <div class="analytics-number">${interviewRate}%</div>
        <div class="analytics-label">Interview rate</div>
      </div>
      <div class="analytics-metric">
        <div class="analytics-number ${stale > 0 ? 'analytics-warn' : ''}">${stale}</div>
        <div class="analytics-label">Stale (14+ days)</div>
      </div>
      ${avgResponse !== null ? `<div class="analytics-metric">
        <div class="analytics-number">${avgResponse}d</div>
        <div class="analytics-label">Avg response</div>
      </div>` : ''}
    </div>

    <div class="analytics-funnel">
      <div class="funnel-row">
        <span class="funnel-label">Interested</span>
        <div class="funnel-bar-track"><div class="funnel-bar-fill" style="width:${(interested.length / funnelMax) * 100}%;background:#4a9eff">${interested.length}</div></div>
      </div>
      <div class="funnel-row">
        <span class="funnel-label">Applied</span>
        <div class="funnel-bar-track"><div class="funnel-bar-fill" style="width:${(applied.length / funnelMax) * 100}%;background:#FFAD3A">${applied.length}</div></div>
      </div>
      <div class="funnel-row">
        <span class="funnel-label">Interview</span>
        <div class="funnel-bar-track"><div class="funnel-bar-fill" style="width:${(interviewed.length / funnelMax) * 100}%;background:var(--purple)">${interviewed.length}</div></div>
      </div>
      <div class="funnel-row">
        <span class="funnel-label">Rejected</span>
        <div class="funnel-bar-track"><div class="funnel-bar-fill" style="width:${(rejected.length / funnelMax) * 100}%;background:var(--red)">${rejected.length}</div></div>
      </div>
    </div>

    ${Object.keys(sourceStats).length > 0 ? `
    <h4 class="analytics-subtitle">By Source</h4>
    <div class="analytics-sources">
      ${Object.entries(sourceStats).sort((a, b) => b[1].applied - a[1].applied).map(([src, s]) => `
        <div class="source-stat-row">
          <span class="source-stat-name">${esc(src)}</span>
          <div class="source-stat-bar-track">
            <div class="source-stat-bar" style="width:${(s.applied / maxApplied) * 100}%">
              ${s.applied} applied${s.interviews ? `, ${s.interviews} interviews` : ''}
            </div>
          </div>
        </div>
      `).join('')}
    </div>` : ''}
  `;
}

function renderRuns() {
  const tbody = document.getElementById('runsBody');
  tbody.innerHTML = runs.map(run => `
    <tr>
      <td>${esc(String(run.timestamp || ''))}</td>
      <td>${esc(run.query || '')}</td>
      <td>${esc(run.source || '')}</td>
      <td><span class="type-badge type-${run.status === 'completed' ? 'remote' : 'hybrid'}">${esc(run.status || '')}</span></td>
      <td>${Number(run.found) || 0}</td>
      <td>${Number(run.qualified) || 0}</td>
      <td>${Number(run.duplicates) || 0}</td>
      <td>${Number(run.new) || 0}</td>
    </tr>
  `).join('');
}

function renderScraperHealth() {
  const sources = ['justjoin.it', 'nofluffjobs', 'pracuj.pl', 'bulldogjob', 'rocketjobs', 'linkedin', 'indeed'];
  const healthCards = sources.map(source => {
    const sourceRuns = runs.filter(r => r.source === source).slice(0, 2);
    const latest = sourceRuns[0];
    const previous = sourceRuns[1];

    if (!latest) return { source, status: 'unknown', found: 0, newJobs: 0, trend: 'none', lastRun: 'never' };

    const status = latest.status === 'failed' ? 'down'
      : latest.found === 0 ? 'down'
      : (previous && latest.found < previous.found * 0.5) ? 'degraded'
      : 'healthy';

    const trend = !previous ? 'none'
      : latest.new > previous.new ? 'up'
      : latest.new < previous.new ? 'down'
      : 'flat';

    return {
      source,
      status,
      found: latest.found,
      newJobs: latest.new,
      trend,
      lastRun: new Date(latest.timestamp).toLocaleString()
    };
  });

  const el = document.getElementById('scraperHealthGrid');
  if (!el) return;
  el.innerHTML = healthCards.map(h => `
    <div class="health-card health-${h.status}">
      <div class="health-header">
        <span class="health-dot"></span>
        <strong>${esc(h.source)}</strong>
      </div>
      <div class="health-stats">
        <span>Found: ${Number(h.found) || 0}</span>
        <span>New: ${Number(h.newJobs) || 0} ${h.trend === 'up' ? '&#9650;' : h.trend === 'down' ? '&#9660;' : '&#8594;'}</span>
      </div>
      <div class="health-time">${esc(h.lastRun || '')}</div>
    </div>
  `).join('');
}

function renderStats() {
  renderScraperHealth();
  const nonDup = jobs.filter(j => !j.isDuplicate);

  // Match score distribution
  const scoreGroups = { 'Strong (70%+)': 0, 'Moderate (40-69%)': 0, 'Low (<40%)': 0, 'Unscored': 0 };
  nonDup.forEach(j => {
    const ms = j.matchScore;
    if (ms == null) scoreGroups['Unscored']++;
    else if (ms >= 70) scoreGroups['Strong (70%+)']++;
    else if (ms >= 40) scoreGroups['Moderate (40-69%)']++;
    else scoreGroups['Low (<40%)']++;
  });

  // Type distribution
  const types = {};
  nonDup.forEach(j => { types[j.type] = (types[j.type] || 0) + 1; });

  // Experience distribution
  const levels = {};
  nonDup.forEach(j => { levels[j.experience] = (levels[j.experience] || 0) + 1; });

  // Top skills
  const skillCount = {};
  nonDup.forEach(j => (j.skills || []).forEach(s => { const n = skillName(s); if (n) skillCount[n] = (skillCount[n] || 0) + 1; }));
  const topSkills = Object.entries(skillCount).sort((a, b) => b[1] - a[1]).slice(0, 10);
  const maxSkillCount = topSkills[0]?.[1] || 1;

  // Salary stats
  const withSalary = nonDup.filter(j => j.salaryMax);
  const avgMin = withSalary.length ? Math.round(withSalary.reduce((s, j) => s + j.salaryMin, 0) / withSalary.length) : 0;
  const avgMax = withSalary.length ? Math.round(withSalary.reduce((s, j) => s + j.salaryMax, 0) / withSalary.length) : 0;
  const highest = withSalary.length ? Math.max(...withSalary.map(j => j.salaryMax)) : 0;

  // Companies
  const companies = {};
  nonDup.forEach(j => { companies[j.company] = (companies[j.company] || 0) + 1; });
  const topCompanies = Object.entries(companies).sort((a, b) => b[1] - a[1]).slice(0, 8);

  // Status breakdown
  const statuses = {};
  nonDup.forEach(j => { statuses[j.status] = (statuses[j.status] || 0) + 1; });

  document.getElementById('statsGrid').innerHTML = `
    <div class="stat-card">
      <h3>Total Jobs</h3>
      <div class="stat-number">${nonDup.length}</div>
      <div class="stat-detail">${jobs.filter(j => j.isDuplicate).length} duplicates hidden</div>
    </div>

    <div class="stat-card">
      <h3>Salary Range (PLN/mo)</h3>
      <div class="stat-number">${(avgMin/1000).toFixed(0)}k–${(avgMax/1000).toFixed(0)}k</div>
      <div class="stat-detail">Average range &middot; Highest: ${(highest/1000).toFixed(0)}k PLN</div>
    </div>

    <div class="stat-card">
      <h3>Score Distribution</h3>
      <ul class="stat-list">
        ${Object.entries(scoreGroups).map(([k, v]) => `<li><span>${k}</span><span>${v}</span></li>`).join('')}
      </ul>
    </div>

    <div class="stat-card">
      <h3>Work Type</h3>
      <ul class="stat-list">
        ${Object.entries(types).map(([k, v]) => `<li><span>${capitalize(k)}</span><span>${v}</span></li>`).join('')}
      </ul>
    </div>

    <div class="stat-card">
      <h3>Experience Level</h3>
      <ul class="stat-list">
        ${Object.entries(levels).map(([k, v]) => `<li><span>${capitalize(k)}</span><span>${v}</span></li>`).join('')}
      </ul>
    </div>

    <div class="stat-card">
      <h3>Application Status</h3>
      <ul class="stat-list">
        ${Object.entries(statuses).map(([k, v]) => `<li><span>${capitalize(k)}</span><span>${v}</span></li>`).join('')}
      </ul>
    </div>

    <div class="stat-card">
      <h3>Top Skills In Demand</h3>
      <ul class="stat-list">
        ${topSkills.map(([skill, count]) => `
          <li>
            <span>${esc(skill)}</span>
            <div class="stat-bar-container">
              <div class="stat-bar" style="width:${(count/maxSkillCount)*80}px"></div>
              <span>${count}</span>
            </div>
          </li>
        `).join('')}
      </ul>
    </div>

    <div class="stat-card">
      <h3>Companies</h3>
      <ul class="stat-list">
        ${topCompanies.map(([c, v]) => `<li><span>${esc(c)}</span><span>${v}</span></li>`).join('')}
      </ul>
    </div>
  `;
}

// ── Trends ──────────────────────────────────────────────────────
function renderTrends() {
  const nonDup = jobs.filter(j => !j.isDuplicate);
  const profileSkillsLower = (profile.skills || []).map(s => skillName(s).toLowerCase());

  // ── Salary by experience level ──
  const salaryByLevel = {};
  for (const j of nonDup) {
    if (!j.salaryMin || !j.salaryMax) continue;
    const lvl = j.experience || 'mid';
    if (!salaryByLevel[lvl]) salaryByLevel[lvl] = [];
    salaryByLevel[lvl].push((j.salaryMin + j.salaryMax) / 2);
  }
  const salaryMaxAvg = Math.max(...Object.values(salaryByLevel).map(arr => arr.reduce((a, b) => a + b, 0) / arr.length), 1);

  // ── Top hiring companies ──
  const companyCount = {};
  nonDup.forEach(j => { if (j.company) companyCount[j.company] = (companyCount[j.company] || 0) + 1; });
  const topCompanies = Object.entries(companyCount).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const maxCompany = topCompanies[0]?.[1] || 1;

  // ── Work type distribution ──
  const typeCount = { remote: 0, hybrid: 0, onsite: 0 };
  nonDup.forEach(j => { if (typeCount[j.type] !== undefined) typeCount[j.type]++; });
  const typeTotal = Math.max(Object.values(typeCount).reduce((a, b) => a + b, 0), 1);

  // ── Source distribution ──
  const sourceCount = {};
  nonDup.forEach(j => { sourceCount[j.source] = (sourceCount[j.source] || 0) + 1; });
  const topSources = Object.entries(sourceCount).sort((a, b) => b[1] - a[1]);
  const maxSource = topSources[0]?.[1] || 1;

  // ── Skill demand (enhanced with recent trend indicator) ──
  const skillCount = {};
  const recentSkillCount = {};
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  nonDup.forEach(j => {
    const isRecent = new Date(j.postedDate).getTime() > weekAgo;
    (j.skills || []).forEach(s => {
      const n = skillName(s);
      if (n) {
        skillCount[n] = (skillCount[n] || 0) + 1;
        if (isRecent) recentSkillCount[n] = (recentSkillCount[n] || 0) + 1;
      }
    });
  });
  const sorted = Object.entries(skillCount).sort((a, b) => b[1] - a[1]).slice(0, 30);
  const max = sorted[0]?.[1] || 1;

  document.getElementById('trendsContent').innerHTML = `
    <div class="trends-dashboard">
      <div class="trend-section">
        <h4>Salary by Level</h4>
        ${['intern', 'junior', 'mid', 'senior'].map(lvl => {
          const arr = salaryByLevel[lvl] || [];
          if (!arr.length) return '';
          const avg = Math.round(arr.reduce((a, b) => a + b, 0) / arr.length);
          const pct = (avg / salaryMaxAvg) * 100;
          return `<div class="trend-row">
            <span class="trend-label">${capitalize(lvl)}</span>
            <div class="trend-bar-track"><div class="trend-bar-fill" style="width:${pct}%;background:#FCC025"></div></div>
            <span class="trend-count">${(avg/1000).toFixed(0)}k PLN</span>
          </div>`;
        }).join('')}
      </div>

      <div class="trend-section">
        <h4>Work Type Split</h4>
        <div class="type-split-bar">
          <div class="type-split-seg" style="width:${(typeCount.remote/typeTotal)*100}%;background:#4a9eff" title="Remote ${typeCount.remote}">Remote ${Math.round((typeCount.remote/typeTotal)*100)}%</div>
          <div class="type-split-seg" style="width:${(typeCount.hybrid/typeTotal)*100}%;background:#f0c040" title="Hybrid ${typeCount.hybrid}">Hybrid ${Math.round((typeCount.hybrid/typeTotal)*100)}%</div>
          <div class="type-split-seg" style="width:${(typeCount.onsite/typeTotal)*100}%;background:#e57373" title="Onsite ${typeCount.onsite}">Onsite ${Math.round((typeCount.onsite/typeTotal)*100)}%</div>
        </div>
      </div>

      <div class="trend-section">
        <h4>Top Hiring Companies</h4>
        ${topCompanies.map(([name, count]) => `<div class="trend-row">
          <span class="trend-label">${esc(name)}</span>
          <div class="trend-bar-track"><div class="trend-bar-fill" style="width:${(count/maxCompany)*100}%"></div></div>
          <span class="trend-count">${count}</span>
        </div>`).join('')}
      </div>

      <div class="trend-section">
        <h4>Sources</h4>
        ${topSources.map(([name, count]) => `<div class="trend-row">
          <span class="trend-label">${esc(name)}</span>
          <div class="trend-bar-track"><div class="trend-bar-fill" style="width:${(count/maxSource)*100}%"></div></div>
          <span class="trend-count">${count}</span>
        </div>`).join('')}
      </div>

      <div class="trend-section trend-section-wide">
        <h4>Skill Demand</h4>
        ${sorted.map(([skill, count]) => {
          const pct = (count / max) * 100;
          const isMatch = profileSkillsLower.some(ps =>
            skill.toLowerCase().includes(ps) || ps.includes(skill.toLowerCase())
          );
          const recent = recentSkillCount[skill] || 0;
          const recentPct = nonDup.length ? (recent / Math.max(nonDup.filter(j => new Date(j.postedDate).getTime() > weekAgo).length, 1)) : 0;
          const overallPct = count / nonDup.length;
          const trending = recentPct > overallPct * 1.3 ? ' &#9650;' : recentPct < overallPct * 0.7 ? ' &#9660;' : '';
          return `<div class="trend-row">
            <span class="trend-label ${isMatch ? 'trend-match' : ''}">${esc(skill)}${trending}</span>
            <div class="trend-bar-track">
              <div class="trend-bar-fill ${isMatch ? 'trend-bar-match' : ''}" style="width:${pct}%"></div>
            </div>
            <span class="trend-count">${count}</span>
          </div>`;
        }).join('')}
        ${profileSkillsLower.length ? '<p class="trend-legend">Highlighted = your skills. &#9650; trending up, &#9660; trending down (vs last 7 days).</p>' : ''}
      </div>
    </div>
  `;
}

// ── Language toggle ─────────────────────────────────────────────
function setGenLanguage(lang) {
  genLanguage = lang;
  document.querySelectorAll('.lang-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.lang === lang);
  });
}

function langToggleHTML() {
  return `<div class="lang-toggle">
    <button class="lang-btn ${genLanguage === 'en' ? 'active' : ''}" data-lang="en" onclick="setGenLanguage('en')">EN</button>
    <button class="lang-btn ${genLanguage === 'pl' ? 'active' : ''}" data-lang="pl" onclick="setGenLanguage('pl')">PL</button>
  </div>`;
}

// ── AI Cover Letter ─────────────────────────────────────────────
let currentCLJobId = null;

function openAICoverLetter(id) {
  const job = jobs.find(j => j.id === id);
  if (!job) return;
  currentCLJobId = id;

  const modal = document.getElementById('coverLetterModal');
  const body = document.getElementById('coverLetterBody');

  // If already generated, show it — don't auto-generate
  if (job.coverLetter) {
    renderCLOutput(job);
  } else {
    body.innerHTML = `
      <h2>AI Cover Letter ${langToggleHTML()}</h2>
      <div class="cover-letter-meta">
        <strong>${esc(job.title)}</strong> at ${esc(job.company)}
      </div>
      <p class="section-desc">Generate a tailored cover letter for this position. This uses the Claude API (~$0.006 per generation).</p>
      <div class="cover-letter-actions">
        <button class="btn-primary" onclick="generateCoverLetter('${job.id}')">Generate Cover Letter</button>
      </div>
      ${getReusableCLs(job.id).length ? `
      <div class="cv-reuse-section" style="margin-top:12px">
        <h3 class="cv-option-title">Or reuse an existing cover letter</h3>
        <p class="cv-option-desc">Adapt a previously generated CL — free, no API call.</p>
        <div class="cv-reuse-list">
          ${getReusableCLs(job.id).map(j => `
            <div class="cv-reuse-item" onclick="reuseCL('${esc(j.id)}', '${esc(job.id)}')">
              <div class="cv-reuse-title">${esc(j.title)} at ${esc(j.company)}</div>
              <div class="cv-reuse-meta">${(j.coverLetterLang || '?').toUpperCase()}</div>
            </div>
          `).join('')}
        </div>
      </div>` : ''}
    `;
  }
  modal.style.display = 'flex';
}

function renderCLOutput(job) {
  const body = document.getElementById('coverLetterBody');
  const lang = job.coverLetterLang || '?';
  body.innerHTML = `
    <h2>AI Cover Letter ${langToggleHTML()}</h2>
    <div class="cover-letter-meta">
      <strong>${esc(job.title)}</strong> at ${esc(job.company)}
      <span class="gen-lang-indicator">Generated in ${lang.toUpperCase()}</span>
    </div>
    <div class="cover-letter-output">
      <pre id="coverLetterText">${esc(job.coverLetter)}</pre>
    </div>
    <div class="cover-letter-actions">
      <button class="btn-primary" onclick="copyCoverLetter()">Copy to Clipboard</button>
      <button class="btn-secondary" onclick="generateCoverLetter('${job.id}')">Regenerate (${genLanguage.toUpperCase()})</button>
    </div>
  `;
}

async function generateCoverLetter(id) {
  const job = jobs.find(j => j.id === id);
  if (!job) return;

  const body = document.getElementById('coverLetterBody');
  body.innerHTML = `
    <h2>AI Cover Letter ${langToggleHTML()}</h2>
    <div class="cover-letter-meta">
      <strong>${esc(job.title)}</strong> at ${esc(job.company)}
    </div>
    <div class="generating-indicator">Generating tailored cover letter (${genLanguage.toUpperCase()})...</div>
  `;

  try {
    const res = await fetch('/api/generate-cover-letter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile, job, language: genLanguage })
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Server error' }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }

    const data = await res.json();
    job.coverLetter = data.coverLetter;
    job.coverLetterLang = genLanguage;
    saveState();
    renderCLOutput(job);
  } catch (err) {
    body.innerHTML = `
      <h2>AI Cover Letter</h2>
      <div class="error-message">Failed to generate: ${esc(err.message)}<br><small>Make sure the server is running and ANTHROPIC_API_KEY is set in .env</small></div>
      <div class="cover-letter-actions">
        <button class="btn-secondary" onclick="closeCoverLetterModal()">Close</button>
      </div>
    `;
  }
}

function copyCoverLetter() {
  const text = document.getElementById('coverLetterText').textContent;
  navigator.clipboard.writeText(text).then(() => {
    const btn = document.querySelector('.cover-letter-actions .btn-primary');
    btn.textContent = 'Copied!';
    setTimeout(() => { btn.textContent = 'Copy to Clipboard'; }, 1500);
  });
}

function closeCoverLetterModal() {
  document.getElementById('coverLetterModal').style.display = 'none';
}

// ── AI CV Generator ─────────────────────────────────────────────
function openAICV(id) {
  const job = jobs.find(j => j.id === id);
  if (!job) return;

  const modal = document.getElementById('cvModal');
  const body = document.getElementById('cvModalBody');

  // If already generated, show it
  if (job.generatedCV) {
    body.innerHTML = `
      <h2>Generated CV ${langToggleHTML()}</h2>
      <div class="cover-letter-meta">
        <strong>${esc(job.title)}</strong> at ${esc(job.company)}
        <span class="gen-lang-indicator">Generated in ${(job.generatedCVLang || '?').toUpperCase()}</span>
      </div>
      <div class="cover-letter-output">
        <pre id="cvText">${esc(job.generatedCV)}</pre>
      </div>
      ${job.cvTailoringNotes ? `
      <details class="cv-tailoring-notes">
        <summary>Tailoring Notes</summary>
        <pre class="cv-notes-content">${esc(job.cvTailoringNotes)}</pre>
      </details>` : ''}
      <div class="cover-letter-actions">
        <button class="btn-primary" onclick="copyCV()">Copy to Clipboard</button>
        <button class="btn-secondary" onclick="downloadCV('${esc(job.company)}')">Download .txt</button>
        ${job.generatedCVPdf ? `<button class="btn-secondary" onclick="downloadCVPdf('${esc(job.id)}')">Download PDF</button>` : ''}
        <button class="btn-secondary" onclick="showCVGenerator('${job.id}')">Regenerate</button>
      </div>
    `;
  } else {
    showCVGenerator(id);
    return;
  }
  modal.style.display = 'flex';
}

function showCVGenerator(id) {
  const job = jobs.find(j => j.id === id);
  if (!job) return;

  const modal = document.getElementById('cvModal');
  const body = document.getElementById('cvModalBody');

  body.innerHTML = `
    <h2>Generate Tailored CV ${langToggleHTML()}</h2>
    <div class="cover-letter-meta">
      <strong>${esc(job.title)}</strong> at ${esc(job.company)}
    </div>

    <div class="cv-options-grid">
      <div class="cv-option-group">
        <h3 class="cv-option-title">CV Format</h3>
        <p class="cv-option-desc">How your experience is organized</p>
        <div class="cv-option-cards" id="formatCards">
          <div class="cv-option-card selected" data-value="chronological" onclick="selectCVOption(this, 'format')">
            <div class="cv-option-card-title">Chronological</div>
            <div class="cv-option-card-preview">
              <div class="preview-block">
                <div class="preview-header"></div>
                <div class="preview-section-title"></div>
                <div class="preview-line w80"></div>
                <div class="preview-line w60"></div>
                <div class="preview-section-title"></div>
                <div class="preview-line w70"></div>
                <div class="preview-line w50"></div>
                <div class="preview-section-title"></div>
                <div class="preview-line w60"></div>
              </div>
            </div>
            <div class="cv-option-card-desc">Jobs listed newest first. Best when you have a clear career progression.</div>
          </div>
          <div class="cv-option-card" data-value="functional" onclick="selectCVOption(this, 'format')">
            <div class="cv-option-card-title">Functional</div>
            <div class="cv-option-card-preview">
              <div class="preview-block">
                <div class="preview-header"></div>
                <div class="preview-section-title accent"></div>
                <div class="preview-line w90"></div>
                <div class="preview-line w80"></div>
                <div class="preview-line w70"></div>
                <div class="preview-section-title accent"></div>
                <div class="preview-line w80"></div>
                <div class="preview-line w60"></div>
              </div>
            </div>
            <div class="cv-option-card-desc">Grouped by skills, not timeline. Best for career changers — highlights what you can do.</div>
          </div>
          <div class="cv-option-card" data-value="hybrid" onclick="selectCVOption(this, 'format')">
            <div class="cv-option-card-title">Hybrid</div>
            <div class="cv-option-card-preview">
              <div class="preview-block">
                <div class="preview-header"></div>
                <div class="preview-section-title accent"></div>
                <div class="preview-line w80"></div>
                <div class="preview-line w70"></div>
                <div class="preview-section-title"></div>
                <div class="preview-line w60"></div>
                <div class="preview-section-title"></div>
                <div class="preview-line w50"></div>
              </div>
            </div>
            <div class="cv-option-card-desc">Skills summary up top, then work history. Best of both — recommended for most people.</div>
          </div>
        </div>
      </div>

      <div class="cv-option-group">
        <h3 class="cv-option-title">Template Design</h3>
        <p class="cv-option-desc">Visual style of the PDF</p>
        <div class="cv-option-cards" id="templateCards">
          <div class="cv-option-card selected" data-value="classic" onclick="selectCVOption(this, 'template')">
            <div class="cv-option-card-title">Classic</div>
            <div class="cv-option-card-preview">
              <div class="preview-block preview-classic">
                <div class="preview-photo-small"></div>
                <div class="preview-name-serif"></div>
                <div class="preview-divider"></div>
                <div class="preview-section-title"></div>
                <div class="preview-line w80"></div>
                <div class="preview-line w60"></div>
                <div class="preview-section-title"></div>
                <div class="preview-line w70"></div>
              </div>
            </div>
            <div class="cv-option-card-desc">Single column, serif headers, subtle dividers. Traditional and universally safe.</div>
          </div>
          <div class="cv-option-card" data-value="modern" onclick="selectCVOption(this, 'template')">
            <div class="cv-option-card-title">Modern</div>
            <div class="cv-option-card-preview">
              <div class="preview-block preview-modern">
                <div class="preview-topbar">
                  <div class="preview-photo-small light"></div>
                  <div class="preview-topbar-lines">
                    <div class="preview-line-light w60"></div>
                    <div class="preview-line-light w40"></div>
                  </div>
                  <div class="preview-tags">
                    <span class="preview-tag"></span><span class="preview-tag"></span><span class="preview-tag"></span>
                  </div>
                </div>
                <div class="preview-body-modern">
                  <div class="preview-section-blue"></div>
                  <div class="preview-line w80"></div>
                  <div class="preview-line w60"></div>
                  <div class="preview-section-blue"></div>
                  <div class="preview-line w70"></div>
                </div>
              </div>
            </div>
            <div class="cv-option-card-desc">Dark header bar with skill tags. Blue accents, professional tech look.</div>
          </div>
          <div class="cv-option-card" data-value="minimal" onclick="selectCVOption(this, 'template')">
            <div class="cv-option-card-title">Minimal</div>
            <div class="cv-option-card-preview">
              <div class="preview-block preview-minimal">
                <div class="preview-name-mono"></div>
                <div class="preview-line-faint w40"></div>
                <div style="height:10px"></div>
                <div class="preview-section-faint"></div>
                <div class="preview-line w70"></div>
                <div class="preview-line w50"></div>
                <div style="height:8px"></div>
                <div class="preview-section-faint"></div>
                <div class="preview-line w60"></div>
              </div>
            </div>
            <div class="cv-option-card-desc">Developer aesthetic. Monospace headers, maximum whitespace, grayscale photo.</div>
          </div>
        </div>
      </div>
    </div>

    <div class="cv-generate-bar">
      <button class="btn-primary" id="generateCVBtn" onclick="generateCV('${job.id}')">Generate CV</button>
      <span class="section-desc">Uses Claude Sonnet (~$0.033). Generates text + PDF.</span>
    </div>

    ${getReusableCVs(job.id).length ? `
    <div class="cv-reuse-section">
      <h3 class="cv-option-title">Or reuse an existing CV</h3>
      <p class="cv-option-desc">These CVs were generated for other jobs and may fit this one too — free, no API call.</p>
      <div class="cv-reuse-list">
        ${getReusableCVs(job.id).map(j => `
          <div class="cv-reuse-item" onclick="reuseCV('${esc(j.id)}', '${esc(job.id)}')">
            <div class="cv-reuse-title">${esc(j.title)} at ${esc(j.company)}</div>
            <div class="cv-reuse-meta">${(j.generatedCVLang || '?').toUpperCase()} &middot; ${j.generatedCV.length} chars</div>
          </div>
        `).join('')}
      </div>
    </div>` : ''}

    <div id="cvOutput"></div>
  `;
  modal.style.display = 'flex';
}

async function generateCV(id) {
  const job = jobs.find(j => j.id === id);
  if (!job) return;

  const format = document.querySelector('#formatCards .cv-option-card.selected')?.dataset.value || 'chronological';
  const template = document.querySelector('#templateCards .cv-option-card.selected')?.dataset.value || 'classic';
  const btn = document.getElementById('generateCVBtn');
  const output = document.getElementById('cvOutput');

  btn.disabled = true;
  btn.textContent = 'Generating...';
  output.innerHTML = '<div class="generating-indicator">Crafting your tailored CV + PDF...</div>';

  try {
    // Use the PDF endpoint to get both text and PDF
    const res = await fetch('/api/generate-cv-pdf', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile, job, format, language: genLanguage, jobId: job.id, template })
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Server error' }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }

    const data = await res.json();
    // Save to job state
    job.generatedCV = data.cvText;
    job.generatedCVLang = genLanguage;
    job.generatedCVPdf = data.pdfPath;
    job.cvTailoringNotes = data.tailoringNotes || null;
    job.cvFilenameSuggestion = data.filenameSuggestion || null;
    saveState();

    output.innerHTML = `
      <div class="cover-letter-output">
        <pre id="cvText">${esc(data.cvText)}</pre>
      </div>
      ${data.tailoringNotes ? `
      <details class="cv-tailoring-notes">
        <summary>Tailoring Notes</summary>
        <pre class="cv-notes-content">${esc(data.tailoringNotes)}</pre>
      </details>` : ''}
      <div class="cover-letter-actions">
        <button class="btn-primary" onclick="copyCV()">Copy to Clipboard</button>
        <button class="btn-secondary" onclick="downloadCV('${esc(job.company)}')">Download .txt</button>
        <button class="btn-secondary" onclick="downloadCVPdf('${esc(job.id)}')">Download PDF</button>
        <button class="btn-secondary" onclick="generateCV('${job.id}')">Regenerate</button>
      </div>
    `;
  } catch (err) {
    output.innerHTML = `<div class="error-message">Failed to generate: ${esc(err.message)}<br><small>Make sure the server is running and ANTHROPIC_API_KEY is set in .env</small></div>`;
  }

  btn.disabled = false;
  btn.textContent = 'Generate CV';
}

function getReusableCLs(excludeJobId) {
  return jobs.filter(j => j.coverLetter && j.id !== excludeJobId).slice(0, 8);
}

function reuseCL(sourceJobId, targetJobId) {
  const source = jobs.find(j => j.id === sourceJobId);
  const target = jobs.find(j => j.id === targetJobId);
  if (!source?.coverLetter || !target) return;

  target.coverLetter = source.coverLetter;
  target.coverLetterLang = source.coverLetterLang;
  saveState();
  showToast(`Cover letter reused from "${source.title}" — no API cost`, 'success');
  renderCLOutput(target);
}

function getReusableCVs(excludeJobId) {
  return jobs.filter(j => j.generatedCV && j.id !== excludeJobId).slice(0, 8);
}

function reuseCV(sourceJobId, targetJobId) {
  const source = jobs.find(j => j.id === sourceJobId);
  const target = jobs.find(j => j.id === targetJobId);
  if (!source?.generatedCV || !target) return;

  target.generatedCV = source.generatedCV;
  target.generatedCVLang = source.generatedCVLang;
  target.generatedCVPdf = source.generatedCVPdf;
  saveState();
  showToast(`CV reused from "${source.title}" — no API cost`, 'success');
  openAICV(targetJobId);
}

function selectCVOption(card, group) {
  const container = group === 'format' ? document.getElementById('formatCards') : document.getElementById('templateCards');
  if (!container) return;
  container.querySelectorAll('.cv-option-card').forEach(c => c.classList.remove('selected'));
  card.classList.add('selected');
}

function downloadCVPdf(jobId) {
  const job = jobs.find(j => j.id === jobId);
  if (!job?.generatedCVPdf) return;
  const link = document.createElement('a');
  link.href = job.generatedCVPdf;
  link.download = `CV-${(job.company || 'cv').replace(/[^a-zA-Z0-9]/g, '-')}-${new Date().toISOString().slice(0,10)}.pdf`;
  link.click();
}

function copyCV() {
  const text = document.getElementById('cvText').textContent;
  navigator.clipboard.writeText(text).then(() => {
    const btn = document.querySelector('#cvOutput .btn-primary');
    btn.textContent = 'Copied!';
    setTimeout(() => { btn.textContent = 'Copy to Clipboard'; }, 1500);
  });
}

function downloadCV(company) {
  const text = document.getElementById('cvText').textContent;
  const date = new Date().toISOString().slice(0, 10);
  const filename = `CV-${company.replace(/[^a-zA-Z0-9]/g, '-')}-${date}.txt`;
  const blob = new Blob([text], { type: 'text/plain' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

function closeCVModal() {
  document.getElementById('cvModal').style.display = 'none';
}

// ── Description sanitizer ──────────────────────────────────────
const _decodeEl = typeof document !== 'undefined' ? document.createElement('textarea') : null;
function decodeHTMLEntities(str) {
  if (!_decodeEl || !str) return str || '';
  _decodeEl.innerHTML = str;
  return _decodeEl.value;
}

function renderDescription(html) {
  if (!html) return '<em class="desc-empty">No description available</em>';
  // Decode HTML entities first (LinkedIn JSON-LD returns &lt;br&gt; etc.)
  if (html.includes('&lt;') || html.includes('&amp;')) html = decodeHTMLEntities(html);
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/<form[\s\S]*?<\/form>/gi, '')
    .replace(/<object[\s\S]*?<\/object>/gi, '')
    .replace(/<embed[^>]*>/gi, '')
    .replace(/<link[^>]*>/gi, '')
    .replace(/<meta[^>]*>/gi, '')
    .replace(/<input[^>]*>/gi, '')
    .replace(/<svg[\s\S]*?<\/svg>/gi, '')
    .replace(/on\w+\s*=\s*"[^"]*"/gi, '')
    .replace(/on\w+\s*=\s*'[^']*'/gi, '')
    .replace(/on\w+\s*=\s*[^\s>]*/gi, '')
    .replace(/javascript\s*:/gi, 'blocked:');
}

// ── Modal ───────────────────────────────────────────────────────
async function openModal(id) {
  const job = jobs.find(j => j.id === id);
  if (!job) return;
  let salaryStr;
  if (job.salaryMin && job.salaryMax) {
    salaryStr = `${job.salaryMin.toLocaleString()}–${job.salaryMax.toLocaleString()} PLN/mo`;
  } else if (job.salaryEstMin && job.salaryEstMax) {
    salaryStr = `~${job.salaryEstMin.toLocaleString()}–${job.salaryEstMax.toLocaleString()} PLN/mo (est. avg, not listed)`;
  } else {
    salaryStr = 'Not listed';
  }

  const needsFetch = !job.description || job.description.length < 500;
  const descContent = needsFetch
    ? (job.description
      ? renderDescription(job.description) + '<div class="desc-skeleton-group"><div class="desc-skeleton" style="width:90%"></div><div class="desc-skeleton" style="width:75%"></div><div class="desc-skeleton" style="width:85%"></div><div class="desc-skeleton" style="width:60%"></div><div class="desc-skeleton" style="width:70%"></div></div>'
      : '<div class="desc-skeleton-group"><div class="desc-skeleton" style="width:90%"></div><div class="desc-skeleton" style="width:75%"></div><div class="desc-skeleton" style="width:85%"></div><div class="desc-skeleton" style="width:60%"></div><div class="desc-skeleton" style="width:70%"></div></div>')
    : renderDescription(job.description);

  document.getElementById('modalBody').innerHTML = `
    <div class="modal-header">
      <h2>${esc(job.title)}</h2>
      <div class="company-name">${esc(job.company)} &middot; ${esc(job.location)}${job.isOutsourcing ? ` <span class="outsourcing-badge-modal" title="${esc(job.outsourcingConfidence)} confidence: ${esc(job.outsourcingReason)}">Outsourcing / Staffing</span>` : ''}</div>
    </div>

    <div class="modal-meta">
      <div class="meta-item">Match: <span class="meta-value">${job.matchScore != null ? job.matchScore + '%' : 'N/A'}</span></div>
      ${job.isOutsourcing ? `<div class="meta-item">Type: <span class="meta-value outsourcing-warning">Outsourcing firm (${esc(job.outsourcingConfidence)})</span></div>` : ''}
      <div class="meta-item">GoWork: ${job.goworkRating
        ? `<span class="meta-value" style="${ratingGradient(job.goworkRating)}">${job.goworkRating.toFixed(1)}/5 (${job.goworkReviewCount || 0} reviews)</span>`
        : '<span class="meta-value" style="color:#9b8ec4">Niche</span>'}</div>
      <div class="meta-item">Salary: <span class="meta-value" id="modalSalary">${esc(salaryStr)}</span></div>
      <div class="meta-item">Type: <span class="meta-value">${capitalize(job.type)}</span></div>
      <div class="meta-item">Level: <span class="meta-value">${capitalize(job.experience)}</span></div>
      <div class="meta-item">Contract: <span class="meta-value">${esc(job.contractType || '')}</span></div>
      <div class="meta-item">Posted: <span class="meta-value">${formatDate(job.postedDate)}</span></div>
      ${renderExpiryBar(job, true)}
      ${job.expiresAt ? `<div class="meta-item">Expires: <span class="meta-value ${new Date(job.expiresAt) < new Date() ? 'expired-text' : ''}">${formatDate(job.expiresAt)}${new Date(job.expiresAt) < new Date() ? ' (expired)' : ''}</span></div>` : ''}
      <div class="meta-item">Source: <span class="meta-value">${esc(job.source || '')}</span></div>
    </div>

    <div class="modal-skills">
      ${(job.skills || []).map(s => {
        const name = skillName(s);
        const level = typeof s === 'string' ? null : s.level;
        const cls = level === 'nice to have' ? 'skill-tag nice-to-have'
          : (level && /^[ABC]\d/i.test(level)) ? 'skill-tag language'
          : 'skill-tag';
        const badge = level ? ` <small>(${esc(level)})</small>` : '';
        return `<span class="${cls}">${esc(name)}${badge}</span>`;
      }).join('')}
    </div>

    <div class="modal-description" id="modalDesc">${descContent}</div>

    ${job.appliedAt ? `<div class="modal-tracking">
      <div class="tracking-title">Application Tracking</div>
      <div class="tracking-row"><span>Applied:</span> <span>${formatDate(job.appliedAt)}</span></div>
      ${job.appliedVia ? `<div class="tracking-row"><span>Via:</span> <span>${esc(job.appliedVia)}</span></div>` : `<div class="tracking-row"><span>Via:</span> <select onchange="setAppliedVia('${job.id}', this.value)"><option value="">Select...</option><option value="LinkedIn" ${job.appliedVia === 'LinkedIn' ? 'selected' : ''}>LinkedIn</option><option value="Company site" ${job.appliedVia === 'Company site' ? 'selected' : ''}>Company site</option><option value="Email" ${job.appliedVia === 'Email' ? 'selected' : ''}>Email</option><option value="Recruiter" ${job.appliedVia === 'Recruiter' ? 'selected' : ''}>Recruiter</option></select></div>`}
      <div class="tracking-row"><span>Follow up:</span> <input type="date" value="${job.followUpDate || ''}" onchange="setFollowUpDate('${job.id}', this.value)"></div>
      ${job.interviewAt ? `<div class="tracking-row"><span>Interview:</span> <span>${formatDate(job.interviewAt)}</span></div>` : ''}
      ${job.rejectedAt ? `<div class="tracking-row"><span>Rejected:</span> <span>${formatDate(job.rejectedAt)}</span></div>` : ''}
      ${!job.rejectedAt && job.appliedAt && daysSince(job.appliedAt) > 14 ? '<div class="tracking-stale">No response for ' + daysSince(job.appliedAt) + ' days — consider following up</div>' : ''}
    </div>` : ''}

    <div class="modal-notes">
      <label>Personal Notes</label>
      <textarea id="jobNotes" placeholder="Add your notes about this job..."
        oninput="updateNotes('${job.id}', this.value)">${esc(job.notes || '')}</textarea>
    </div>

    ${job.coverLetter ? `<div class="modal-cl-section">
      <div class="modal-cl-header">
        <span>Auto-generated Cover Letter</span>
        <button class="btn-sm" onclick="navigator.clipboard.writeText(this.closest('.modal-cl-section').querySelector('.modal-cl-text').textContent)">Copy</button>
      </div>
      <div class="modal-cl-text">${esc(job.coverLetter)}</div>
    </div>` : ''}

    ${job.status === 'interview' ? `<div class="modal-prep-section">
      <div class="modal-prep-header">
        <span>Interview Prep</span>
        ${!job.interviewPrep ? `<button class="btn-secondary" onclick="generateInterviewPrep('${job.id}')">Generate Prep Sheet</button>` : ''}
      </div>
      <div id="modalPrepContent">${job.interviewPrep ? `<div class="prep-content">${esc(job.interviewPrep).replace(/\n/g, '<br>')}</div>` : ''}</div>
    </div>` : ''}

    <div class="modal-send-section">
      <button class="btn-primary" id="send-cv-btn-${job.id}" onclick="sendCV('${job.id}')">Send CV + Cover Letter</button>
      <span class="send-cv-note">Generates a tailored CV and cover letter, then submits automatically.</span>
    </div>

    <div class="modal-company-actions">
      <button class="btn-secondary" onclick="boostCompany('${esc(job.company)}'); closeModal();" title="Boost all jobs from this company">${isCompanyBoosted(job.company) ? 'Boosted &#9733;' : 'Boost company'}</button>
      <button class="btn-secondary btn-danger" onclick="blockCompany('${esc(job.company)}'); closeModal();" title="Hide all jobs from this company">Block company</button>
    </div>

    <a class="modal-link" href="${esc(job.url || '')}" target="_blank" rel="noopener">Open on ${esc(job.source || '')} &rarr;</a>
  `;

  document.getElementById('jobModal').style.display = 'flex';

  // Fetch full description on demand if current one is empty/short
  if (needsFetch) {
    try {
      const res = await fetch(`/api/job-description?url=${encodeURIComponent(job.url)}`);
      const data = await res.json();
      const descEl = document.getElementById('modalDesc');
      if (!descEl) return; // Modal was closed
      if (data.description) {
        job.description = data.description; // Cache in memory for re-opens
        descEl.innerHTML = renderDescription(data.description);
      } else {
        descEl.innerHTML = '<em class="desc-empty">No description available</em>';
      }
      if (data.salary && job.salaryMin === null) {
        job.salaryMin = data.salary.min;
        job.salaryMax = data.salary.max;
        const salaryEl = document.getElementById('modalSalary');
        if (salaryEl) {
          let updatedSalaryStr;
          if (job.salaryMin && job.salaryMax) {
            updatedSalaryStr = `${job.salaryMin.toLocaleString()}–${job.salaryMax.toLocaleString()} PLN/mo`;
          } else if (job.salaryMin) {
            updatedSalaryStr = `${job.salaryMin.toLocaleString()}+ PLN/mo`;
          } else if (job.salaryMax) {
            updatedSalaryStr = `up to ${job.salaryMax.toLocaleString()} PLN/mo`;
          }
          if (updatedSalaryStr) salaryEl.textContent = updatedSalaryStr;
        }
      }
    } catch {
      const descEl = document.getElementById('modalDesc');
      if (descEl) descEl.innerHTML = '<em class="desc-empty">Could not load description</em>';
    }
  }
}

function closeModal() {
  document.getElementById('jobModal').style.display = 'none';
}

// ── Actions ─────────────────────────────────────────────────────
function setStatus(id, newStatus) {
  const job = jobs.find(j => j.id === id);
  if (!job) return;

  const prevStatus = job.status;
  job.status = newStatus;

  // Track application timestamps
  if (newStatus === 'applied' && prevStatus !== 'applied') {
    job.appliedAt = new Date().toISOString();
    const followUp = new Date();
    followUp.setDate(followUp.getDate() + 14);
    job.followUpDate = followUp.toISOString().split('T')[0];
  }
  if (newStatus === 'interview' && prevStatus !== 'interview') {
    job.interviewAt = new Date().toISOString();
  }
  if (newStatus === 'rejected') {
    job.rejectedAt = new Date().toISOString();
  }

  saveState();
  render();
}

function toggleBookmark(id) {
  if (bookmarks.has(id)) bookmarks.delete(id);
  else bookmarks.add(id);
  saveState();
  render();
}

function updateNotes(id, text) {
  const job = jobs.find(j => j.id === id);
  if (job) {
    job.notes = text;
    saveState();
  }
}

function setAppliedVia(id, via) {
  const job = jobs.find(j => j.id === id);
  if (job) {
    job.appliedVia = via;
    saveState();
  }
}

function setFollowUpDate(id, date) {
  const job = jobs.find(j => j.id === id);
  if (job) {
    job.followUpDate = date;
    saveState();
  }
}

function daysSince(dateStr) {
  return Math.floor((Date.now() - new Date(dateStr).getTime()) / (1000 * 60 * 60 * 24));
}

// ── Helpers ─────────────────────────────────────────────────────
function capitalize(s) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function formatDate(dateStr) {
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function getDateAge(dateStr) {
  const now = new Date();
  const posted = new Date(dateStr);
  return Math.floor((now - posted) / (1000 * 60 * 60 * 24));
}

// ── Auto Apply ──────────────────────────────────────────────────

let applyQueue = [];
let applySettings = { minScore: 80, dailyCap: 10, autoQueue: true };
let applyDailyCount = 0;
let applyLog = [];
let applySSE = null;
let credentialStatus = { enabled: false, portals: [] };

async function loadApplyQueue() {
  try {
    const res = await fetch('/api/apply-queue');
    const data = await res.json();
    applyQueue = data.queue || [];
    applySettings = data.settings || applySettings;
    applyDailyCount = data.dailyCount?.[new Date().toISOString().slice(0, 10)] || 0;
    applyLog = data.recentLog || [];
  } catch { /* server offline */ }

  try {
    const res = await fetch('/api/credentials/status');
    credentialStatus = await res.json();
  } catch { /* ignore */ }

  renderAutoApply();
}

function renderAutoApply() {
  // Daily badge
  const badge = document.getElementById('applyDailyBadge');
  if (badge) badge.textContent = `${applyDailyCount}/${applySettings.dailyCap} today`;

  // Pending cards
  const pendingItems = applyQueue.filter(q => ['queued', 'generating', 'ready', 'gen_failed'].includes(q.state));
  const approvedItems = applyQueue.filter(q => ['approved', 'applying'].includes(q.state));
  const doneItems = applyQueue.filter(q => ['success', 'failed'].includes(q.state));

  document.getElementById('pendingCount').textContent = pendingItems.length;
  document.getElementById('approvedCount').textContent = approvedItems.length;
  document.getElementById('historyCount').textContent = (doneItems.length + applyLog.length);

  const pendingEl = document.getElementById('pendingCards');
  if (pendingItems.length === 0) {
    pendingEl.innerHTML = '<div class="empty-state"><span class="material-symbols-outlined">inbox</span><h3>No jobs in queue</h3><p>Jobs matching your criteria will appear here</p></div>';
  } else {
    pendingEl.innerHTML = pendingItems.map(item => renderQueueCard(item, 'pending')).join('');
  }

  const approvedEl = document.getElementById('approvedCards');
  if (approvedItems.length === 0) {
    approvedEl.innerHTML = '<div class="empty-state"><span class="material-symbols-outlined">done_all</span><h3>No approved jobs</h3><p>Approve queued jobs to move them here</p></div>';
  } else {
    approvedEl.innerHTML = approvedItems.map(item => renderQueueCard(item, 'approved')).join('');
  }

  // History
  const historyEl = document.getElementById('historyCards');
  const allHistory = [
    ...doneItems.map(i => ({ ...i, fromQueue: true })),
    ...applyLog.map(l => ({ ...l, fromLog: true }))
  ].sort((a, b) => new Date(b.appliedAt || b.queuedAt || 0) - new Date(a.appliedAt || a.queuedAt || 0))
    .slice(0, 30);

  if (allHistory.length === 0) {
    historyEl.innerHTML = '<div class="empty-state"><span class="material-symbols-outlined">history</span><h3>No application history</h3><p>Completed applications will appear here</p></div>';
  } else {
    historyEl.innerHTML = allHistory.map(entry => {
      const isSuccess = entry.state === 'success' || entry.result === 'success';
      const time = entry.appliedAt ? new Date(entry.appliedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '';
      const date = entry.appliedAt ? new Date(entry.appliedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '';
      return `<div class="history-entry">
        <span class="history-icon ${isSuccess ? 'success' : 'failed'}">${isSuccess ? '&#10004;' : '&#10008;'}</span>
        <span class="history-title">${esc(entry.jobTitle || '')} at ${esc(entry.company || entry.jobCompany || '')}</span>
        <span class="history-detail">${esc(entry.portal || '')}${entry.error ? ' — ' + esc(entry.error.slice(0, 50)) : ''}${entry.duration ? ' (' + entry.duration + 's)' : ''}</span>
        <span class="history-time">${date} ${time}</span>
      </div>`;
    }).join('');
  }
}

function renderQueueCard(item, mode) {
  const scoreHue = (item.matchScore / 100) * 120;
  const stateClass = `state-${item.state}`;
  const stateLabel = {
    queued: 'Queued', generating: 'Generating...', ready: 'Ready',
    gen_failed: 'Gen Failed', approved: 'Approved', applying: 'Applying...',
    success: 'Success', failed: 'Failed'
  }[item.state] || item.state;

  const clPreview = item.coverLetter ? item.coverLetter.slice(0, 100) + '...' : '';
  const cvPreview = item.cvText ? item.cvText.slice(0, 100) + '...' : '';

  let actions = '';
  if (mode === 'pending' && (item.state === 'ready' || item.state === 'gen_failed')) {
    actions = `
      <button class="btn-approve" onclick="approveQueueItem('${esc(item.jobId)}')">&#10004; Approve</button>
      <button class="btn-reject" onclick="rejectQueueItem('${esc(item.jobId)}')">&#10008; Reject</button>
      ${item.coverLetter ? `<button onclick="previewQueueCL('${esc(item.jobId)}')">View CL</button>` : ''}
      ${item.cvText ? `<button onclick="previewQueueCV('${esc(item.jobId)}')">View CV</button>` : ''}
    `;
  } else if (mode === 'approved' && item.state === 'approved') {
    actions = `<button class="btn-reject" onclick="rejectQueueItem('${esc(item.jobId)}')">Remove</button>`;
  }

  return `<div class="queue-card">
    <div class="queue-card-header">
      <div>
        <div class="queue-card-title">${esc(item.jobTitle || '')}</div>
        <div class="queue-card-company">${esc(item.jobCompany || '')}</div>
      </div>
    </div>
    <div class="queue-card-meta">
      <span class="queue-card-badge score" style="background:hsl(${scoreHue},70%,35%)">${item.matchScore}%</span>
      <span class="queue-card-badge portal">${esc(item.portal || '')}</span>
      <span class="queue-card-badge state ${stateClass}">${stateLabel}</span>
    </div>
    ${clPreview ? `<div class="queue-card-preview">${esc(clPreview)}</div>` : ''}
    ${item.error ? `<div class="queue-card-preview" style="color:#f87171">Error: ${esc(item.error.slice(0, 100))}</div>` : ''}
    <div class="queue-card-actions">${actions}</div>
  </div>`;
}

async function approveQueueItem(jobId) {
  try {
    await fetch(`/api/apply-queue/${encodeURIComponent(jobId)}/approve`, { method: 'PUT' });
    await loadApplyQueue();
  } catch (err) {
    console.error('Approve failed:', err);
  }
}

async function rejectQueueItem(jobId) {
  try {
    await fetch(`/api/apply-queue/${encodeURIComponent(jobId)}/reject`, { method: 'PUT' });
    await loadApplyQueue();
  } catch (err) {
    console.error('Reject failed:', err);
  }
}

async function sendCV(jobId) {
  const btn = document.getElementById(`send-cv-btn-${jobId}`);
  if (btn) { btn.disabled = true; btn.textContent = 'Sending...'; }
  try {
    const res = await fetch('/api/apply-one', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jobId, profile, language: genLanguage || 'en' })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed');
    showToast('CV generating — will apply automatically when ready', 'success');
    if (btn) { btn.textContent = 'Queued'; }
  } catch (err) {
    showToast('Send CV failed: ' + err.message, 'error');
    if (btn) { btn.disabled = false; btn.textContent = 'Send'; }
  }
}

async function processQueue() {
  const btn = document.getElementById('processQueueBtn');
  if (btn) { btn.disabled = true; btn.textContent = 'Processing...'; }

  try {
    const res = await fetch('/api/apply-queue/process', { method: 'POST' });
    const data = await res.json();
    if (data.status === 'already_processing') {
      showToast('Already processing queue', 'info');
    } else {
      showToast('Processing started — watch for updates', 'success');
    }
  } catch (err) {
    showToast('Failed to start processing', 'error');
  }

  // Re-enable after a delay (SSE will update the UI)
  setTimeout(() => {
    if (btn) { btn.disabled = false; btn.textContent = 'Process Approved'; }
  }, 5000);
}

async function processQueueDryRun() {
  const btn = document.getElementById('dryRunBtn');
  if (btn) { btn.disabled = true; btn.textContent = 'Running...'; }

  try {
    await fetch('/api/apply-queue/process', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dryRun: true })
    });
    showToast('Dry run started', 'success');
  } catch (err) {
    showToast('Failed to start dry run', 'error');
  }

  setTimeout(() => {
    if (btn) { btn.disabled = false; btn.textContent = 'Dry Run'; }
  }, 5000);
}

async function approveAllReady() {
  const ready = applyQueue.filter(item => item.state === 'ready');
  await Promise.all(ready.map(item =>
    fetch('/api/apply-queue/' + encodeURIComponent(item.jobId) + '/approve', { method: 'PUT' })
  ));
  await loadApplyQueue();
  showToast(`Approved ${ready.length} items`, 'success');
}

async function linkExistingCvs() {
  try {
    const res = await fetch('/api/apply-queue/link-cvs', { method: 'POST' });
    const data = await res.json();
    showToast(`Linked ${data.linked} CVs to queue items`, 'success');
    await loadApplyQueue();
  } catch (err) {
    showToast('Failed to link CVs', 'error');
  }
}

function showDryRunSummary(results) {
  const modal = document.getElementById('coverLetterModal');
  const body = document.getElementById('coverLetterBody');
  if (!modal || !body || !Array.isArray(results)) return;

  const passes = results.filter(r => r.checks && Object.values(r.checks).every(v => v)).length;
  const fails = results.length - passes;

  const rows = results.map(r => {
    const issues = [];
    if (r.checks) {
      if (!r.checks.cvPdfExists) issues.push('No CV PDF');
      if (!r.checks.coverLetterExists) issues.push('No cover letter');
      if (!r.checks.credentialsFound) issues.push('No credentials');
      if (!r.checks.applierFound) issues.push('No applier');
    }
    const status = issues.length === 0 ? 'Pass' : 'Fail';
    return `<tr>
      <td>${esc(r.jobTitle || r.jobId || '')}</td>
      <td>${esc(r.portal || '')}</td>
      <td>${status}</td>
      <td>${esc(issues.join(', ') || '—')}</td>
    </tr>`;
  }).join('');

  body.innerHTML = `<h3>Dry Run Results</h3>
    <p><strong>${passes}</strong> would succeed, <strong>${fails}</strong> would fail</p>
    <table style="width:100%;border-collapse:collapse;font-size:0.9rem">
      <thead><tr style="text-align:left;border-bottom:1px solid var(--border,#334155)">
        <th style="padding:6px 8px">Job</th>
        <th style="padding:6px 8px">Portal</th>
        <th style="padding:6px 8px">Status</th>
        <th style="padding:6px 8px">Issues</th>
      </tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
  modal.style.display = 'flex';
}

function previewQueueCL(jobId) {
  const item = applyQueue.find(q => q.jobId === jobId);
  if (!item?.coverLetter) return;
  document.getElementById('coverLetterBody').innerHTML =
    `<h2>Cover Letter Preview</h2><pre style="white-space:pre-wrap;font-family:inherit">${esc(item.coverLetter)}</pre>`;
  document.getElementById('coverLetterModal').style.display = 'flex';
}

function previewQueueCV(jobId) {
  const item = applyQueue.find(q => q.jobId === jobId);
  if (!item?.cvText) return;
  document.getElementById('coverLetterBody').innerHTML =
    `<h2>CV Preview</h2><pre style="white-space:pre-wrap;font-family:inherit">${esc(item.cvText)}</pre>`;
  document.getElementById('coverLetterModal').style.display = 'flex';
}

async function queueHighScoreJobs() {
  if (!applySettings.autoQueue) return;
  const threshold = applySettings.minScore || 80;
  const eligible = jobs.filter(j =>
    (j.matchScore || 0) >= threshold &&
    j.status !== 'applied' && j.status !== 'rejected' && j.status !== 'hidden' &&
    !applyQueue.some(q => q.jobId === j.id)
  );
  if (!eligible.length) return;

  try {
    await fetch('/api/apply-queue', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jobs: eligible.slice(0, 20).map(j => ({
          jobId: j.id,
          jobData: j,
          matchScore: j.matchScore
        }))
      })
    });
    await loadApplyQueue();
  } catch { /* ignore */ }
}

async function saveApplySettings() {
  const minScore = Number(document.getElementById('settingMinScore')?.value) || 80;
  const dailyCap = Number(document.getElementById('settingDailyCap')?.value) || 10;
  const autoQueue = document.getElementById('settingAutoQueue')?.checked ?? true;

  try {
    const res = await fetch('/api/apply-queue/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ minScore, dailyCap, autoQueue })
    });
    applySettings = await res.json();
    showToast('Settings saved', 'success');
    renderAutoApply();
  } catch {
    showToast('Failed to save settings', 'error');
  }
}

async function saveCredential(portal) {
  const row = document.querySelector(`.credential-row[data-portal="${portal}"]`);
  if (!row) return;
  const email = row.querySelector('.cred-email')?.value;
  const password = row.querySelector('.cred-password')?.value;
  if (!email || !password) { showToast('Enter email and password', 'error'); return; }

  try {
    const res = await fetch('/api/credentials', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ portal, email, password })
    });
    const data = await res.json();
    if (data.saved) {
      showToast(`Credentials saved for ${portal}`, 'success');
      row.querySelector('.cred-email').value = '';
      row.querySelector('.cred-password').value = '';
      // Refresh status
      const statusRes = await fetch('/api/credentials/status');
      credentialStatus = await statusRes.json();
      markSavedCredentials();
    } else {
      showToast(data.error || 'Failed to save', 'error');
    }
  } catch {
    showToast('Failed to save credentials', 'error');
  }
}

let sessionStatus = {};

async function loadSessionStatus() {
  try {
    const res = await fetch('/api/session/status');
    sessionStatus = await res.json();
  } catch { sessionStatus = {}; }
  updateSessionIndicators();
}

function updateSessionIndicators() {
  document.querySelectorAll('.session-row').forEach(row => {
    const portal = row.dataset.portal;
    const statusEl = row.querySelector('.session-status');
    const s = sessionStatus[portal];
    if (!statusEl) return;

    if (s?.hasCookies && !s.isExpired) {
      statusEl.textContent = `Active — expires in ${s.expiresIn}`;
      statusEl.className = 'session-status session-active';
    } else if (s?.hasCookies && s.isExpired) {
      statusEl.textContent = 'Expired — re-login needed';
      statusEl.className = 'session-status session-expired';
    } else {
      statusEl.textContent = 'No session';
      statusEl.className = 'session-status session-none';
    }
  });
}

function updateCredentialIndicators() {
  markSavedCredentials();
}

function markSavedCredentials() {
  const saved = credentialStatus.portals || [];
  const verified = credentialStatus.verified || {};
  document.querySelectorAll('.credential-row').forEach(row => {
    const portal = row.dataset.portal;
    const icon = document.getElementById(`credVerify-${portal}`);
    if (!icon) return;
    const v = verified[portal];
    if (v) {
      if (v.ok) {
        icon.textContent = '✓';
        icon.style.color = '#4caf50';
        icon.title = `Verified ${new Date(v.checkedAt).toLocaleTimeString()}`;
      } else {
        icon.textContent = '✗';
        icon.style.color = '#ef4444';
        icon.title = v.error || 'Verification failed';
      }
    } else if (saved.includes(portal)) {
      icon.textContent = '●';
      icon.style.color = '#f59e0b';
      icon.title = 'Credentials saved — click Test to verify';
    } else {
      icon.textContent = '';
      icon.title = '';
    }
  });
}

async function verifyCredential(portal) {
  const btn = document.getElementById(`verifyBtn-${portal}`);
  const icon = document.getElementById(`credVerify-${portal}`);
  if (btn) { btn.disabled = true; btn.textContent = '...'; }
  if (icon) { icon.textContent = '⟳'; icon.style.color = '#94a3b8'; }
  try {
    const res = await fetch(`/api/credentials/${encodeURIComponent(portal)}/verify`, { method: 'POST' });
    const data = await res.json();
    if (data.ok) {
      icon.textContent = '✓';
      icon.style.color = '#4caf50';
      icon.title = `Verified ${new Date(data.checkedAt).toLocaleTimeString()}`;
      showToast(`${portal} session verified`, 'success');
    } else {
      icon.textContent = '✗';
      icon.style.color = '#ef4444';
      icon.title = data.error || 'Not logged in';
      showToast(`${portal}: not logged in — use Login button to log in manually`, 'error');
    }
    // Refresh credentialStatus with latest verify data
    const statusRes = await fetch('/api/credentials/status');
    credentialStatus = await statusRes.json();
  } catch (err) {
    if (icon) { icon.textContent = '✗'; icon.style.color = '#ef4444'; icon.title = err.message; }
    showToast('Verification failed: ' + err.message, 'error');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Test'; }
  }
}

async function startPortalLogin(portal) {
  const row = document.querySelector(`.session-row[data-portal="${portal}"]`);
  const loginBtn = row?.querySelector('.btn-login-portal');
  const captureBtn = row?.querySelector('.btn-capture-session');

  if (loginBtn) { loginBtn.disabled = true; loginBtn.textContent = 'Opening...'; }

  try {
    const res = await fetch('/api/session/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ portal })
    });
    const data = await res.json();
    if (data.error) { showToast(data.error, 'error'); return; }

    showToast(`Browser opened for ${portal} — log in manually, then click "Done"`, 'info');
    if (loginBtn) loginBtn.style.display = 'none';
    if (captureBtn) { captureBtn.style.display = 'inline-block'; captureBtn.dataset.sessionId = data.sessionId; }
  } catch (err) {
    showToast(`Failed to open browser: ${err.message}`, 'error');
  } finally {
    if (loginBtn) { loginBtn.disabled = false; loginBtn.textContent = 'Login'; }
  }
}

async function capturePortalSession(portal) {
  const row = document.querySelector(`.session-row[data-portal="${portal}"]`);
  const loginBtn = row?.querySelector('.btn-login-portal');
  const captureBtn = row?.querySelector('.btn-capture-session');

  if (captureBtn) { captureBtn.disabled = true; captureBtn.textContent = 'Capturing...'; }

  try {
    const res = await fetch('/api/session/capture', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ portal })
    });
    const data = await res.json();
    if (data.error) {
      showToast(data.error, 'error');
    } else {
      showToast(`${portal}: ${data.cookieCount} cookies captured — session active until ${new Date(data.expiresAt).toLocaleDateString()}`, 'success');
    }
    await loadSessionStatus();
  } catch (err) {
    showToast(`Capture failed: ${err.message}`, 'error');
  } finally {
    if (captureBtn) { captureBtn.style.display = 'none'; captureBtn.disabled = false; captureBtn.textContent = 'Done'; }
    if (loginBtn) loginBtn.style.display = 'inline-block';
  }
}

function initApplySSE() {
  if (applySSE) return;
  try {
    applySSE = new EventSource('/api/apply-events');
    applySSE.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        handleApplyEvent(data);
      } catch { /* ignore */ }
    };
    applySSE.onerror = () => {
      // Reconnect after 5s
      applySSE?.close();
      applySSE = null;
      setTimeout(initApplySSE, 5000);
    };
  } catch { /* ignore */ }
}

function handleApplyEvent(event) {
  const statusBar = document.getElementById('applyStatusBar');
  const statusText = document.getElementById('applyStatusText');

  switch (event.type) {
    case 'applying':
      if (statusBar) statusBar.style.display = 'flex';
      if (statusText) statusText.textContent = `Applying to ${event.jobTitle || event.jobId} on ${event.portal}...`;
      break;
    case 'success':
      showToast(`Applied to ${event.jobTitle || 'job'} on ${event.portal}`, 'success');
      loadApplyQueue();
      break;
    case 'failed':
      showToast(`Failed: ${event.error || 'unknown error'}`, 'error');
      loadApplyQueue();
      break;
    case 'daily_cap_reached':
      if (statusText) statusText.textContent = 'Daily cap reached';
      showToast('Daily application cap reached', 'error');
      break;
    case 'paused':
      if (statusText) statusText.textContent = `Paused: ${event.reason}`;
      showToast(`Auto-apply paused: ${event.reason}`, 'error');
      break;
    case 'processing_complete':
      if (statusBar) statusBar.style.display = 'none';
      loadApplyQueue();
      const btn = document.getElementById('processQueueBtn');
      if (btn) { btn.disabled = false; btn.textContent = 'Process Approved'; }
      break;
    case 'waiting':
      if (statusText) statusText.textContent = `Waiting before next application...`;
      break;
    case 'dry_run_item': {
      const issues = [];
      if (event.checks) {
        if (!event.checks.cvPdfExists) issues.push('No CV PDF');
        if (!event.checks.coverLetterExists) issues.push('No cover letter');
        if (!event.checks.credentialsFound) issues.push('No credentials');
        if (!event.checks.applierFound) issues.push('No applier');
      }
      if (statusBar) {
        statusBar.style.display = 'flex';
        statusBar.classList.add('dry-run-active');
      }
      if (statusText) statusText.textContent = `[DRY RUN] ${event.jobTitle || event.jobId} — ${issues.length ? issues.join(', ') : 'OK'}`;
      break;
    }
    case 'dry_run_complete':
      if (statusBar) statusBar.classList.remove('dry-run-active');
      if (statusBar) statusBar.style.display = 'none';
      showDryRunSummary(event.results);
      const dryBtn = document.getElementById('dryRunBtn');
      if (dryBtn) { dryBtn.disabled = false; dryBtn.textContent = 'Dry Run'; }
      break;
  }
}

function showToast(msg, severity = 'info') {
  // Simple toast — reuse existing pattern or create temporary element
  const existing = document.querySelector('.toast-msg');
  if (existing) existing.remove();
  const toast = document.createElement('div');
  toast.className = `toast-msg toast-${severity}`;
  toast.textContent = msg;
  document.body.appendChild(toast);
  const timeout = severity === 'error' ? 6000 : 4000;
  setTimeout(() => toast.remove(), timeout);
}

// ── Portal Profile Sync ─────────────────────────────────────────

let syncFields = {};
let syncLabels = {};
let syncStatus = {};
let syncConflicts = [];
let syncResolutions = {};

async function loadSyncData() {
  try {
    const fieldsRes = await fetch('/api/profile-sync/fields');
    const fieldsData = await fieldsRes.json();
    syncFields = fieldsData.fields || {};
    syncLabels = fieldsData.labels || {};
  } catch { /* server offline */ }

  try {
    const statusRes = await fetch('/api/profile-sync/status');
    syncStatus = await statusRes.json();
  } catch { /* ignore */ }

  renderSyncPortalGrid();
}

function renderSyncPortalGrid() {
  const grid = document.getElementById('syncPortalGrid');
  if (!grid) return;

  const portals = Object.keys(syncFields);
  const storedPortals = credentialStatus.portals || [];

  grid.innerHTML = portals.map(portal => {
    const hasCreds = storedPortals.includes(portal);
    const fields = syncFields[portal] || {};
    const pushFields = fields.push || [];
    const pullFields = fields.pull || [];
    const canUpload = fields.upload;
    const allFields = [...new Set([...pushFields, ...pullFields])];
    const history = syncStatus.perPortal?.[portal] || {};
    const lastSync = history.lastPush || history.lastPull || history.lastUpload;
    const statusText = lastSync ? `Last: ${new Date(lastSync).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : (hasCreds ? 'Not synced' : 'No credentials');

    return `<div class="sync-portal-card" data-portal="${esc(portal)}">
      <div class="sync-portal-header">
        <span class="sync-portal-name">${esc(portal)}</span>
        <span class="sync-portal-status">${statusText}</span>
      </div>
      ${allFields.length ? `<div class="sync-field-checks">
        ${allFields.map(f => `<label><input type="checkbox" checked data-field="${f}" data-portal="${esc(portal)}"> ${syncLabels[f] || f}</label>`).join('')}
      </div>` : '<div class="sync-field-checks" style="font-size:0.8rem;color:var(--text-muted)">CV upload only</div>'}
      <div class="sync-portal-actions">
        ${pushFields.length ? `<button onclick="syncPush('${esc(portal)}')" ${hasCreds ? '' : 'disabled'}>Push</button>` : ''}
        ${pullFields.length ? `<button onclick="syncPull('${esc(portal)}')" ${hasCreds ? '' : 'disabled'}>Pull</button>` : ''}
        ${canUpload ? `<button onclick="syncUploadCV('${esc(portal)}')" ${hasCreds ? '' : 'disabled'}>CV</button>` : ''}
      </div>
    </div>`;
  }).join('');
}

function getSelectedFields(portal) {
  const checks = document.querySelectorAll(`.sync-portal-card[data-portal="${portal}"] input[type="checkbox"]:checked`);
  return Array.from(checks).map(cb => cb.dataset.field);
}

function setSyncProgress(show, label, percent) {
  const container = document.getElementById('syncProgressContainer');
  const fill = document.getElementById('syncProgressFill');
  const labelEl = document.getElementById('syncProgressLabel');
  if (container) container.style.display = show ? 'block' : 'none';
  if (fill) fill.style.width = `${percent || 0}%`;
  if (labelEl) labelEl.textContent = label || '';
}

async function syncPush(portal) {
  const fields = getSelectedFields(portal);
  if (!fields.length) { showToast('No fields selected', 'error'); return; }

  setSyncProgress(true, `Pushing to ${portal}...`, 30);
  try {
    const res = await fetch('/api/profile-sync/push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ portal, profile, fields })
    });
    const data = await res.json();
    if (data.error) { showToast(`Error: ${data.error}`, 'error'); }
    else {
      const updated = data.fieldsUpdated?.length || 0;
      const failed = data.fieldsFailed?.length || 0;
      showToast(`${portal}: ${updated} updated${failed ? `, ${failed} failed` : ''}`, 'success');
    }
    await loadSyncData();
  } catch (err) {
    showToast(`Push failed: ${err.message}`, 'error');
  }
  setSyncProgress(false);
}

async function syncPull(portal) {
  setSyncProgress(true, `Pulling from ${portal}...`, 30);
  try {
    const res = await fetch('/api/profile-sync/pull', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ portal })
    });
    const data = await res.json();
    if (data.error) { showToast(`Error: ${data.error}`, 'error'); return; }
    if (data.profile) {
      // Show pulled data and let user review before applying
      showPullReview(portal, data.profile);
    }
    await loadSyncData();
  } catch (err) {
    showToast(`Pull failed: ${err.message}`, 'error');
  }
  setSyncProgress(false);
}

async function syncUploadCV(portal) {
  setSyncProgress(true, `Uploading CV to ${portal}...`, 30);
  try {
    // Check if we have a recent CV, otherwise generate one
    const res = await fetch('/api/profile-sync/generate-and-upload-cv', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile, language: genLanguage || 'en', portals: [portal] })
    });
    const data = await res.json();
    if (data.error) { showToast(`Error: ${data.error}`, 'error'); }
    else {
      const success = data.uploads?.filter(u => u.success).length || 0;
      showToast(`CV uploaded to ${success} portal(s)`, 'success');
    }
    await loadSyncData();
  } catch (err) {
    showToast(`CV upload failed: ${err.message}`, 'error');
  }
  setSyncProgress(false);
}

async function syncPushAll() {
  const portals = Object.keys(syncFields).filter(p => {
    const fields = syncFields[p];
    return fields.push?.length > 0 && (credentialStatus.portals || []).includes(p);
  });
  if (!portals.length) { showToast('No portals with credentials and push support', 'error'); return; }

  setSyncProgress(true, 'Pushing to all portals...', 10);
  const allFields = [...new Set(portals.flatMap(p => getSelectedFields(p)))];
  try {
    const res = await fetch('/api/profile-sync/push-all', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile, fields: allFields, portals })
    });
    const data = await res.json();
    const successes = (data.results || []).filter(r => r.success).length;
    showToast(`Pushed to ${successes}/${portals.length} portals`, 'success');
    await loadSyncData();
  } catch (err) {
    showToast(`Push all failed: ${err.message}`, 'error');
  }
  setSyncProgress(false);
}

async function syncPullAll() {
  const portals = Object.keys(syncFields).filter(p => {
    const fields = syncFields[p];
    return fields.pull?.length > 0 && (credentialStatus.portals || []).includes(p);
  });
  if (!portals.length) { showToast('No portals with credentials and pull support', 'error'); return; }

  setSyncProgress(true, 'Pulling from all portals...', 10);
  try {
    const res = await fetch('/api/profile-sync/pull-all', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ portals, localProfile: profile })
    });
    const data = await res.json();
    if (data.conflicts?.length) {
      showConflictModal(data.conflicts, data.merged);
    } else if (data.merged) {
      showPullReview('All Portals', data.merged);
    }
    await loadSyncData();
  } catch (err) {
    showToast(`Pull all failed: ${err.message}`, 'error');
  }
  setSyncProgress(false);
}

async function syncUploadCVAll() {
  const portals = Object.keys(syncFields).filter(p =>
    syncFields[p].upload && (credentialStatus.portals || []).includes(p));
  if (!portals.length) { showToast('No portals with credentials', 'error'); return; }

  setSyncProgress(true, 'Generating and uploading CV...', 10);
  try {
    const res = await fetch('/api/profile-sync/generate-and-upload-cv', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile, language: genLanguage || 'en', portals })
    });
    const data = await res.json();
    const successes = (data.uploads || []).filter(u => u.success).length;
    showToast(`CV uploaded to ${successes}/${portals.length} portals`, 'success');
    await loadSyncData();
  } catch (err) {
    showToast(`CV upload failed: ${err.message}`, 'error');
  }
  setSyncProgress(false);
}

function showPullReview(source, pulledProfile) {
  // Show the pulled profile in the conflict modal for review
  const conflicts = [];
  for (const [field, value] of Object.entries(pulledProfile)) {
    if (field.startsWith('_')) continue; // skip internal fields
    if (value === undefined || value === null) continue;
    const currentValue = profile[field];
    if (JSON.stringify(value) !== JSON.stringify(currentValue)) {
      conflicts.push({
        field,
        type: 'priority',
        current: currentValue,
        recommended: value,
        recommendedSource: source
      });
    }
  }
  if (conflicts.length) {
    showConflictModal(conflicts, pulledProfile);
  } else {
    showToast('No changes detected from pull', 'info');
  }
}

function showConflictModal(conflicts, mergedProfile) {
  syncConflicts = conflicts;
  syncResolutions = {};

  const list = document.getElementById('conflictList');
  list.innerHTML = conflicts.map((c, i) => {
    const fieldLabel = syncLabels[c.field] || c.field;
    const currentStr = Array.isArray(c.current) ? c.current.join(', ') : (c.current || '(empty)');
    const recommendedStr = Array.isArray(c.recommended) ? c.recommended.join(', ') : (c.recommended || '(empty)');

    if (c.type === 'union' && c.newItems) {
      return `<div class="conflict-item">
        <div class="conflict-field-name">${esc(fieldLabel)} &mdash; ${c.newItems.length} new found</div>
        <div class="conflict-values">
          <div class="conflict-value selected" data-idx="${i}" data-choice="add" onclick="selectConflict(${i},'add')">
            <span class="conflict-source">Add all</span>
            <span class="conflict-text">${c.newItems.map(s => esc(s)).join(', ')}</span>
          </div>
          <div class="conflict-value" data-idx="${i}" data-choice="skip" onclick="selectConflict(${i},'skip')">
            <span class="conflict-source">Skip</span>
            <span class="conflict-text">Keep current only</span>
          </div>
        </div>
      </div>`;
    }

    return `<div class="conflict-item">
      <div class="conflict-field-name">${esc(fieldLabel)}</div>
      <div class="conflict-values">
        <div class="conflict-value" data-idx="${i}" data-choice="current" onclick="selectConflict(${i},'current')">
          <span class="conflict-source">Current</span>
          <span class="conflict-text">${esc(String(currentStr).slice(0, 100))}</span>
        </div>
        <div class="conflict-value selected" data-idx="${i}" data-choice="recommended" onclick="selectConflict(${i},'recommended')">
          <span class="conflict-source">${esc(c.recommendedSource || 'Portal')}</span>
          <span class="conflict-text">${esc(String(recommendedStr).slice(0, 100))}</span>
        </div>
      </div>
    </div>`;
  }).join('');

  // Default: accept all recommendations
  conflicts.forEach((c, i) => {
    syncResolutions[i] = c.type === 'union' ? 'add' : 'recommended';
  });

  document.getElementById('syncConflictModal').style.display = 'flex';
}

function selectConflict(idx, choice) {
  syncResolutions[idx] = choice;
  // Update UI
  document.querySelectorAll(`.conflict-value[data-idx="${idx}"]`).forEach(el => {
    el.classList.toggle('selected', el.dataset.choice === choice);
  });
}

function applyConflictResolutions() {
  for (const [idxStr, choice] of Object.entries(syncResolutions)) {
    const conflict = syncConflicts[Number(idxStr)];
    if (!conflict) continue;

    if (choice === 'recommended') {
      profile[conflict.field] = conflict.recommended;
    } else if (choice === 'add' && conflict.type === 'union') {
      const current = Array.isArray(profile[conflict.field]) ? profile[conflict.field] : [];
      profile[conflict.field] = [...new Set([...current, ...conflict.newItems])];
    }
    // 'current' and 'skip' = no change
  }

  saveProfile();
  loadProfileForm();
  document.getElementById('syncConflictModal').style.display = 'none';
  showToast('Profile updated from sync', 'success');
}

// ── Event listeners ─────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  loadData();

  // Search (debounced — resets pagination)
  const debouncedSearchRender = debounce(() => { visibleCount = 50; render(); }, 300);
  document.getElementById('searchInput').addEventListener('input', debouncedSearchRender);

  // View toggle (table/cards)
  document.querySelectorAll('.view-btn').forEach(btn => {
    btn.addEventListener('click', () => setView(btn.dataset.view));
  });

  // Filter panel toggle
  const filterToggle = document.getElementById('filterToggle');
  const filterPanel = document.getElementById('filterPanel');
  filterToggle.addEventListener('click', () => {
    filterPanel.classList.toggle('open');
    filterToggle.classList.toggle('active');
  });

  // Clear all filters button
  document.getElementById('clearAllFilters')?.addEventListener('click', clearAllFilters);

  // Checkbox and radio filters (immediate, resets pagination)
  filterPanel.addEventListener('change', () => { visibleCount = 50; render(); });

  // Filter keyword tags
  renderFilterKeywords();
  document.getElementById('addFilterKeyword')?.addEventListener('click', addFilterKeyword);
  document.getElementById('filterKeywordInput')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); addFilterKeyword(); }
  });

  // Source toggle buttons (resets pagination)
  document.querySelectorAll('.source-toggle').forEach(btn => {
    btn.addEventListener('click', () => {
      btn.classList.toggle('active');
      visibleCount = 50;
      render();
    });
  });

  // Sidebar navigation (replaces old tab navigation)
  document.querySelectorAll('.sidebar-item').forEach(item => {
    item.addEventListener('click', () => {
      document.querySelectorAll('.sidebar-item').forEach(i => i.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
      item.classList.add('active');
      document.getElementById(item.dataset.tab + 'Tab').classList.add('active');
    });
  });

  // Profile Sync
  loadSyncData();
  document.getElementById('pushAllPortals')?.addEventListener('click', syncPushAll);
  document.getElementById('pullAllPortals')?.addEventListener('click', syncPullAll);
  document.getElementById('uploadCvAll')?.addEventListener('click', syncUploadCVAll);
  document.getElementById('syncConflictClose')?.addEventListener('click', () => {
    document.getElementById('syncConflictModal').style.display = 'none';
  });
  document.getElementById('syncConflictModal')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) e.target.style.display = 'none';
  });
  document.getElementById('applyConflictResolution')?.addEventListener('click', applyConflictResolutions);
  document.getElementById('cancelConflictResolution')?.addEventListener('click', () => {
    document.getElementById('syncConflictModal').style.display = 'none';
  });

  // Auto Apply tab
  loadApplyQueue();
  initApplySSE();
  initScrapeSSE();

  document.getElementById('processQueueBtn')?.addEventListener('click', processQueue);
  document.getElementById('dryRunBtn')?.addEventListener('click', processQueueDryRun);
  document.getElementById('approveAllBtn')?.addEventListener('click', approveAllReady);
  document.getElementById('linkCvsBtn')?.addEventListener('click', linkExistingCvs);
  document.getElementById('applySettingsBtn')?.addEventListener('click', () => {
    document.getElementById('settingMinScore').value = applySettings.minScore;
    document.getElementById('settingDailyCap').value = applySettings.dailyCap;
    document.getElementById('settingAutoQueue').checked = applySettings.autoQueue;
    updateCredentialIndicators();
    document.getElementById('applySettingsModal').style.display = 'flex';
  });
  document.getElementById('applySettingsClose')?.addEventListener('click', () => {
    document.getElementById('applySettingsModal').style.display = 'none';
  });
  document.getElementById('applySettingsModal')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) e.target.style.display = 'none';
  });
  document.getElementById('saveApplySettings')?.addEventListener('click', saveApplySettings);

  // Credential save buttons
  document.querySelectorAll('.btn-save-cred').forEach(btn => {
    btn.addEventListener('click', () => {
      const row = btn.closest('.credential-row');
      if (row) saveCredential(row.dataset.portal);
    });
  });

  // Modal close
  document.getElementById('modalClose').addEventListener('click', closeModal);
  document.getElementById('jobModal').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeModal();
  });

  // Cover letter modal close
  document.getElementById('coverLetterClose').addEventListener('click', closeCoverLetterModal);
  document.getElementById('coverLetterModal').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeCoverLetterModal();
  });

  // CV modal close
  document.getElementById('cvModal').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeCVModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeModal(); closeCoverLetterModal(); closeCVModal(); }
  });

  // Profile save
  document.getElementById('saveProfile').addEventListener('click', saveProfile);

  // Profile photo upload
  document.getElementById('profilePhotoUpload')?.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 500000) { showToast('Photo too large (max 500KB)', 'error'); return; }
    const reader = new FileReader();
    reader.onload = () => {
      profile.photo = reader.result; // base64 data URL
      saveState();
      loadProfileForm();
      showToast('Photo saved', 'success');
    };
    reader.readAsDataURL(file);
  });
  document.getElementById('removePhoto')?.addEventListener('click', () => {
    profile.photo = null;
    saveState();
    loadProfileForm();
    showToast('Photo removed', 'success');
  });

  // Alerts
  updateAlertButton();
  if (alertsEnabled) startAlertPolling();
  document.getElementById('enableNotify')?.addEventListener('click', () => {
    if (alertsEnabled) disableAlerts(); else enableAlerts();
  });

  // CSV export
  document.getElementById('exportCsv')?.addEventListener('click', exportCsv);

  // Theme toggle
  document.getElementById('themeToggle')?.addEventListener('click', toggleTheme);

  // Saved search presets
  loadPresets();
  document.getElementById('searchPresets')?.addEventListener('change', (e) => {
    const idx = parseInt(e.target.value);
    if (!isNaN(idx) && profile.savedSearches?.[idx]) {
      applyFilterState(profile.savedSearches[idx]);
    }
  });
  document.getElementById('savePreset')?.addEventListener('click', savePreset);
  document.getElementById('deletePreset')?.addEventListener('click', deletePreset);

  // Profile import buttons
  document.getElementById('importLinkedIn')?.addEventListener('click', () => {
    const url = document.getElementById('linkedinUrl').value.trim();
    if (!url) return;
    if (!/^https:\/\/(www\.)?linkedin\.com\/in\/.+/.test(url)) {
      const s = document.getElementById('importStatus');
      s.className = 'import-status error';
      s.textContent = 'Please enter a valid LinkedIn profile URL (e.g. https://www.linkedin.com/in/username)';
      return;
    }
    extractProfile('linkedin', url);
  });

  document.getElementById('importCvText')?.addEventListener('click', () => {
    const text = document.getElementById('cvText').value.trim();
    if (!text || text.length < 50) {
      const s = document.getElementById('importStatus');
      s.className = 'import-status error';
      s.textContent = 'Please paste more text (at least 50 characters).';
      return;
    }
    extractProfile('cv', text);
  });

  document.getElementById('importCvPdf')?.addEventListener('click', () => {
    const file = document.getElementById('cvPdfFile')?.files?.[0];
    if (!file) {
      const s = document.getElementById('importStatus');
      s.className = 'import-status error';
      s.textContent = 'Please select a PDF file first.';
      return;
    }
    if (file.size > 1.5 * 1024 * 1024) {
      const s = document.getElementById('importStatus');
      s.className = 'import-status error';
      s.textContent = 'PDF file is too large (max 1.5 MB).';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const base64 = reader.result.split(',')[1];
      extractProfile('cv-pdf', base64);
    };
    reader.onerror = () => {
      const s = document.getElementById('importStatus');
      s.className = 'import-status error';
      s.textContent = 'Failed to read file.';
    };
    reader.readAsDataURL(file);
  });

  // Scrape button
  const scrapeBtn = document.getElementById('scrapeBtn');
  const scrapeStatus = document.getElementById('scrapeStatus');
  if (scrapeBtn) {
    scrapeBtn.addEventListener('click', async () => {
      scrapeBtn.disabled = true;
      scrapeBtn.textContent = 'Scraping...';
      scrapeStatus.textContent = '';
      try {
        const customQuery = document.getElementById('customQuery')?.value.trim() || null;
        const searchKeywords = profile.searchKeywords || [];
        const opts = { method: 'POST', headers: { 'Content-Type': 'application/json' } };
        const body = {};
        if (customQuery) body.query = customQuery;
        if (searchKeywords.length) body.searchKeywords = searchKeywords;
        if (Object.keys(body).length) opts.body = JSON.stringify(body);
        const res = await fetch('/api/scrape', opts);
        const data = await res.json();
        if (data.status === 'completed') {
          scrapeStatus.textContent = `+${data.newJobs} new (${data.totalJobs} total)`;
          await loadData();
        } else if (data.status === 'already_running') {
          scrapeStatus.textContent = 'Already running...';
        } else {
          scrapeStatus.textContent = 'Failed';
        }
      } catch (err) {
        scrapeStatus.textContent = 'Server offline';
      }
      scrapeBtn.disabled = false;
      scrapeBtn.textContent = 'Scrape Now';
      setTimeout(() => { scrapeStatus.textContent = ''; }, 5000);
    });
  }
});
