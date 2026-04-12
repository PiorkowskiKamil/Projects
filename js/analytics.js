// ── Analytics & stats rendering ─────────────────────────────────

function renderHeaderStats() {
  const total = jobs.filter(j => !j.isDuplicate).length;
  const applied = jobs.filter(j => j.status === 'applied').length;
  const interested = jobs.filter(j => j.status === 'interested').length;

  const freshness = getDataFreshness();

  document.getElementById('headerStats').innerHTML = `
    <div class="sidebar-stat">${total} jobs</div>
    <div class="sidebar-stat">${applied} applied</div>
    <div class="sidebar-stat">${interested} interested</div>
    ${freshness.html}
  `;
}

function getDataFreshness() {
  if (!runs || runs.length === 0) {
    return { html: '<div class="sidebar-stat freshness-indicator freshness-red">No scrape data</div>' };
  }

  const latestBySource = {};
  for (const run of runs) {
    if (run.status !== 'completed') continue;
    const src = run.source;
    if (!latestBySource[src] || new Date(run.timestamp) > new Date(latestBySource[src].timestamp)) {
      latestBySource[src] = run;
    }
  }

  const timestamps = Object.values(latestBySource).map(r => new Date(r.timestamp).getTime());
  if (timestamps.length === 0) {
    return { html: '<div class="sidebar-stat freshness-indicator freshness-red">No successful scrapes</div>' };
  }

  const mostRecent = Math.max(...timestamps);
  const ageMs = Date.now() - mostRecent;
  const ageLabel = formatAge(ageMs);

  const ageHours = ageMs / (1000 * 60 * 60);
  let colorClass;
  if (ageHours < 24) colorClass = 'freshness-green';
  else if (ageHours < 72) colorClass = 'freshness-yellow';
  else colorClass = 'freshness-red';

  const tooltipLines = Object.entries(latestBySource)
    .sort((a, b) => new Date(b[1].timestamp) - new Date(a[1].timestamp))
    .map(([src, run]) => `${src}: ${formatAge(Date.now() - new Date(run.timestamp).getTime())} ago`)
    .join('&#10;');

  return {
    html: `<div class="sidebar-stat freshness-indicator ${colorClass}" title="${tooltipLines}">Data: ${ageLabel} ago</div>`
  };
}

function formatAge(ms) {
  const minutes = Math.floor(ms / 60000);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  return `${days}d`;
}

function renderStats() {
  renderScraperHealth();
  const nonDup = jobs.filter(j => !j.isDuplicate);

  const scoreGroups = { 'Strong (70%+)': 0, 'Moderate (40-69%)': 0, 'Low (<40%)': 0, 'Unscored': 0 };
  nonDup.forEach(j => {
    const ms = j.matchScore;
    if (ms == null) scoreGroups['Unscored']++;
    else if (ms >= 70) scoreGroups['Strong (70%+)']++;
    else if (ms >= 40) scoreGroups['Moderate (40-69%)']++;
    else scoreGroups['Low (<40%)']++;
  });

  const types = {};
  nonDup.forEach(j => { types[j.type] = (types[j.type] || 0) + 1; });

  const levels = {};
  nonDup.forEach(j => { levels[j.experience] = (levels[j.experience] || 0) + 1; });

  const skillCount = {};
  nonDup.forEach(j => (j.skills || []).forEach(s => { const n = skillName(s); if (n) skillCount[n] = (skillCount[n] || 0) + 1; }));
  const topSkills = Object.entries(skillCount).sort((a, b) => b[1] - a[1]).slice(0, 10);
  const maxSkillCount = topSkills[0]?.[1] || 1;

  const withSalary = nonDup.filter(j => j.salaryMax);
  const avgMin = withSalary.length ? Math.round(withSalary.reduce((s, j) => s + j.salaryMin, 0) / withSalary.length) : 0;
  const avgMax = withSalary.length ? Math.round(withSalary.reduce((s, j) => s + j.salaryMax, 0) / withSalary.length) : 0;
  const highest = withSalary.length ? Math.max(...withSalary.map(j => j.salaryMax)) : 0;

  const companies = {};
  nonDup.forEach(j => { companies[j.company] = (companies[j.company] || 0) + 1; });
  const topCompanies = Object.entries(companies).sort((a, b) => b[1] - a[1]).slice(0, 8);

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

  const responseTimes = [...interviewed, ...rejected]
    .filter(j => j.appliedAt)
    .map(j => daysSince(j.appliedAt) - daysSince(j.interviewAt || j.rejectedAt));
  const avgResponse = responseTimes.length
    ? Math.round(responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length)
    : null;

  const sourceStats = {};
  for (const job of applied) {
    const src = job.source;
    if (!sourceStats[src]) sourceStats[src] = { applied: 0, interviews: 0 };
    sourceStats[src].applied++;
    if (job.interviewAt) sourceStats[src].interviews++;
  }

  const maxApplied = Math.max(...Object.values(sourceStats).map(s => s.applied), 1);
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

function renderTrends() {
  const nonDup = jobs.filter(j => !j.isDuplicate);
  const profileSkillsLower = (profile.skills || []).map(s => skillName(s).toLowerCase());

  const salaryByLevel = {};
  for (const j of nonDup) {
    if (!j.salaryMin || !j.salaryMax) continue;
    const lvl = j.experience || 'mid';
    if (!salaryByLevel[lvl]) salaryByLevel[lvl] = [];
    salaryByLevel[lvl].push((j.salaryMin + j.salaryMax) / 2);
  }
  const salaryMaxAvg = Math.max(...Object.values(salaryByLevel).map(arr => arr.reduce((a, b) => a + b, 0) / arr.length), 1);

  const companyCount = {};
  nonDup.forEach(j => { if (j.company) companyCount[j.company] = (companyCount[j.company] || 0) + 1; });
  const topCompanies = Object.entries(companyCount).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const maxCompany = topCompanies[0]?.[1] || 1;

  const typeCount = { remote: 0, hybrid: 0, onsite: 0 };
  nonDup.forEach(j => { if (typeCount[j.type] !== undefined) typeCount[j.type]++; });
  const typeTotal = Math.max(Object.values(typeCount).reduce((a, b) => a + b, 0), 1);

  const sourceCount = {};
  nonDup.forEach(j => { sourceCount[j.source] = (sourceCount[j.source] || 0) + 1; });
  const topSources = Object.entries(sourceCount).sort((a, b) => b[1] - a[1]);
  const maxSource = topSources[0]?.[1] || 1;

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
          const skillCanonical = getCanonical(skill.toLowerCase());
          const isMatch = profileSkillsLower.some(ps =>
            skillCanonical === getCanonical(ps) || skill.toLowerCase().includes(ps) || ps.includes(skill.toLowerCase())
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

function renderSkillGap() {
  const container = document.getElementById('skillGapContent');
  if (!container) return;

  const nonDup = jobs.filter(j => !j.isDuplicate && j.status !== 'expired');
  const profileSkillsLower = (profile.skills || []).map(s => skillName(s).toLowerCase());

  const languageNames = new Set([
    'english', 'polish', 'german', 'french', 'spanish', 'italian', 'dutch',
    'russian', 'ukrainian', 'czech', 'swedish', 'norwegian', 'danish',
    'finnish', 'portuguese', 'japanese', 'chinese', 'korean', 'hindi',
    'arabic', 'turkish', 'hungarian', 'romanian', 'bulgarian', 'croatian',
    'angielski', 'polski', 'niemiecki', 'francuski', 'hiszpanski'
  ]);
  const excludePatterns = /^[abc][12]$|^native$|^fluent$|^intermediate$|^basic$|^(any|other|none|see|description|required|preferred|nice to have)$/i;

  function normalizeSkill(s) {
    return s.toLowerCase().replace(/[-_]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  const clusterMap = {};
  if (aiSkillClusters && Object.keys(aiSkillClusters).length > 0) {
    for (const [canonical, variants] of Object.entries(aiSkillClusters)) {
      for (const variant of variants) {
        clusterMap[variant] = canonical;
      }
    }
  } else {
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
    const n = normalizeSkill(skill);
    return clusterMap[n] || n;
  }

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

  // Known acronyms that should stay uppercase instead of title-cased
  const acronyms = new Set(['ai', 'ml', 'nlp', 'sql', 'aws', 'gcp', 'api', 'ci', 'cd', 'etl', 'llm', 'rag',
    'css', 'html', 'gpu', 'cpu', 'ui', 'ux', 'qa', 'devops', 'mlops', 'git', 'iot', 'saas', 'rpa']);

  for (const [canonical, variants] of Object.entries(skillDisplayCount)) {
    const best = Object.entries(variants).sort((a, b) => b[1] - a[1])[0][0];
    skillDisplayName[canonical] = best.split(' ').map(w =>
      acronyms.has(w.toLowerCase()) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)
    ).join(' ');
  }

  const sortedSkills = Object.entries(skillCount).sort((a, b) => b[1] - a[1]);
  const maxCount = sortedSkills[0]?.[1] || 1;

  const profileCanonicalized = (profile.skills || []).map(s => getCanonical(skillName(s)));

  const strengths = [];
  const gaps = [];
  const rare = [];

  for (const [canonical, count] of sortedSkills) {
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
