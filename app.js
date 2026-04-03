// AI Job Hunter - Warsaw
// Single-page job aggregator dashboard

// Helper: extract skill name from string or {name, level} object
const skillName = (s) => typeof s === 'string' ? s : (s?.name || '');

let jobs = [];
let runs = [];
let bookmarks = new Set();
let profile = {};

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
  ]
};

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    bookmarks = new Set(saved.bookmarks || []);
    profile = { ...DEFAULT_PROFILE, ...(saved.profile || {}) };
    if (saved.jobStates) {
      for (const job of jobs) {
        if (saved.jobStates[job.id]) {
          job.status = saved.jobStates[job.id].status || job.status;
          job.notes = saved.jobStates[job.id].notes || job.notes;
        }
      }
    }
  } catch { /* ignore */ }
}

function saveState() {
  const jobStates = {};
  for (const job of jobs) {
    jobStates[job.id] = { status: job.status, notes: job.notes };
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
  // Sync search keywords to server (so auto-scrapes use them)
  if (profile.searchKeywords?.length) {
    fetch('/api/search-keywords', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(profile.searchKeywords)
    }).catch(() => {});
  }
  const status = document.getElementById('saveStatus');
  status.textContent = 'Saved & re-scored!';
  setTimeout(() => { status.textContent = ''; }, 2000);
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
  return str.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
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

  // --- Final blend: 70% skill fit + 30% GoWork ---
  let score;
  if (goworkScore !== null) {
    score = skillFit * 0.7 + goworkScore * 0.3;
  } else {
    // No GoWork data — score based on skill fit alone
    score = skillFit;
  }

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

  let filtered = jobs.filter(job => {
    if (job.isDuplicate) return false;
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
    if (field === 'salary') return ((a.salaryMax || a.salaryEstMax || 0) - (b.salaryMax || b.salaryEstMax || 0)) * mult;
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
  if (currentView === 'cards') renderJobCards();
  else renderJobs();
  renderStats();
  renderRuns();
  renderTrends();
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

    return `<tr data-id="${job.id}" class="${isExpired ? 'row-expired' : ''}">
      <td class="col-score"><span class="score-badge" style="${scoreGradient(ms)}">${ms}%</span></td>
      <td class="col-title">
        <span class="job-title" onclick="openModal('${job.id}')">${job.title}</span>
        ${topSkills.length ? `<div class="inline-skills">${topSkills.map(s => `<span class="inline-skill">${esc(s)}</span>`).join('')}</div>` : ''}
      </td>
      <td class="col-company">${esc(job.company)}${job.goworkRating
        ? `<a class="rating-badge" style="${ratingGradient(job.goworkRating)}" href="${job.goworkUrl || '#'}" target="_blank" title="GoWork: ${job.goworkRating.toFixed(1)}/5 (${job.goworkReviewCount || 0} reviews)">${job.goworkRating.toFixed(1)}<span class="rating-count">(${job.goworkReviewCount || 0})</span></a>`
        : '<span class="rating-badge rating-niche" title="Not rated on GoWork — likely niche or international">Niche</span>'}</td>
      <td class="col-salary"><span class="salary">${salaryStr}</span></td>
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
  if (view === 'cards') renderJobCards();
  else renderJobs();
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
  const skillCount = {};
  nonDup.forEach(j => (j.skills || []).forEach(s => { const n = skillName(s); if (n) skillCount[n] = (skillCount[n] || 0) + 1; }));
  const sorted = Object.entries(skillCount).sort((a, b) => b[1] - a[1]);
  const max = sorted[0]?.[1] || 1;

  const profileSkillsLower = (profile.skills || []).map(s => s.toLowerCase());

  document.getElementById('trendsContent').innerHTML = `
    <div class="trend-bars">
      ${sorted.map(([skill, count]) => {
        const pct = (count / max) * 100;
        const isMatch = profileSkillsLower.some(ps =>
          skill.toLowerCase().includes(ps) || ps.includes(skill.toLowerCase())
        );
        return `<div class="trend-row">
          <span class="trend-label ${isMatch ? 'trend-match' : ''}">${skill}</span>
          <div class="trend-bar-track">
            <div class="trend-bar-fill ${isMatch ? 'trend-bar-match' : ''}" style="width:${pct}%"></div>
          </div>
          <span class="trend-count">${count}</span>
        </div>`;
      }).join('')}
    </div>
    ${profileSkillsLower.length ? '<p class="trend-legend">Highlighted skills match your profile.</p>' : '<p class="trend-legend">Add skills in your Profile to see matches highlighted.</p>'}
  `;
}

// ── Language toggle ─────────────────────────────────────────────
let genLanguage = 'en';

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

    <div class="modal-notes">
      <label>Personal Notes</label>
      <textarea id="jobNotes" placeholder="Add your notes about this job..."
        oninput="updateNotes('${job.id}', this.value)">${job.notes || ''}</textarea>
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
function setStatus(id, status) {
  const job = jobs.find(j => j.id === id);
  if (job) {
    job.status = status;
    saveState();
    render();
  }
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
