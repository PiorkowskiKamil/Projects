// ── All view rendering ─────────────────────────────────────────

// Salary below this threshold (PLN) is likely unconverted hourly/daily — treat as missing
const SALARY_DISPLAY_FLOOR = 500;

function formatSalaryK(min, max) {
  if (!min || !max || min < SALARY_DISPLAY_FLOOR || max < SALARY_DISPLAY_FLOOR) return null;
  return `${(min / 1000).toFixed(0)}k–${(max / 1000).toFixed(0)}k`;
}

function formatSalaryDetail(job, { includePln = false, compact = false } = {}) {
  const salaryInfo = typeof getComparableSalary === 'function' ? getComparableSalary(job) : null;
  if (!salaryInfo) return '<span class="salary-not-listed">Needs enrichment</span>';

  const value = `${salaryInfo.kind === 'estimated' ? '~' : ''}${formatSalaryK(salaryInfo.min, salaryInfo.max)}${includePln ? ' PLN' : ''}`;
  if (compact) return `${value}${salaryInfo.kind === 'estimated' ? ' est.' : ''}`;

  const label = salaryInfo.kind === 'estimated' ? 'Enriched estimate' : 'Listed range';
  const valueClass = salaryInfo.kind === 'estimated' ? 'salary-est' : 'salary-listed';
  return `<span class="${valueClass}">${value}</span><span class="salary-kind">${label}</span>`;
}

function isSalaryDetailVisible() {
  return document.getElementById('showSalaryDetail')?.checked !== false;
}

function updateSalaryDetailVisibility() {
  const show = isSalaryDetailVisible();
  document.body.classList.toggle('salary-detail-hidden', !show);
  document.body.classList.toggle('status-controls-hidden', document.getElementById('showStatusControls')?.checked !== true);
  document.body.classList.toggle('row-actions-hidden', document.getElementById('showRowActions')?.checked !== true);
  const salaryHeader = document.querySelector('#jobsTable th.col-salary');
  if (salaryHeader) salaryHeader.textContent = show ? 'Salary' : 'Work';
}

const _decodeEl = typeof document !== 'undefined' ? document.createElement('textarea') : null;
function decodeHTMLEntities(str) {
  if (!_decodeEl || !str) return str || '';
  _decodeEl.innerHTML = str;
  return _decodeEl.value;
}

// Allowlist config for job-description sanitization.
// Kept in sync with tests/sanitize-logic.js. Any change here must be mirrored there.
const SANITIZE_CONFIG = {
  ALLOWED_TAGS: ['p', 'ul', 'ol', 'li', 'b', 'strong', 'i', 'em', 'br', 'a', 'h3', 'h4', 'h5'],
  ALLOWED_ATTR: ['href', 'target', 'rel'],
  ALLOWED_URI_REGEXP: /^(?:https?:|#|\/)/i
};

function renderDescription(html) {
  if (!html) return '<em class="desc-empty">No description available</em>';
  if (html.includes('&lt;') || html.includes('&amp;')) html = decodeHTMLEntities(html);

  // Prefer native Sanitizer (spec still evolving — only when both trustedTypes
  // and Element.prototype.setHTML are present).
  if (typeof window !== 'undefined'
    && window.trustedTypes
    && typeof Element !== 'undefined'
    && typeof Element.prototype.setHTML === 'function') {
    try {
      const div = document.createElement('div');
      div.setHTML(html, { sanitizer: new Sanitizer() });
      return div.innerHTML;
    } catch { /* fall through to DOMPurify */ }
  }

  if (typeof DOMPurify !== 'undefined' && typeof DOMPurify.sanitize === 'function') {
    return DOMPurify.sanitize(html, SANITIZE_CONFIG);
  }

  // DOMPurify failed to load — never return raw HTML. Degrade to escaped plain text.
  return esc(html);
}

function renderExpiryBar(job, forModal = false) {
  const fallback = forModal
    ? ''
    : '<div class="expiry-bar-missing" title="Expiration date not published by this portal">—</div>';
  if (!job.expiresAt) return fallback;
  const posted = new Date(job.postedDate);
  const expires = new Date(job.expiresAt);
  if (isNaN(posted) || isNaN(expires) || expires <= posted) return fallback;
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

function showNoResults(el) {
  const labels = getActiveFilterLabels();
  if (labels.length) {
    el.innerHTML = `<span class="material-symbols-outlined">search_off</span>
      <h3>No jobs match your filters</h3>
      <p class="filter-breadcrumb">${labels.map(l => '<span class="filter-crumb">' + esc(l) + '</span>').join(' + ')}</p>
      <a data-action="clear-filters">Clear all filters</a>`;
  } else {
    el.innerHTML = `<span class="material-symbols-outlined">search_off</span>
      <h3>No jobs match your filters</h3>
      <p>Try adjusting your search criteria</p>
      <a data-action="clear-filters">Clear all filters</a>`;
  }
  el.style.display = 'block';
}

function render() {
  updateSalaryDetailVisibility();
  const filtered = getFiltered();
  if (currentView === 'kanban') renderKanban(filtered);
  else if (currentView === 'cards') renderJobCards(filtered);
  else renderJobs(filtered);
  renderStats();
  renderApplicationAnalytics();
  renderRuns();
  renderTrends();
  renderSkillGap();
  renderAutoApply();
  renderHeaderStats();
  updateFilterCounts();
  updateFilterCountBadge();
  persistFilterState();
}

function renderJobs(filtered) {
  const profileMinSalary = profile.minSalary || 0;
  const searchQuery = document.getElementById('searchInput').value.toLowerCase();
  const tbody = document.getElementById('jobsBody');
  const noResults = document.getElementById('noResults');

  if (filtered.length === 0) {
    tbody.innerHTML = '';
    showNoResults(noResults);
    return;
  }
  noResults.style.display = 'none';

  const paginated = filtered.slice(0, visibleCount);

  tbody.innerHTML = paginated.map(job => {
    const ms = job.matchScore || 0;
    const typeClass = `type-${esc(job.type)}`;
    const topSkills = (job.skills || []).slice(0, 3).map(s => skillName(s)).filter(Boolean);
    const salaryStr = formatSalaryDetail(job);
    const dateAge = getDateAge(job.postedDate);
    const dateClass = dateAge <= 1 ? 'date-fresh' : dateAge <= 5 ? 'date-recent' : 'date-old';
    const isBookmarked = bookmarks.has(job.id);
    const isExpired = job.status === 'expired';

    const comparableSalary = typeof getComparableSalary === 'function' ? getComparableSalary(job) : null;
    const belowFloor = profileMinSalary > 0 && comparableSalary?.max && comparableSalary.max < profileMinSalary;

    const genBadges = (job.generatedCV ? '<span class="gen-indicator" title="CV generated">CV</span>' : '') +
                      (job.coverLetter ? '<span class="gen-indicator" title="CL generated">CL</span>' : '');
    const applyStatus = typeof getAutoApplyStatus === 'function' ? getAutoApplyStatus(job.id) : null;
    const applyBadge = applyStatus
      ? (applyStatus.status === 'applied'
          ? `<span class="apply-badge apply-badge-applied" title="Auto-applied${applyStatus.at ? ' ' + new Date(applyStatus.at).toLocaleString() : ''}">\u2713 Applied</span>`
          : `<span class="apply-badge apply-badge-manual" title="${esc(applyStatus.reason || 'Needs manual apply')}${applyStatus.externalUrl ? ' — ' + esc(applyStatus.externalUrl) : ''}">\u26A0 Manual apply</span>`)
      : '';
    const safeGwUrl = safeHttpUrl(job.goworkUrl);

    return `<tr data-id="${job.id}" class="${isExpired ? 'row-expired' : ''}">
      <td class="col-score"><span class="score-pill" style="${scoreGradient(ms)}" title="${esc(scoreTooltip(job))}">${ms}%</span></td>
      <td class="col-title">
        <span class="job-title" data-action="open-modal" data-id="${esc(job.id)}">${highlight(job.title, searchQuery)}</span>${genBadges}${applyBadge}
        ${topSkills.length ? `<div class="inline-skills">${topSkills.map(s => `<span class="inline-skill">${esc(s)}</span>`).join('')}</div>` : ''}
      </td>
      <td class="col-company">${safeGwUrl ? `<a href="${esc(safeGwUrl)}" target="_blank" rel="noopener">${highlight(job.company, searchQuery)}</a>` : highlight(job.company, searchQuery)}${job.isOutsourcing ? `<span class="outsourcing-badge" title="Likely outsourcing/staffing firm (${esc(job.outsourcingConfidence)}: ${esc(job.outsourcingReason)})">OUT</span>` : ''}${job.goworkRating
        ? (safeGwUrl ? `<a class="rating-badge" style="${ratingGradient(job.goworkRating)}" href="${esc(safeGwUrl)}" target="_blank" rel="noopener" title="GoWork: ${job.goworkRating.toFixed(1)}/5 (${job.goworkReviewCount || 0} reviews)">${job.goworkRating.toFixed(1)}<span class="rating-count">(${job.goworkReviewCount || 0})</span></a>` : `<span class="rating-badge" style="${ratingGradient(job.goworkRating)}" title="GoWork: ${job.goworkRating.toFixed(1)}/5 (${job.goworkReviewCount || 0} reviews)">${job.goworkRating.toFixed(1)}<span class="rating-count">(${job.goworkReviewCount || 0})</span></span>`)
        : '<span class="rating-badge rating-niche" title="Not rated on GoWork — likely niche or international">Niche</span>'}</td>
      <td class="col-salary"><span class="salary">${salaryStr}</span>${belowFloor ? '<span class="salary-below" title="Below your minimum salary">&#9660;</span>' : ''} <span class="type-badge ${typeClass}">${esc(capitalize(job.type))}</span></td>
      <td class="col-posted"><span class="${dateClass}">${formatDate(job.postedDate)}</span>${renderExpiryBar(job)}</td>
      <td class="col-status">
        <select class="status-select status-${job.status}" data-action="set-status" data-id="${esc(job.id)}">
          ${['new','interested','applied','interview','rejected','hidden','expired'].map(s =>
            `<option value="${s}" ${job.status === s ? 'selected' : ''}>${capitalize(s)}</option>`
          ).join('')}
        </select>
      </td>
      <td class="col-actions">
        <div class="actions">
          <button class="btn-action ${isBookmarked ? 'bookmarked' : ''}" data-action="toggle-bookmark" data-id="${esc(job.id)}" title="Bookmark">&#9733;</button>
          <button class="btn-action" data-action="open-modal" data-id="${esc(job.id)}" title="Details">View</button>
          <button class="btn-action btn-ai ${job.generatedCV ? 'has-generated' : ''}" data-action="open-ai-cv" data-id="${esc(job.id)}" title="${job.generatedCV ? 'View generated CV' : 'Generate AI CV'}">CV</button>
          <button class="btn-action btn-ai ${job.coverLetter ? 'has-generated' : ''}" data-action="open-ai-cl" data-id="${esc(job.id)}" title="${job.coverLetter ? 'View generated CL' : 'Generate AI Cover Letter'}">CL</button>
          <button class="btn-action btn-ai" id="send-cv-btn-${job.id}" data-action="send-cv" data-id="${esc(job.id)}" title="Generate tailored CV + CL and apply">Send</button>
        </div>
      </td>
    </tr>`;
  }).join('');

  const showMoreRow = document.getElementById('showMoreRow');
  if (showMoreRow) showMoreRow.remove();
  if (filtered.length > visibleCount) {
    const tr = document.createElement('tr');
    tr.id = 'showMoreRow';
    tr.innerHTML = `<td colspan="7" style="text-align:center;padding:12px">
      <button class="show-more-btn" data-action="show-more">Show more (${filtered.length - visibleCount} remaining)</button>
    </td>`;
    tbody.appendChild(tr);
  }
}

function showMoreJobs() {
  visibleCount += 50;
  render();
}

function renderJobCards(filtered) {
  const searchQuery = document.getElementById('searchInput').value.toLowerCase();
  const container = document.getElementById('jobCards');
  const noResults = document.getElementById('noResults');

  if (filtered.length === 0) {
    container.innerHTML = '';
    showNoResults(noResults);
    return;
  }
  noResults.style.display = 'none';

  const paginated = filtered.slice(0, visibleCount);

  container.innerHTML = paginated.map(job => {
    const ms = job.matchScore || 0;
    const topSkills = (job.skills || []).slice(0, 5).map(s => skillName(s)).filter(Boolean);
    const salaryStr = formatSalaryDetail(job, { includePln: true });

    return `<div class="job-card" data-action="open-modal" data-id="${esc(job.id)}">
      <div class="card-header">
        <div class="card-company-info">
          <span class="card-company">${highlight(job.company, searchQuery)}</span>
          ${job.goworkRating
            ? `<span class="rating-badge rating-sm" style="${ratingGradient(job.goworkRating)}">${job.goworkRating.toFixed(1)}</span>`
            : '<span class="rating-badge rating-niche rating-sm">Niche</span>'}
        </div>
        <span class="score-pill" style="${scoreGradient(ms)}" title="${esc(scoreTooltip(job))}">${ms}%</span>
      </div>
      <h3 class="card-title">${highlight(job.title, searchQuery)}</h3>
      <div class="card-meta">
        <span class="type-badge type-${esc(job.type)}">${esc(capitalize(job.type))}</span>
        <span class="level-badge">${esc(capitalize(job.experience))}</span>
        <span class="card-salary">${salaryStr}</span>
        <span class="card-date">${formatDate(job.postedDate)}</span>
      </div>
      ${topSkills.length ? `<div class="card-skills">${topSkills.map(s => `<span class="inline-skill">${esc(s)}</span>`).join('')}</div>` : ''}
    </div>`;
  }).join('');

  if (filtered.length > visibleCount) {
    container.innerHTML += `<div style="width:100%;padding:12px 0">
      <button class="show-more-btn" data-action="show-more">Show more (${filtered.length - visibleCount} remaining)</button>
    </div>`;
  }
}

function setView(view) {
  currentView = view;
  document.querySelectorAll('.view-btn').forEach(b => b.classList.toggle('active', b.dataset.view === view));
  document.getElementById('jobsTable').style.display = view === 'table' ? '' : 'none';
  document.getElementById('jobCards').style.display = view === 'cards' ? 'grid' : 'none';
  document.getElementById('jobKanban').style.display = view === 'kanban' ? 'flex' : 'none';
  const filtered = getFiltered();
  if (view === 'kanban') renderKanban(filtered);
  else if (view === 'cards') renderJobCards(filtered);
  else renderJobs(filtered);
}

function renderKanban(filtered) {
  const container = document.getElementById('jobKanban');
  if (!container) return;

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
    const colJobs = grouped[col.status] || [];
    return `<div class="kanban-column" data-status="${col.status}"
      data-drop-target="kanban">
      <div class="kanban-header" style="border-color:${col.color}">
        <span>${col.title}</span>
        <span class="kanban-count">${colJobs.length}</span>
      </div>
      <div class="kanban-cards">${colJobs.length === 0 ? '<div class="kanban-empty">No jobs</div>' : colJobs.map(job => {
          const ms = job.matchScore || 0;
          const salary = formatSalaryDetail(job, { compact: true });
          const kApplyStatus = typeof getAutoApplyStatus === 'function' ? getAutoApplyStatus(job.id) : null;
          const kApplyBadge = kApplyStatus
            ? (kApplyStatus.status === 'applied'
                ? `<span class="apply-badge apply-badge-applied" title="Auto-applied">\u2713 Applied</span>`
                : `<span class="apply-badge apply-badge-manual" title="${esc(kApplyStatus.reason || 'Needs manual apply')}">\u26A0 Manual</span>`)
            : '';
          return `<div class="kanban-card" draggable="true"
            data-action="open-modal" data-id="${esc(job.id)}" data-drag-id="${esc(job.id)}">
            <div class="kanban-card-top">
              <span class="score-pill" style="${scoreGradient(ms)}" title="${esc(scoreTooltip(job))}">${ms}%</span>
              <span class="kanban-salary">${salary}</span>
              ${kApplyBadge}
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
