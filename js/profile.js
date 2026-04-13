// ── Profile form & data management ───────────────────────────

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

function blockCompany(company) {
  if (!company) return;
  if (!profile.blockedCompanies) profile.blockedCompanies = [];
  const n = company.trim();
  if (!profile.blockedCompanies.some(c => c.toLowerCase() === n.toLowerCase())) {
    profile.blockedCompanies.push(n);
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
  const n = company.trim();
  if (!profile.boostedCompanies.some(c => c.toLowerCase() === n.toLowerCase())) {
    profile.boostedCompanies.push(n);
    saveState();
    scoreAllJobs();
    render();
  }
}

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
  // Sync profile to server for server-side scoring
  fetch('/api/profile', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(profile)
  }).catch(() => {});
  const status = document.getElementById('saveStatus');
  status.textContent = 'Saved & re-scored!';
  setTimeout(() => { status.textContent = ''; }, 2000);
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

function applyExtractedProfile(extracted) {
  if (extracted.name && !profile.name) profile.name = extracted.name;
  if (extracted.title && !profile.title) profile.title = extracted.title;
  if (extracted.experience && !profile.experience) profile.experience = extracted.experience;
  if (extracted.summary && !profile.summary) profile.summary = extracted.summary;

  if (extracted.skills?.length) {
    const seen = new Map((profile.skills || []).map(s => [norm(skillName(s)), s]));
    for (const s of extracted.skills) {
      const key = norm(skillName(s));
      const incoming = typeof s === 'string' ? { name: s, level: 'proficient' } : s;
      if (!seen.has(key)) seen.set(key, incoming);
    }
    profile.skills = [...seen.values()];
  }

  if (extracted.workHistory?.length) {
    profile.workHistory = mergeByKey(
      profile.workHistory || [], extracted.workHistory,
      w => norm(w.title) + '||' + norm(w.company),
      (a, b) => (a.description || '').length >= (b.description || '').length ? a : b
    );
  }

  if (extracted.education?.length) {
    profile.education = mergeByKey(
      profile.education || [], extracted.education,
      e => norm(e.institution) + '||' + norm(e.degree),
      (a) => a
    );
  }

  if (extracted.projects?.length) {
    profile.projects = mergeByKey(
      profile.projects || [], extracted.projects,
      p => norm(p.name),
      (a, b) => (a.description || '').length >= (b.description || '').length ? a : b
    );
  }

  if (extracted.certifications?.length) {
    profile.certifications = mergeByKey(
      profile.certifications || [], extracted.certifications,
      c => norm(c.name) + '||' + norm(c.issuer),
      (a) => a
    );
  }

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

// ── Profile entry renderers ────────────────────────────────────

function renderWorkEntries() {
  const entries = profile.workHistory || [];
  document.getElementById('workHistoryEntries').innerHTML = entries.map((w, i) => `
    <div class="entry-card">
      <button class="btn-remove" data-action="remove-entry" data-section="workHistory" data-index="${i}">&times;</button>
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
      <button class="btn-remove" data-action="remove-entry" data-section="education" data-index="${i}">&times;</button>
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
      <button class="btn-remove" data-action="remove-entry" data-section="projects" data-index="${i}">&times;</button>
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
      <button class="btn-remove" data-action="remove-entry" data-section="certifications" data-index="${i}">&times;</button>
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
      <button class="btn-remove" data-action="remove-entry" data-section="languages" data-index="${i}">&times;</button>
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
      <button class="btn-remove" data-action="remove-entry" data-section="skills" data-index="${i}">&times;</button>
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

function exportProfile() {
  const data = JSON.stringify(profile, null, 2);
  const blob = new Blob([data], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `profile-${(profile.name || 'export').replace(/\s+/g, '-').toLowerCase()}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('Profile exported', 'success');
}

function importProfile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const imported = JSON.parse(reader.result);
      const requiredFields = ['name', 'skills'];
      const hasRequired = requiredFields.some(f => imported[f]);
      if (!hasRequired) {
        showToast('Invalid profile file — missing name or skills', 'error');
        return;
      }
      const allowedKeys = Object.keys(DEFAULT_PROFILE);
      for (const key of allowedKeys) {
        if (imported[key] !== undefined) profile[key] = imported[key];
      }
      saveState();
      loadProfileForm();
      scoreAllJobs();
      render();
      showToast('Profile imported and applied', 'success');
    } catch {
      showToast('Failed to parse profile JSON', 'error');
    }
  };
  reader.readAsText(file);
}
