// ── Job detail modal ──────────────────────────────────────────

async function openModal(id) {
  const job = jobs.find(j => j.id === id);
  if (!job) return;
  const SALARY_FLOOR = 500;
  let salaryStr;
  if (job.salaryMin && job.salaryMax && job.salaryMin >= SALARY_FLOOR && job.salaryMax >= SALARY_FLOOR) {
    salaryStr = `${job.salaryMin.toLocaleString()}–${job.salaryMax.toLocaleString()} PLN/mo`;
  } else if (job.salaryEstMin && job.salaryEstMax && job.salaryEstMin >= SALARY_FLOOR) {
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
  const safeGwUrl = safeHttpUrl(job.goworkUrl);

  document.getElementById('modalBody').innerHTML = `
    <div class="modal-header">
      <h2>${esc(job.title)}</h2>
      <div class="company-name">${safeGwUrl ? `<a href="${esc(safeGwUrl)}" target="_blank" rel="noopener">${esc(job.company)}</a>` : esc(job.company)} &middot; ${esc(job.location)}${job.isOutsourcing ? ` <span class="outsourcing-badge-modal" title="${esc(job.outsourcingConfidence)} confidence: ${esc(job.outsourcingReason)}">Outsourcing / Staffing</span>` : ''}</div>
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
      ${job.appliedVia ? `<div class="tracking-row"><span>Via:</span> <span>${esc(job.appliedVia)}</span></div>` : `<div class="tracking-row"><span>Via:</span> <select data-action="set-applied-via" data-id="${esc(job.id)}"><option value="">Select...</option><option value="LinkedIn" ${job.appliedVia === 'LinkedIn' ? 'selected' : ''}>LinkedIn</option><option value="Company site" ${job.appliedVia === 'Company site' ? 'selected' : ''}>Company site</option><option value="Email" ${job.appliedVia === 'Email' ? 'selected' : ''}>Email</option><option value="Recruiter" ${job.appliedVia === 'Recruiter' ? 'selected' : ''}>Recruiter</option></select></div>`}
      <div class="tracking-row"><span>Follow up:</span> <input type="date" value="${job.followUpDate || ''}" data-action="set-follow-up" data-id="${esc(job.id)}"></div>
      ${job.interviewAt ? `<div class="tracking-row"><span>Interview:</span> <span>${formatDate(job.interviewAt)}</span></div>` : ''}
      ${job.rejectedAt ? `<div class="tracking-row"><span>Rejected:</span> <span>${formatDate(job.rejectedAt)}</span></div>` : ''}
      ${!job.rejectedAt && job.appliedAt && daysSince(job.appliedAt) > 14 ? '<div class="tracking-stale">No response for ' + daysSince(job.appliedAt) + ' days — consider following up</div>' : ''}
    </div>` : ''}

    <div class="modal-notes">
      <label>Personal Notes</label>
      <textarea id="jobNotes" placeholder="Add your notes about this job..."
        data-action="update-notes" data-id="${esc(job.id)}">${esc(job.notes || '')}</textarea>
    </div>

    ${job.coverLetter ? `<div class="modal-cl-section">
      <div class="modal-cl-header">
        <span>Auto-generated Cover Letter</span>
        <button class="btn-sm" data-action="copy-cl-inline">Copy</button>
      </div>
      <div class="modal-cl-text">${esc(job.coverLetter)}</div>
    </div>` : ''}

    ${job.status === 'interview' ? `<div class="modal-prep-section">
      <div class="modal-prep-header">
        <span>Interview Prep</span>
        ${!job.interviewPrep ? `<button class="btn-secondary" data-action="gen-interview-prep" data-id="${esc(job.id)}">Generate Prep Sheet</button>` : ''}
      </div>
      <div id="modalPrepContent">${job.interviewPrep ? `<div class="prep-content">${esc(job.interviewPrep).replace(/\n/g, '<br>')}</div>` : ''}</div>
    </div>` : ''}

    <div class="modal-send-section">
      <button class="btn-primary" id="send-cv-btn-${job.id}" data-action="send-cv" data-id="${esc(job.id)}">Send CV + Cover Letter</button>
      <span class="send-cv-note">Generates a tailored CV and cover letter, then submits automatically.</span>
    </div>

    <div class="modal-company-actions">
      <button class="btn-secondary" data-action="boost-company" data-company="${esc(job.company)}" title="Boost all jobs from this company">${isCompanyBoosted(job.company) ? 'Boosted &#9733;' : 'Boost company'}</button>
      <button class="btn-secondary btn-danger" data-action="block-company" data-company="${esc(job.company)}" title="Hide all jobs from this company">Block company</button>
    </div>

    <a class="modal-link" href="${esc(job.url || '')}" target="_blank" rel="noopener">Open on ${esc(job.source || '')} &rarr;</a>
  `;

  const modal = document.getElementById('jobModal');
  modal.style.display = 'flex';
  trapFocus(modal);

  if (needsFetch) {
    try {
      const res = await fetch(`/api/job-description?url=${encodeURIComponent(job.url)}`);
      const data = await res.json();
      const descEl = document.getElementById('modalDesc');
      if (!descEl) return;
      if (data.description) {
        job.description = data.description;
        descEl.innerHTML = renderDescription(data.description);
      } else if (job.description) {
        descEl.innerHTML = renderDescription(job.description);
      } else {
        descEl.innerHTML = '<em class="desc-empty">No description available</em>';
      }
      if (data.salary && job.salaryMin === null) {
        job.salaryMin = data.salary.min;
        job.salaryMax = data.salary.max;
        const salaryEl = document.getElementById('modalSalary');
        if (salaryEl) {
          let updatedSalaryStr;
          if (job.salaryMin && job.salaryMax && job.salaryMin >= 500 && job.salaryMax >= 500) {
            updatedSalaryStr = `${job.salaryMin.toLocaleString()}–${job.salaryMax.toLocaleString()} PLN/mo`;
          } else if (job.salaryMin && job.salaryMin >= 500) {
            updatedSalaryStr = `${job.salaryMin.toLocaleString()}+ PLN/mo`;
          } else if (job.salaryMax && job.salaryMax >= 500) {
            updatedSalaryStr = `up to ${job.salaryMax.toLocaleString()} PLN/mo`;
          }
          if (updatedSalaryStr) salaryEl.textContent = updatedSalaryStr;
        }
      }
    } catch {
      const descEl = document.getElementById('modalDesc');
      if (descEl && !job.description) descEl.innerHTML = '<em class="desc-empty">Could not load description</em>';
    }
  }
}

function closeModal() {
  document.getElementById('jobModal').style.display = 'none';
  releaseFocus();
}

// ── Cover Letter modal ─────────────────────────────────────────

let currentCLJobId = null;

function langToggleHTML() {
  return `<div class="lang-toggle">
    <button class="lang-btn ${genLanguage === 'en' ? 'active' : ''}" data-lang="en" data-action="set-gen-lang">EN</button>
    <button class="lang-btn ${genLanguage === 'pl' ? 'active' : ''}" data-lang="pl" data-action="set-gen-lang">PL</button>
  </div>`;
}

function setGenLanguage(lang) {
  genLanguage = lang;
  document.querySelectorAll('.lang-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.lang === lang);
  });
}

function openAICoverLetter(id) {
  const job = jobs.find(j => j.id === id);
  if (!job) return;
  currentCLJobId = id;

  const modal = document.getElementById('coverLetterModal');
  const body = document.getElementById('coverLetterBody');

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
        <button class="btn-primary" data-action="gen-cover-letter" data-id="${esc(job.id)}">Generate Cover Letter</button>
      </div>
      ${getReusableCLs(job.id).length ? `
      <div class="cv-reuse-section" style="margin-top:12px">
        <h3 class="cv-option-title">Or reuse an existing cover letter</h3>
        <p class="cv-option-desc">Adapt a previously generated CL — free, no API call.</p>
        <div class="cv-reuse-list">
          ${getReusableCLs(job.id).map(j => `
            <div class="cv-reuse-item" data-action="reuse-cl" data-source-id="${esc(j.id)}" data-target-id="${esc(job.id)}">
              <div class="cv-reuse-title">${esc(j.title)} at ${esc(j.company)}</div>
              <div class="cv-reuse-meta">${(j.coverLetterLang || '?').toUpperCase()}</div>
            </div>
          `).join('')}
        </div>
      </div>` : ''}
    `;
  }
  modal.style.display = 'flex';
  trapFocus(modal);
}

function renderCLOutput(job) {
  const body = document.getElementById('coverLetterBody');
  const lang = job.coverLetterLang || '?';
  const filename = job.clFilenameSuggestion || `CoverLetter-${(job.company || 'job').replace(/[^a-zA-Z0-9]/g, '-')}-${new Date().toISOString().slice(0,10)}.txt`;
  body.innerHTML = `
    <h2>AI Cover Letter ${langToggleHTML()}</h2>
    <div class="cover-letter-meta">
      <strong>${esc(job.title)}</strong> at ${esc(job.company)}
      <span class="gen-lang-indicator">Generated in ${lang.toUpperCase()}</span>
    </div>
    <div class="cover-letter-output">
      <pre id="coverLetterText">${esc(job.coverLetter)}</pre>
    </div>
    ${job.clTailoringNotes ? `
    <details class="tailoring-notes">
      <summary>Tailoring Notes</summary>
      <pre>${esc(job.clTailoringNotes)}</pre>
    </details>` : ''}
    <div class="cover-letter-actions">
      <button class="btn-primary" data-action="copy-cover-letter">Copy to Clipboard</button>
      <button class="btn-secondary" data-action="download-cover-letter" data-filename="${esc(filename)}">Download .txt</button>
      <button class="btn-secondary" data-action="gen-cover-letter" data-id="${esc(job.id)}">Regenerate (${genLanguage.toUpperCase()})</button>
    </div>
  `;
}

function closeCoverLetterModal() {
  document.getElementById('coverLetterModal').style.display = 'none';
  releaseFocus();
}

// ── AI CV modal ────────────────────────────────────────────────

function renderStructuredImprovements(rating) {
  if (!rating) return '';

  // Legacy: plain string improvements
  if (typeof rating.improvements === 'string' && rating.improvements) {
    return `
    <details class="rating-details">
      <summary>Improvements</summary>
      <p class="rating-verdict">${esc(rating.improvements)}</p>
    </details>`;
  }

  const parts = [];

  if (Array.isArray(rating.rule_violations) && rating.rule_violations.length) {
    const items = rating.rule_violations.map(v =>
      `<li><strong>${esc(v.location || '')}</strong> — ${esc(v.fix || '')}</li>`
    ).join('');
    parts.push(`
    <details class="rating-details">
      <summary>Rule Violations (${rating.rule_violations.length})</summary>
      <ul class="rating-fix-list">${items}</ul>
    </details>`);
  }

  if (Array.isArray(rating.inflation_flags) && rating.inflation_flags.length) {
    const items = rating.inflation_flags.map(f =>
      `<li><em>${esc(f.claim || '')}</em> &rarr; ${esc(f.rewrite || '')}</li>`
    ).join('');
    parts.push(`
    <details class="rating-details">
      <summary>Inflation Flags (${rating.inflation_flags.length})</summary>
      <ul class="rating-fix-list">${items}</ul>
    </details>`);
  }

  if (Array.isArray(rating.missed_keywords) && rating.missed_keywords.length) {
    const items = rating.missed_keywords.map(k =>
      `<li>${esc(typeof k === 'string' ? k : k.suggestion || '')}</li>`
    ).join('');
    parts.push(`
    <details class="rating-details">
      <summary>Missed Keywords (${rating.missed_keywords.length})</summary>
      <ul class="rating-fix-list">${items}</ul>
    </details>`);
  }

  return parts.join('');
}

function openAICV(id) {
  const job = jobs.find(j => j.id === id);
  if (!job) return;

  const modal = document.getElementById('cvModal');
  const body = document.getElementById('cvModalBody');

  if (job.generatedCV) {
    const lastRating = job.cvRatings?.[job.cvRatings.length - 1];
    const ratingHTML = lastRating ? `
      <div class="cv-rating-summary">
        <div class="rating-header">
          <span class="rating-score">${job.cvFinalScore}/10</span>
          ${job.cvRatings.length > 1 ? `<span class="rating-delta">+${(job.cvFinalScore - job.cvRatings[0].overall).toFixed(1)} from draft</span>` : ''}
          <span class="rating-rounds">${job.cvIterations || 1} round${(job.cvIterations || 1) > 1 ? 's' : ''}</span>
        </div>
        <details class="rating-details">
          <summary>Score Breakdown</summary>
          <div class="rating-grid">
            ${Object.entries(lastRating.scores).map(([k, v]) => {
              const labels = {
                relevanceOptimization: 'Relevance Optimization',
                contentQuality: 'Content Quality',
                calibration: 'Calibration',
                atsCoverage: 'ATS Coverage',
                ruleCompliance: 'Rule Compliance'
              };
              const label = labels[k] || k.replace(/([A-Z])/g, ' $1').replace(/^./, c => c.toUpperCase()).trim();
              return `<div class="rating-item"><span class="rating-label">${label}</span><span>${v}/10</span></div>`;
            }).join('')}
          </div>
        </details>
        ${lastRating.verdict ? `
        <details class="rating-details">
          <summary>Recruiter Verdict</summary>
          <p class="rating-verdict">${esc(lastRating.verdict)}</p>
        </details>` : ''}
        ${renderStructuredImprovements(lastRating)}
      </div>` : '';

    body.innerHTML = `
      <h2>Generated CV ${langToggleHTML()}</h2>
      <div class="cover-letter-meta">
        <strong>${esc(job.title)}</strong> at ${esc(job.company)}
        <span class="gen-lang-indicator">Generated in ${(job.generatedCVLang || '?').toUpperCase()}</span>
      </div>
      <div class="cover-letter-output">
        <pre id="cvText">${esc(job.generatedCV)}</pre>
      </div>
      ${ratingHTML}
      <div class="cover-letter-actions">
        <button class="btn-primary" data-action="copy-cv">Copy to Clipboard</button>
        <button class="btn-secondary" data-action="download-cv" data-company="${esc(job.company)}">Download .txt</button>
        ${job.generatedCVPdf ? `<button class="btn-secondary" data-action="download-cv-pdf" data-id="${esc(job.id)}">Download PDF</button>` : ''}
        <button class="btn-secondary" data-action="show-cv-generator" data-id="${esc(job.id)}">Regenerate</button>
      </div>
    `;
  } else {
    showCVGenerator(id);
    return;
  }
  modal.style.display = 'flex';
  trapFocus(modal);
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
          <div class="cv-option-card selected" data-value="chronological" data-action="select-cv-option" data-group="format">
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
          <div class="cv-option-card" data-value="functional" data-action="select-cv-option" data-group="format">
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
          <div class="cv-option-card" data-value="hybrid" data-action="select-cv-option" data-group="format">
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
          <div class="cv-option-card selected" data-value="classic" data-action="select-cv-option" data-group="template">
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
          <div class="cv-option-card" data-value="modern" data-action="select-cv-option" data-group="template">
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
          <div class="cv-option-card" data-value="minimal" data-action="select-cv-option" data-group="template">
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

      <div class="cv-option-group">
        <h3 class="cv-option-title">Refinement Rounds</h3>
        <p class="cv-option-desc">Each round generates, rates, and improves the CV. More rounds = better quality, higher cost.</p>
        <div id="iterCards" class="cv-option-cards">
          <div class="cv-option-card" data-iter="1" data-action="select-cv-option" data-group="iterCards">
            <strong>1 round</strong><br><small>Fast &middot; ~$0.04</small>
          </div>
          <div class="cv-option-card selected" data-iter="2" data-action="select-cv-option" data-group="iterCards">
            <strong>2 rounds</strong><br><small>Recommended &middot; ~$0.07</small>
          </div>
          <div class="cv-option-card" data-iter="3" data-action="select-cv-option" data-group="iterCards">
            <strong>3 rounds</strong><br><small>Thorough &middot; ~$0.10</small>
          </div>
        </div>
      </div>

    <div class="cv-generate-bar">
      <button class="btn-primary" id="generateCVBtn" data-action="generate-cv" data-id="${esc(job.id)}">Generate CV</button>
      <span class="section-desc">Uses Claude Sonnet + Haiku. Generates text + PDF.</span>
    </div>

    ${getReusableCVs(job.id).length ? `
    <div class="cv-reuse-section">
      <h3 class="cv-option-title">Or reuse an existing CV</h3>
      <p class="cv-option-desc">These CVs were generated for other jobs and may fit this one too — free, no API call.</p>
      <div class="cv-reuse-list">
        ${getReusableCVs(job.id).map(j => `
          <div class="cv-reuse-item" data-action="reuse-cv" data-source-id="${esc(j.id)}" data-target-id="${esc(job.id)}">
            <div class="cv-reuse-title">${esc(j.title)} at ${esc(j.company)}</div>
            <div class="cv-reuse-meta">${(j.generatedCVLang || '?').toUpperCase()} &middot; ${j.generatedCV.length} chars</div>
          </div>
        `).join('')}
      </div>
    </div>` : ''}

    <div id="cvOutput"></div>
  `;
  modal.style.display = 'flex';
  trapFocus(modal);
}

function closeCVModal() {
  document.getElementById('cvModal').style.display = 'none';
  releaseFocus();
}
