// AI Job Hunter - Warsaw
// Single-page job aggregator dashboard

// ── Theme (load early to prevent flash) ────────────────────────
(function initTheme() {
  const saved = localStorage.getItem('theme');
  if (saved) document.documentElement.dataset.theme = saved;
})();

// Helper: extract skill name from string or {name, level} object
const skillName = (s) => typeof s === 'string' ? s : (s?.name || '');

let jobs = [];
let runs = [];
let bookmarks = new Set();
let profile = {};
let genLanguage = 'en';

// ── Persistence (localStorage) ──────────────────────────────────
const STORAGE_KEY = 'ai-job-hunter';

const DEFAULT_PROFILE = {
  name: 'Jan Kowalski',
  title: 'ML Engineer',
  skills: ['Python', 'PyTorch', 'TensorFlow', 'NLP', 'LLM', 'RAG', 'SQL', 'Docker', 'Kubernetes', 'AWS', 'MLOps', 'Scikit-learn', 'Pandas'],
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
          if (s.interviewPrep) job.interviewPrep = s.interviewPrep;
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
    if (job.interviewPrep) state.interviewPrep = job.interviewPrep;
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
  document.getElementById('profileSkills').value = (profile.skills || []).join(', ');
  document.getElementById('profileSearchKeywords').value = (profile.searchKeywords || []).join(', ');
  document.getElementById('profileDiscordWebhook').value = profile.discordWebhook || '';
  document.getElementById('profileExperience').value = profile.experience || 'mid';
  document.getElementById('profilePreferredType').value = profile.preferredType || 'any';
  document.getElementById('profileMinSalary').value = profile.minSalary || '';
  document.getElementById('profileSummary').value = profile.summary || '';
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
    skills: document.getElementById('profileSkills').value
      .split(',').map(s => s.trim()).filter(Boolean),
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
    languages: collectEntries('languageEntries', ['language', 'level'])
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

    statusEl.className = 'import-status success';
    statusEl.textContent = 'Profile data extracted! Review the fields below, then click "Save Profile & Re-score Jobs".';
    setTimeout(() => { statusEl.textContent = ''; statusEl.className = 'import-status'; }, 8000);
  } catch (err) {
    statusEl.className = 'import-status error';
    statusEl.textContent = `Extraction failed: ${err.message}`;
    setTimeout(() => { statusEl.textContent = ''; statusEl.className = 'import-status'; }, 10000);
  }
}

function applyExtractedProfile(extracted) {
  if (extracted.name) profile.name = extracted.name;
  if (extracted.title) profile.title = extracted.title;
  if (extracted.skills?.length) profile.skills = extracted.skills;
  if (extracted.experience) profile.experience = extracted.experience;
  if (extracted.summary) profile.summary = extracted.summary;
  if (extracted.workHistory?.length) profile.workHistory = extracted.workHistory;
  if (extracted.education?.length) profile.education = extracted.education;
  if (extracted.projects?.length) profile.projects = extracted.projects;
  if (extracted.certifications?.length) profile.certifications = extracted.certifications;
  if (extracted.languages?.length) profile.languages = extracted.languages;

  loadProfileForm();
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
    if (prepEl) prepEl.innerHTML = `<div class="prep-content">${data.prep.replace(/\n/g, '<br>')}</div>`;
  } catch (err) {
    if (prepEl) prepEl.innerHTML = `<div class="error-message">Server offline</div>`;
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
    showBlocked: document.getElementById('showBlocked')?.checked || false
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

function addEntry(section) {
  if (!profile[section]) profile[section] = [];
  const templates = {
    workHistory: { title: '', company: '', from: '', to: '', description: '' },
    education: { institution: '', degree: '', from: '', to: '' },
    projects: { name: '', techStack: '', description: '', link: '' },
    certifications: { name: '', issuer: '', date: '' },
    languages: { language: '', level: 'intermediate' }
  };
  profile[section].push({ ...templates[section] });
  const renderers = { workHistory: renderWorkEntries, education: renderEducationEntries, projects: renderProjectEntries, certifications: renderCertEntries, languages: renderLanguageEntries };
  renderers[section]();
}

function removeEntry(section, index) {
  if (!profile[section]) return;
  profile[section].splice(index, 1);
  const renderers = { workHistory: renderWorkEntries, education: renderEducationEntries, projects: renderProjectEntries, certifications: renderCertEntries, languages: renderLanguageEntries };
  renderers[section]();
}

function esc(str) {
  if (!str) return '';
  return str.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// GoWork rating → gradient color (1.0 red → 3.0 yellow → 5.0 green)
function ratingGradient(rating) {
  const hue = Math.round(((rating - 1) / 4) * 120);
  return `color: hsl(${hue}, 70%, 55%); background: hsla(${hue}, 70%, 55%, 0.12);`;
}

// Match score → gradient color (0% red → 50% yellow → 100% green)
function scoreGradient(score) {
  const hue = Math.round((score / 100) * 120);
  return `color: hsl(${hue}, 70%, 55%); background: hsla(${hue}, 70%, 55%, 0.12);`;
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
  const profileSkillsLower = profile.skills.map(s => s.toLowerCase());
  let techScore = 0;
  let techMax = 0;

  for (const skill of techSkills) {
    const weight = skill.level === 'nice to have' ? 0.5 : 1.0;
    techMax += weight;
    const matched = profileSkillsLower.some(ps => skill.name.includes(ps) || ps.includes(skill.name));
    if (matched) techScore += weight;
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
  if (isCompanyBoosted(job.company)) score += 10;

  return Math.max(0, Math.min(100, Math.round(score)));
}

function scoreAllJobs() {
  for (const job of jobs) {
    job.matchScore = computeMatchScore(job);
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

  let filtered = jobs.filter(job => {
    if (job.isDuplicate) return false;
    // Company blacklist — filter toggle (hidden by default)
    if (!showBlocked && (profile.blockedCompanies || []).some(
      bc => bc.toLowerCase() === (job.company || '').toLowerCase()
    )) return false;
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
  renderHeaderStats();
  updateFilterCounts();
}

function renderHeaderStats() {
  const total = jobs.filter(j => !j.isDuplicate).length;
  const applied = jobs.filter(j => j.status === 'applied').length;
  const interested = jobs.filter(j => j.status === 'interested').length;
  const bookmarked = bookmarks.size;

  document.getElementById('headerStats').innerHTML = `
    <span class="stat"><span class="stat-value">${total}</span> jobs</span>
    <span class="stat"><span class="stat-value">${interested}</span> interested</span>
    <span class="stat"><span class="stat-value">${applied}</span> applied</span>
    <span class="stat"><span class="stat-value">${bookmarked}</span> bookmarked</span>
  `;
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

  tbody.innerHTML = filtered.map(job => {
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

    return `<tr data-id="${job.id}" class="${isExpired ? 'row-expired' : ''} ${boosted ? 'row-boosted' : ''}">
      <td class="col-score"><span class="score-badge" style="${scoreGradient(ms)}">${ms}%</span></td>
      <td class="col-title">
        <span class="job-title" onclick="openModal('${job.id}')">${job.title}</span>
        ${topSkills.length ? `<div class="inline-skills">${topSkills.map(s => `<span class="inline-skill">${esc(s)}</span>`).join('')}</div>` : ''}
      </td>
      <td class="col-company">${esc(job.company)}${boosted ? '<span class="boost-badge" title="Boosted company">&#9733;</span>' : ''}${job.goworkRating
        ? `<a class="rating-badge" style="${ratingGradient(job.goworkRating)}" href="${job.goworkUrl || '#'}" target="_blank" title="GoWork: ${job.goworkRating.toFixed(1)}/5 (${job.goworkReviewCount || 0} reviews)">${job.goworkRating.toFixed(1)}<span class="rating-count">(${job.goworkReviewCount || 0})</span></a>`
        : '<span class="rating-badge rating-niche" title="Not rated on GoWork — likely niche or international">Niche</span>'}</td>
      <td class="col-salary"><span class="salary">${salaryStr}</span>${belowFloor ? '<span class="salary-below" title="Below your minimum salary">&#9660;</span>' : ''}</td>
      <td class="col-type"><span class="type-badge ${typeClass}">${capitalize(job.type)}</span></td>
      <td class="col-level"><span class="level-badge">${capitalize(job.experience)}</span></td>
      <td class="col-contract">${job.contractType}</td>
      <td class="col-posted"><span class="${dateClass}">${formatDate(job.postedDate)}</span></td>
      <td class="col-source" title="${job.source}"><span class="source-label">${getSourceLogo(job.source)}</span></td>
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
          <button class="btn-action btn-ai" onclick="openAICV('${job.id}')" title="AI CV">CV</button>
          <button class="btn-action btn-ai" onclick="openAICoverLetter('${job.id}')" title="AI Cover Letter">CL</button>
          <button class="btn-action btn-block" onclick="blockCompany('${esc(job.company)}')" title="Block this company">&#10005;</button>
        </div>
      </td>
    </tr>`;
  }).join('');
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

  container.innerHTML = filtered.map(job => {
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
        <span class="score-badge" style="${scoreGradient(ms)}">${ms}%</span>
      </div>
      <h3 class="card-title">${job.title}</h3>
      <div class="card-meta">
        <span class="type-badge type-${job.type}">${capitalize(job.type)}</span>
        <span class="level-badge">${capitalize(job.experience)}</span>
        ${salaryStr ? `<span class="card-salary">${salaryStr}</span>` : ''}
        <span class="card-date">${formatDate(job.postedDate)}</span>
      </div>
      ${topSkills.length ? `<div class="card-skills">${topSkills.map(s => `<span class="inline-skill">${esc(s)}</span>`).join('')}</div>` : ''}
    </div>`;
  }).join('');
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
    { status: 'applied', title: 'Applied', color: 'var(--green)' },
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
      <div class="kanban-cards">
        ${jobs.map(job => {
          const ms = job.matchScore || 0;
          const salary = job.salaryMin && job.salaryMax
            ? `${(job.salaryMin/1000).toFixed(0)}k-${(job.salaryMax/1000).toFixed(0)}k`
            : '';
          return `<div class="kanban-card" draggable="true"
            ondragstart="event.dataTransfer.setData('text/plain','${job.id}'); this.classList.add('dragging')"
            ondragend="this.classList.remove('dragging')"
            onclick="openModal('${job.id}')">
            <div class="kanban-card-top">
              <span class="score-badge" style="${scoreGradient(ms)}">${ms}%</span>
              ${salary ? `<span class="kanban-salary">${salary}</span>` : ''}
            </div>
            <div class="kanban-card-title">${esc(job.title)}</div>
            <div class="kanban-card-company">${esc(job.company)}</div>
            <div class="kanban-card-meta">${job.source} &middot; ${formatDate(job.postedDate)}</div>
          </div>`;
        }).join('')}
      </div>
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
  const profileSkillsLower = (profile.skills || []).map(s => s.toLowerCase());

  // Count all skills in job listings
  const skillCount = {};
  nonDup.forEach(j => (j.skills || []).forEach(s => {
    const n = skillName(s).toLowerCase();
    if (n && n.length > 1) skillCount[n] = (skillCount[n] || 0) + 1;
  }));

  const sorted = Object.entries(skillCount).sort((a, b) => b[1] - a[1]);
  const maxCount = sorted[0]?.[1] || 1;

  // Categorize
  const strengths = [];
  const gaps = [];
  const rare = [];

  for (const [skill, count] of sorted) {
    const hasSkill = profileSkillsLower.some(ps => skill.includes(ps) || ps.includes(skill));
    if (hasSkill && count >= 5) strengths.push({ skill, count });
    else if (!hasSkill && count >= 8) gaps.push({ skill, count });
    else if (hasSkill && count < 5) rare.push({ skill, count });
  }

  const renderList = (items, color, label) => {
    if (!items.length) return `<div class="skill-gap-empty">No ${label.toLowerCase()} found</div>`;
    return items.map((item, i) => {
      const pct = (item.count / maxCount) * 100;
      return `<div class="skill-gap-row">
        <span class="skill-gap-rank">${i + 1}</span>
        <span class="skill-gap-name">${item.skill}</span>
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
        <h3 class="skill-gap-title" style="color:var(--green)">Your Strengths <span class="skill-gap-subtitle">${strengths.length} skills in demand</span></h3>
        ${renderList(strengths, 'var(--green)', 'Strengths')}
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
        <div class="funnel-bar-track"><div class="funnel-bar-fill" style="width:${(applied.length / funnelMax) * 100}%;background:var(--green)">${applied.length}</div></div>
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
          <span class="source-stat-name">${src}</span>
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
      <td>${run.timestamp}</td>
      <td>${run.query}</td>
      <td>${run.source}</td>
      <td><span class="type-badge type-${run.status === 'completed' ? 'remote' : 'hybrid'}">${run.status}</span></td>
      <td>${run.found}</td>
      <td>${run.qualified}</td>
      <td>${run.duplicates}</td>
      <td>${run.new}</td>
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
        <strong>${h.source}</strong>
      </div>
      <div class="health-stats">
        <span>Found: ${h.found}</span>
        <span>New: ${h.newJobs} ${h.trend === 'up' ? '&#9650;' : h.trend === 'down' ? '&#9660;' : '&#8594;'}</span>
      </div>
      <div class="health-time">${h.lastRun}</div>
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
            <span>${skill}</span>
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
        ${topCompanies.map(([c, v]) => `<li><span>${c}</span><span>${v}</span></li>`).join('')}
      </ul>
    </div>
  `;
}

// ── Trends ──────────────────────────────────────────────────────
function renderTrends() {
  const nonDup = jobs.filter(j => !j.isDuplicate);
  const profileSkillsLower = (profile.skills || []).map(s => s.toLowerCase());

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
            <div class="trend-bar-track"><div class="trend-bar-fill" style="width:${pct}%;background:var(--green)"></div></div>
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
          <span class="trend-label">${name}</span>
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
            <span class="trend-label ${isMatch ? 'trend-match' : ''}">${skill}${trending}</span>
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
async function openAICoverLetter(id) {
  const job = jobs.find(j => j.id === id);
  if (!job) return;

  const modal = document.getElementById('coverLetterModal');
  const body = document.getElementById('coverLetterBody');

  body.innerHTML = `
    <h2>AI Cover Letter ${langToggleHTML()}</h2>
    <div class="cover-letter-meta">
      <strong>${esc(job.title)}</strong> at ${esc(job.company)}
    </div>
    <div class="generating-indicator">Generating tailored cover letter...</div>
  `;
  modal.style.display = 'flex';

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
    body.innerHTML = `
      <h2>AI Cover Letter ${langToggleHTML()}</h2>
      <div class="cover-letter-meta">
        <strong>${esc(job.title)}</strong> at ${esc(job.company)}
      </div>
      <div class="cover-letter-output">
        <pre id="coverLetterText">${esc(data.coverLetter)}</pre>
      </div>
      <div class="cover-letter-actions">
        <button class="btn-primary" onclick="copyCoverLetter()">Copy to Clipboard</button>
        <button class="btn-secondary" onclick="openAICoverLetter('${job.id}')">Regenerate</button>
      </div>
    `;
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

  body.innerHTML = `
    <h2>Generate Tailored CV ${langToggleHTML()}</h2>
    <div class="cover-letter-meta">
      <strong>${esc(job.title)}</strong> at ${esc(job.company)}
    </div>
    <div class="cv-format-selector">
      <label>CV Format:</label>
      <select id="cvFormatSelect">
        <option value="chronological">Chronological</option>
        <option value="functional">Functional (Skills-based)</option>
        <option value="hybrid">Hybrid</option>
      </select>
      <button class="btn-primary" id="generateCVBtn" onclick="generateCV('${job.id}')">Generate CV</button>
    </div>
    <div id="cvOutput"></div>
  `;
  modal.style.display = 'flex';
}

async function generateCV(id) {
  const job = jobs.find(j => j.id === id);
  if (!job) return;

  const format = document.getElementById('cvFormatSelect').value;
  const btn = document.getElementById('generateCVBtn');
  const output = document.getElementById('cvOutput');

  btn.disabled = true;
  btn.textContent = 'Generating...';
  output.innerHTML = '<div class="generating-indicator">Crafting your tailored CV...</div>';

  try {
    const res = await fetch('/api/generate-cv', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile, job, format, language: genLanguage })
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Server error' }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }

    const data = await res.json();
    output.innerHTML = `
      <div class="cover-letter-output">
        <pre id="cvText">${esc(data.cv)}</pre>
      </div>
      <div class="cover-letter-actions">
        <button class="btn-primary" onclick="copyCV()">Copy to Clipboard</button>
        <button class="btn-secondary" onclick="downloadCV('${esc(job.company)}')">Download as .txt</button>
        <button class="btn-secondary" onclick="generateCV('${job.id}')">Regenerate</button>
      </div>
    `;
  } catch (err) {
    output.innerHTML = `<div class="error-message">Failed to generate: ${esc(err.message)}<br><small>Make sure the server is running and ANTHROPIC_API_KEY is set in .env</small></div>`;
  }

  btn.disabled = false;
  btn.textContent = 'Generate CV';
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
function renderDescription(html) {
  if (!html) return '<em class="desc-empty">No description available</em>';
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/<form[\s\S]*?<\/form>/gi, '')
    .replace(/<input[^>]*>/gi, '')
    .replace(/on\w+\s*=\s*"[^"]*"/gi, '')
    .replace(/on\w+\s*=\s*'[^']*'/gi, '');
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
      <h2>${job.title}</h2>
      <div class="company-name">${job.company} &middot; ${job.location}</div>
    </div>

    <div class="modal-meta">
      <div class="meta-item">Match: <span class="meta-value">${job.matchScore != null ? job.matchScore + '%' : 'N/A'}</span></div>
      <div class="meta-item">GoWork: ${job.goworkRating
        ? `<span class="meta-value" style="${ratingGradient(job.goworkRating)}">${job.goworkRating.toFixed(1)}/5 (${job.goworkReviewCount || 0} reviews)</span>`
        : '<span class="meta-value" style="color:#9b8ec4">Niche</span>'}</div>
      <div class="meta-item">Salary: <span class="meta-value">${salaryStr}</span></div>
      <div class="meta-item">Type: <span class="meta-value">${capitalize(job.type)}</span></div>
      <div class="meta-item">Level: <span class="meta-value">${capitalize(job.experience)}</span></div>
      <div class="meta-item">Contract: <span class="meta-value">${job.contractType}</span></div>
      <div class="meta-item">Posted: <span class="meta-value">${formatDate(job.postedDate)}</span></div>
      <div class="meta-item">Source: <span class="meta-value">${job.source}</span></div>
    </div>

    <div class="modal-skills">
      ${(job.skills || []).map(s => {
        const name = skillName(s);
        const level = typeof s === 'string' ? null : s.level;
        const cls = level === 'nice to have' ? 'skill-tag nice-to-have'
          : (level && /^[ABC]\d/i.test(level)) ? 'skill-tag language'
          : 'skill-tag';
        const badge = level ? ` <small>(${level})</small>` : '';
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
        oninput="updateNotes('${job.id}', this.value)">${job.notes || ''}</textarea>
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
      <div id="modalPrepContent">${job.interviewPrep ? `<div class="prep-content">${job.interviewPrep.replace(/\n/g, '<br>')}</div>` : ''}</div>
    </div>` : ''}

    <div class="modal-company-actions">
      <button class="btn-secondary" onclick="boostCompany('${esc(job.company)}'); closeModal();" title="Boost all jobs from this company">${isCompanyBoosted(job.company) ? 'Boosted &#9733;' : 'Boost company'}</button>
      <button class="btn-secondary btn-danger" onclick="blockCompany('${esc(job.company)}'); closeModal();" title="Hide all jobs from this company">Block company</button>
    </div>

    <a class="modal-link" href="${job.url}" target="_blank" rel="noopener">Open on ${job.source} &rarr;</a>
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
    // Auto-generate cover letter in background
    if (!job.coverLetter) autoGenerateCL(job);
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

// ── Event listeners ─────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  loadData();

  // Search
  document.getElementById('searchInput').addEventListener('input', render);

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

  // Checkbox and radio filters
  filterPanel.addEventListener('change', render);

  // Source toggle buttons
  document.querySelectorAll('.source-toggle').forEach(btn => {
    btn.addEventListener('click', () => {
      btn.classList.toggle('active');
      render();
    });
  });

  // Tabs
  document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
      tab.classList.add('active');
      document.getElementById(tab.dataset.tab + 'Tab').classList.add('active');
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
