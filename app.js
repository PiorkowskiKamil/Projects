// AI Job Hunter - Warsaw
// Single-page job aggregator dashboard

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
  summary: 'Machine Learning Engineer with 3 years of experience building NLP pipelines and deploying models to production. Worked on recommendation systems, search ranking, and LLM-powered features. Comfortable with full ML lifecycle from data exploration to model serving. Looking for a team pushing the boundaries of generative AI in Warsaw.'
};

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    bookmarks = new Set(saved.bookmarks || []);
    profile = saved.profile || { ...DEFAULT_PROFILE };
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
  document.getElementById('profileExperience').value = profile.experience || 'mid';
  document.getElementById('profilePreferredType').value = profile.preferredType || 'any';
  document.getElementById('profileMinSalary').value = profile.minSalary || '';
  document.getElementById('profileSummary').value = profile.summary || '';
}

function saveProfile() {
  profile = {
    name: document.getElementById('profileName').value.trim(),
    title: document.getElementById('profileTitle').value.trim(),
    skills: document.getElementById('profileSkills').value
      .split(',').map(s => s.trim()).filter(Boolean),
    experience: document.getElementById('profileExperience').value,
    preferredType: document.getElementById('profilePreferredType').value,
    minSalary: parseInt(document.getElementById('profileMinSalary').value) || 0,
    summary: document.getElementById('profileSummary').value.trim()
  };
  scoreAllJobs();
  saveState();
  render();
  const status = document.getElementById('saveStatus');
  status.textContent = 'Saved & re-scored!';
  setTimeout(() => { status.textContent = ''; }, 2000);
}

// ── Match Scoring ───────────────────────────────────────────────
function computeMatchScore(job) {
  if (!profile.skills || profile.skills.length === 0) return null;

  let score = 0;
  let maxScore = 0;

  // Skill overlap (0-50 points)
  const profileSkillsLower = profile.skills.map(s => s.toLowerCase());
  const jobSkillsLower = (job.skills || []).map(s => s.toLowerCase());
  if (jobSkillsLower.length > 0) {
    const matches = jobSkillsLower.filter(s =>
      profileSkillsLower.some(ps => s.includes(ps) || ps.includes(s))
    ).length;
    score += (matches / jobSkillsLower.length) * 50;
  }
  maxScore += 50;

  // Experience level match (0-20 points)
  const expOrder = ['intern', 'junior', 'mid', 'senior'];
  const profileExp = expOrder.indexOf(profile.experience);
  const jobExp = expOrder.indexOf(job.experience);
  if (profileExp >= 0 && jobExp >= 0) {
    const diff = Math.abs(profileExp - jobExp);
    score += diff === 0 ? 20 : diff === 1 ? 12 : 4;
  }
  maxScore += 20;

  // Work type preference (0-15 points)
  if (profile.preferredType && profile.preferredType !== 'any') {
    score += job.type === profile.preferredType ? 15 : 5;
  } else {
    score += 15;
  }
  maxScore += 15;

  // Salary match (0-15 points)
  const jobSalaryMax = job.salaryMax || job.salaryEstMax;
  if (profile.minSalary && jobSalaryMax) {
    if (jobSalaryMax >= profile.minSalary) score += 15;
    else if (jobSalaryMax >= profile.minSalary * 0.8) score += 8;
    else score += 2;
  } else {
    score += 8;
  }
  maxScore += 15;

  return Math.round((score / maxScore) * 100);
}

function scoreAllJobs() {
  for (const job of jobs) {
    job.matchScore = computeMatchScore(job);
  }
}

// ── Data loading ────────────────────────────────────────────────
async function loadData() {
  try {
    const res = await fetch('data/mock-jobs.json');
    const data = await res.json();
    jobs = data.jobs;
    runs = data.runs;
  } catch (e) {
    console.warn('Fetch failed (file:// protocol?), loading via script tag fallback.');
    await loadDataViaScript();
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
  const sortRadio = document.querySelector('input[name="sortBy"]:checked');
  const sort = sortRadio ? sortRadio.value : 'score-desc';

  let filtered = jobs.filter(job => {
    if (job.isDuplicate) return false;
    if (types.length && !types.includes(job.type)) return false;
    if (exps.length && !exps.includes(job.experience)) return false;
    if (contracts.length && !contracts.includes(job.contractType)) return false;
    if (statuses.length && !statuses.includes(job.status)) return false;
    if (sources.length && !sources.includes(job.source)) return false;
    if (search) {
      const haystack = [
        job.title, job.company, job.description,
        ...(job.skills || [])
      ].join(' ').toLowerCase();
      if (!haystack.includes(search)) return false;
    }
    return true;
  });

  // Sort
  const [field, dir] = sort.split('-');
  const mult = dir === 'desc' ? -1 : 1;
  filtered.sort((a, b) => {
    if (field === 'score') return (a.score - b.score) * mult;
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
  });

  document.querySelectorAll('.filter-count').forEach(el => {
    const key = el.dataset.count;
    el.textContent = '(' + (counts[key] || 0) + ')';
  });
}

// ── Rendering ──────────────────────────────────────────────────
function render() {
  renderJobs();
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
    const scoreClass = job.score >= 8 ? 'score-high' : job.score >= 6 ? 'score-mid' : 'score-low';
    const typeClass = `type-${job.type}`;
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

    const matchStr = job.matchScore != null
      ? `<span class="match-badge ${job.matchScore >= 70 ? 'match-high' : job.matchScore >= 40 ? 'match-mid' : 'match-low'}">${job.matchScore}%</span>`
      : '';

    return `<tr data-id="${job.id}">
      <td class="col-score"><span class="score-badge ${scoreClass}">${job.score}/10</span>${matchStr}</td>
      <td class="col-title">
        <span class="job-title" onclick="openModal('${job.id}')">${job.title}</span>
      </td>
      <td class="col-company">${job.company}</td>
      <td class="col-salary"><span class="salary">${salaryStr}</span></td>
      <td class="col-type"><span class="type-badge ${typeClass}">${capitalize(job.type)}</span></td>
      <td class="col-level"><span class="level-badge">${capitalize(job.experience)}</span></td>
      <td class="col-contract">${job.contractType}</td>
      <td class="col-posted"><span class="${dateClass}">${formatDate(job.postedDate)}</span></td>
      <td class="col-source" title="${job.source}"><span class="source-label">${getSourceLogo(job.source)}</span></td>
      <td class="col-status">
        <select class="status-select status-${job.status}" onchange="setStatus('${job.id}', this.value)">
          ${['new','interested','applied','interview','rejected','hidden'].map(s =>
            `<option value="${s}" ${job.status === s ? 'selected' : ''}>${capitalize(s)}</option>`
          ).join('')}
        </select>
      </td>
      <td class="col-actions">
        <div class="actions">
          <button class="btn-action ${isBookmarked ? 'bookmarked' : ''}" onclick="toggleBookmark('${job.id}')" title="Bookmark">&#9733;</button>
          <button class="btn-action" onclick="openModal('${job.id}')" title="Details">View</button>
          <button class="btn-action" onclick="openCoverLetter('${job.id}')" title="Cover Letter">CL</button>
        </div>
      </td>
    </tr>`;
  }).join('');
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

function renderStats() {
  const nonDup = jobs.filter(j => !j.isDuplicate);

  // Score distribution
  const scoreGroups = { 'High (8-10)': 0, 'Mid (6-7)': 0, 'Low (1-5)': 0 };
  nonDup.forEach(j => {
    if (j.score >= 8) scoreGroups['High (8-10)']++;
    else if (j.score >= 6) scoreGroups['Mid (6-7)']++;
    else scoreGroups['Low (1-5)']++;
  });

  // Type distribution
  const types = {};
  nonDup.forEach(j => { types[j.type] = (types[j.type] || 0) + 1; });

  // Experience distribution
  const levels = {};
  nonDup.forEach(j => { levels[j.experience] = (levels[j.experience] || 0) + 1; });

  // Top skills
  const skillCount = {};
  nonDup.forEach(j => (j.skills || []).forEach(s => { skillCount[s] = (skillCount[s] || 0) + 1; }));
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
  nonDup.forEach(j => (j.skills || []).forEach(s => { skillCount[s] = (skillCount[s] || 0) + 1; }));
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

// ── Cover Letter ────────────────────────────────────────────────
function openCoverLetter(id) {
  const job = jobs.find(j => j.id === id);
  if (!job) return;

  const name = profile.name || 'Your Name';
  const title = profile.title || 'AI Professional';
  const skills = profile.skills || [];
  const summary = profile.summary || '';

  const matchedSkills = skills.filter(ps =>
    (job.skills || []).some(js =>
      js.toLowerCase().includes(ps.toLowerCase()) || ps.toLowerCase().includes(js.toLowerCase())
    )
  );
  const otherSkills = skills.filter(s => !matchedSkills.includes(s));

  const letter = `Dear Hiring Team at ${job.company},

I am writing to express my strong interest in the ${job.title} position. As a ${title} with expertise in ${matchedSkills.length ? matchedSkills.join(', ') : skills.slice(0, 3).join(', ')}, I believe I would be a valuable addition to your team.

${matchedSkills.length ? `My skills in ${matchedSkills.join(', ')} directly align with the requirements of this role.` : ''} ${otherSkills.length ? `I also bring experience with ${otherSkills.slice(0, 4).join(', ')}, which can add additional value to the team.` : ''}

${summary ? summary : 'I am passionate about leveraging AI technology to solve real-world problems and am excited about the opportunity to contribute to your organization.'}

I am ${profile.preferredType === 'any' ? 'flexible about' : `looking for ${profile.preferredType}`} work arrangements and am ready to start as soon as possible.

I would welcome the opportunity to discuss how my experience and skills can contribute to ${job.company}'s goals. Thank you for considering my application.

Best regards,
${name}`;

  document.getElementById('coverLetterBody').innerHTML = `
    <h2>Cover Letter Draft</h2>
    <div class="cover-letter-meta">
      <strong>${job.title}</strong> at ${job.company}
    </div>
    <div class="cover-letter-output">
      <pre id="coverLetterText">${letter}</pre>
    </div>
    <div class="cover-letter-actions">
      <button class="btn-primary" onclick="copyCoverLetter()">Copy to Clipboard</button>
    </div>
  `;
  document.getElementById('coverLetterModal').style.display = 'flex';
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

// ── Modal ───────────────────────────────────────────────────────
function openModal(id) {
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

  document.getElementById('modalBody').innerHTML = `
    <div class="modal-header">
      <h2>${job.title}</h2>
      <div class="company-name">${job.company} &middot; ${job.location}</div>
    </div>

    <div class="modal-meta">
      <div class="meta-item">Score: <span class="meta-value">${job.score}/10</span></div>
      <div class="meta-item">Salary: <span class="meta-value">${salaryStr}</span></div>
      <div class="meta-item">Type: <span class="meta-value">${capitalize(job.type)}</span></div>
      <div class="meta-item">Level: <span class="meta-value">${capitalize(job.experience)}</span></div>
      <div class="meta-item">Contract: <span class="meta-value">${job.contractType}</span></div>
      <div class="meta-item">Posted: <span class="meta-value">${formatDate(job.postedDate)}</span></div>
      <div class="meta-item">Source: <span class="meta-value">${job.source}</span></div>
    </div>

    <div class="modal-skills">
      ${(job.skills || []).map(s => `<span class="skill-tag">${s}</span>`).join('')}
    </div>

    <div class="modal-description">${job.description}</div>

    <div class="modal-notes">
      <label>Personal Notes</label>
      <textarea id="jobNotes" placeholder="Add your notes about this job..."
        oninput="updateNotes('${job.id}', this.value)">${job.notes || ''}</textarea>
    </div>

    <a class="modal-link" href="${job.url}" target="_blank" rel="noopener">Open on ${job.source} &rarr;</a>
  `;

  document.getElementById('jobModal').style.display = 'flex';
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

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeModal(); closeCoverLetterModal(); }
  });

  // Profile save
  document.getElementById('saveProfile').addEventListener('click', saveProfile);
});
