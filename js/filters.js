// ── Filtering, sorting & filter UI ───────────────────────────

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

  const profileMinSalary = profile.minSalary || 0;
  const profileType = profile.preferredType || 'any';
  const applyProfileFilters = document.getElementById('useProfileFilters')?.checked;

  const showBlocked = document.getElementById('showBlocked')?.checked;
  const hideOutsourcing = document.getElementById('hideOutsourcing')?.checked;

  const salaryMinInput = parseInt(document.getElementById('filterSalaryMin')?.value) || 0;
  const salaryMaxInput = parseInt(document.getElementById('filterSalaryMax')?.value) || 0;

  let filtered = jobs.filter(job => {
    if (job.isDuplicate) return false;
    if (!showBlocked && (profile.blockedCompanies || []).some(
      bc => bc.toLowerCase() === (job.company || '').toLowerCase()
    )) return false;
    if (hideOutsourcing && job.isOutsourcing) return false;
    if (types.length && !types.includes(job.type)) return false;
    if (exps.length && !exps.includes(job.experience)) return false;
    if (contracts.length && !contracts.includes(job.contractType)) return false;
    if (statuses.length) {
      if (!statuses.includes(job.status)) return false;
    } else {
      if (job.status === 'expired' || job.status === 'hidden') return false;
    }
    if (sources.length && !sources.includes(job.source)) return false;
    if (applyProfileFilters && profileMinSalary > 0 && job.salaryMax && job.salaryMax < profileMinSalary) return false;
    if (applyProfileFilters && profileType !== 'any' && job.type !== profileType) return false;
    if (minRating || hideUnrated) {
      if (job.goworkRating) {
        if (minRating && job.goworkRating < minRating) return false;
      } else {
        if (hideUnrated) return false;
      }
    }
    // Salary range filter — only applied to jobs with listed salary
    if (salaryMinInput > 0 || salaryMaxInput > 0) {
      const jobMin = job.salaryMin || 0;
      const jobMax = job.salaryMax || 0;
      if (jobMin || jobMax) {
        if (salaryMinInput > 0 && jobMax > 0 && jobMax < salaryMinInput) return false;
        if (salaryMaxInput > 0 && jobMin > 0 && jobMin > salaryMaxInput) return false;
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

function clearAllFilters() {
  document.querySelectorAll('#filterPanel input[type="checkbox"]').forEach(cb => { cb.checked = false; });
  const defaultRating = document.querySelector('input[name="minRating"][value=""]');
  if (defaultRating) defaultRating.checked = true;
  const defaultSort = document.querySelector('input[name="sortBy"][value="score-desc"]');
  if (defaultSort) defaultSort.checked = true;
  document.querySelectorAll('.source-toggle.active').forEach(btn => btn.classList.remove('active'));
  document.getElementById('searchInput').value = '';
  const salMin = document.getElementById('filterSalaryMin');
  const salMax = document.getElementById('filterSalaryMax');
  if (salMin) salMin.value = '';
  if (salMax) salMax.value = '';
  visibleCount = 50;
  updateFilterCountBadge();
  render();
}

function getActiveFilterCount() {
  let count = 0;
  count += document.querySelectorAll('#filterPanel input[type="checkbox"]:checked').length;
  const rating = document.querySelector('input[name="minRating"]:checked');
  if (rating && rating.value !== '') count++;
  const sort = document.querySelector('input[name="sortBy"]:checked');
  if (sort && sort.value !== 'score-desc') count++;
  count += document.querySelectorAll('.source-toggle.active').length;
  if (document.getElementById('searchInput').value.trim() !== '') count++;
  if (parseInt(document.getElementById('filterSalaryMin')?.value) > 0) count++;
  if (parseInt(document.getElementById('filterSalaryMax')?.value) > 0) count++;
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
    hideOutsourcing: document.getElementById('hideOutsourcing')?.checked || false,
    salaryMin: document.getElementById('filterSalaryMin')?.value || '',
    salaryMax: document.getElementById('filterSalaryMax')?.value || ''
  };
}

function applyFilterState(preset) {
  if (!preset) return;
  document.getElementById('searchInput').value = preset.search || '';

  for (const [containerId, values] of [['filterType', preset.types], ['filterExperience', preset.exps], ['filterContract', preset.contracts], ['filterStatus', preset.statuses]]) {
    const container = document.getElementById(containerId);
    if (!container) continue;
    container.querySelectorAll('input[type="checkbox"]').forEach(cb => {
      cb.checked = (values || []).includes(cb.value);
    });
  }

  document.querySelectorAll('.source-toggle').forEach(btn => {
    btn.classList.toggle('active', (preset.sources || []).includes(btn.dataset.source));
  });

  const ratingRadio = document.querySelector(`input[name="minRating"][value="${preset.minRating || ''}"]`);
  if (ratingRadio) ratingRadio.checked = true;
  const sortRadio = document.querySelector(`input[name="sortBy"][value="${preset.sort || 'score-desc'}"]`);
  if (sortRadio) sortRadio.checked = true;

  const hideUnrated = document.getElementById('hideUnrated');
  if (hideUnrated) hideUnrated.checked = preset.hideUnrated || false;
  const useProfile = document.getElementById('useProfileFilters');
  if (useProfile) useProfile.checked = preset.useProfileFilters || false;
  const showBlocked = document.getElementById('showBlocked');
  if (showBlocked) showBlocked.checked = preset.showBlocked || false;
  const hideOutsourcing = document.getElementById('hideOutsourcing');
  if (hideOutsourcing) hideOutsourcing.checked = preset.hideOutsourcing || false;

  const salMin = document.getElementById('filterSalaryMin');
  if (salMin) salMin.value = preset.salaryMin || '';
  const salMax = document.getElementById('filterSalaryMax');
  if (salMax) salMax.value = preset.salaryMax || '';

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
