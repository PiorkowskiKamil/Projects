// ── All view rendering ─────────────────────────────────────────

const _decodeEl = typeof document !== 'undefined' ? document.createElement('textarea') : null;
function decodeHTMLEntities(str) {
  if (!_decodeEl || !str) return str || '';
  _decodeEl.innerHTML = str;
  return _decodeEl.value;
}

function renderDescription(html) {
  if (!html) return '<em class="desc-empty">No description available</em>';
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
      <a onclick="clearAllFilters()">Clear all filters</a>`;
  } else {
    el.innerHTML = `<span class="material-symbols-outlined">search_off</span>
      <h3>No jobs match your filters</h3>
      <p>Try adjusting your search criteria</p>
      <a onclick="clearAllFilters()">Clear all filters</a>`;
  }
  el.style.display = 'block';
}

function render() {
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
        <span class="job-title" onclick="openModal('${job.id}')">${highlight(job.title, searchQuery)}</span>${genBadges}
        ${topSkills.length ? `<div class="inline-skills">${topSkills.map(s => `<span class="inline-skill">${esc(s)}</span>`).join('')}</div>` : ''}
      </td>
      <td class="col-company">${highlight(job.company, searchQuery)}${boosted ? '<span class="boost-badge" title="Boosted company">&#9733;</span>' : ''}${job.isOutsourcing ? `<span class="outsourcing-badge" title="Likely outsourcing/staffing firm (${esc(job.outsourcingConfidence)}: ${esc(job.outsourcingReason)})">OUT</span>` : ''}${job.goworkRating
        ? `<a class="rating-badge" style="${ratingGradient(job.goworkRating)}" href="${esc(job.goworkUrl || '#')}" target="_blank" title="GoWork: ${job.goworkRating.toFixed(1)}/5 (${job.goworkReviewCount || 0} reviews)">${job.goworkRating.toFixed(1)}<span class="rating-count">(${job.goworkReviewCount || 0})</span></a>`
        : '<span class="rating-badge rating-niche" title="Not rated on GoWork — likely niche or international">Niche</span>'}</td>
      <td class="col-salary"><span class="salary">${salaryStr}</span>${belowFloor ? '<span class="salary-below" title="Below your minimum salary">&#9660;</span>' : ''} <span class="type-badge ${typeClass}">${capitalize(job.type)}</span></td>
      <td class="col-posted"><span class="${dateClass}">${formatDate(job.postedDate)}</span>${renderExpiryBar(job)}</td>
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
    let salaryStr;
    if (job.salaryMin && job.salaryMax) {
      salaryStr = `${(job.salaryMin/1000).toFixed(0)}k–${(job.salaryMax/1000).toFixed(0)}k PLN`;
    } else {
      salaryStr = '';
    }

    return `<div class="job-card" onclick="openModal('${job.id}')">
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
        <span class="type-badge type-${esc(job.type)}">${capitalize(job.type)}</span>
        <span class="level-badge">${capitalize(job.experience)}</span>
        ${salaryStr ? `<span class="card-salary">${salaryStr}</span>` : ''}
        <span class="card-date">${formatDate(job.postedDate)}</span>
      </div>
      ${topSkills.length ? `<div class="card-skills">${topSkills.map(s => `<span class="inline-skill">${esc(s)}</span>`).join('')}</div>` : ''}
    </div>`;
  }).join('');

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
      ondragover="event.preventDefault(); this.classList.add('drag-over')"
      ondragleave="this.classList.remove('drag-over')"
      ondrop="kanbanDrop(event, '${col.status}'); this.classList.remove('drag-over')">
      <div class="kanban-header" style="border-color:${col.color}">
        <span>${col.title}</span>
        <span class="kanban-count">${colJobs.length}</span>
      </div>
      <div class="kanban-cards">${colJobs.length === 0 ? '' : colJobs.map(job => {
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

