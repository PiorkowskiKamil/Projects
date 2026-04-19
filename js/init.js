// ── Bootstrap: wire up all event listeners ────────────────────

async function initApiKeyBanner() {
  const banner = document.getElementById('apiKeyBanner');
  const form = document.getElementById('apiKeyForm');
  const input = document.getElementById('apiKeyInput');
  const status = document.getElementById('apiKeyBannerStatus');
  if (!banner || !form) return;

  try {
    const r = await fetch('/api/health');
    if (r.ok) {
      const s = await r.json();
      if (!s.apiKeyConfigured) banner.style.display = 'flex';
    }
  } catch { /* server offline — leave banner hidden */ }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const apiKey = input.value.trim();
    if (apiKey.length < 10) {
      status.textContent = 'Too short';
      return;
    }
    status.textContent = 'Saving…';
    try {
      const r = await fetch('/api/anthropic-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey })
      });
      if (r.ok) {
        banner.style.display = 'none';
        input.value = '';
      } else {
        const err = await r.json().catch(() => ({}));
        status.textContent = err.error || `HTTP ${r.status}`;
      }
    } catch (err) {
      status.textContent = err.message || 'Network error';
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  loadData();
  initApiKeyBanner();

  // Search (debounced — resets pagination)
  const debouncedSearchRender = debounce(() => { visibleCount = 50; render(); }, 300);
  document.getElementById('searchInput').addEventListener('input', debouncedSearchRender);

  // View toggle (table/cards/kanban)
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

  // Salary range inputs (debounced)
  const debouncedSalaryRender = debounce(() => { visibleCount = 50; updateFilterCountBadge(); render(); }, 300);
  document.getElementById('filterSalaryMin')?.addEventListener('input', debouncedSalaryRender);
  document.getElementById('filterSalaryMax')?.addEventListener('input', debouncedSalaryRender);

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

  // Sidebar navigation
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

  // Profile export/import
  document.getElementById('exportProfile')?.addEventListener('click', exportProfile);
  document.getElementById('importProfileFile')?.addEventListener('change', (e) => {
    importProfile(e.target.files[0]);
    e.target.value = '';
  });

  // Profile photo upload
  document.getElementById('profilePhotoUpload')?.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 500000) { showToast('Photo too large (max 500KB)', 'error'); return; }
    const reader = new FileReader();
    reader.onload = () => {
      profile.photo = reader.result;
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

  // ── Delegated event handlers (replaces inline onclick/onchange/oninput) ──

  // Click actions
  delegate(document, 'click', '[data-action]', (e, target) => {
    const action = target.dataset.action;
    const id = target.dataset.id;

    switch (action) {
      // Rendering: table, cards, kanban
      case 'open-modal': openModal(id); break;
      case 'toggle-bookmark': toggleBookmark(id); break;
      case 'open-ai-cv': openAICV(id); break;
      case 'open-ai-cl': openAICoverLetter(id); break;
      case 'send-cv': e.stopPropagation(); sendCV(id); break;
      case 'show-more': showMoreJobs(); break;
      case 'clear-filters': clearAllFilters(); break;

      // Modal: job detail
      case 'gen-interview-prep': generateInterviewPrep(id); break;
      case 'boost-company': boostCompany(target.dataset.company); closeModal(); break;
      case 'block-company': blockCompany(target.dataset.company); closeModal(); break;
      case 'copy-cl-inline':
        navigator.clipboard.writeText(
          target.closest('.modal-cl-section').querySelector('.modal-cl-text').textContent
        );
        break;

      // Modal: cover letter
      case 'close-cl-modal': closeCoverLetterModal(); break;
      case 'set-gen-lang': setGenLanguage(target.dataset.lang); break;
      case 'gen-cover-letter': generateCoverLetter(id); break;
      case 'copy-cover-letter': copyCoverLetter(); break;
      case 'download-cover-letter': downloadCoverLetter(target.dataset.filename); break;
      case 'reuse-cl': reuseCL(target.dataset.sourceId, target.dataset.targetId); break;

      // Modal: CV
      case 'copy-cv': copyCV(); break;
      case 'download-cv': downloadCV(target.dataset.company); break;
      case 'download-cv-pdf': downloadCVPdf(id); break;
      case 'show-cv-generator': showCVGenerator(id); break;
      case 'generate-cv': generateCV(id); break;
      case 'reuse-cv': reuseCV(target.dataset.sourceId, target.dataset.targetId); break;
      case 'select-cv-option': selectCVOption(target, target.dataset.group); break;

      // Auto-apply queue
      case 'approve-queue': approveQueueItem(target.dataset.jobId); break;
      case 'reject-queue': rejectQueueItem(target.dataset.jobId); break;
      case 'preview-queue-cl': previewQueueCL(target.dataset.jobId); break;
      case 'preview-queue-cv': previewQueueCV(target.dataset.jobId); break;

      // Sync
      case 'sync-push': syncPush(target.dataset.portal); break;
      case 'sync-pull': syncPull(target.dataset.portal); break;
      case 'sync-upload-cv': syncUploadCV(target.dataset.portal); break;
      case 'select-conflict': selectConflict(Number(target.dataset.idx), target.dataset.choice); break;

      // Filters
      case 'remove-filter-keyword': removeFilterKeyword(target.dataset.keyword); break;

      // Profile
      case 'add-entry': addEntry(target.dataset.section); break;
      case 'remove-entry': removeEntry(target.dataset.section, Number(target.dataset.index)); break;

      // Credentials & sessions
      case 'save-credential': saveCredential(target.dataset.portal); break;
      case 'verify-credential': verifyCredential(target.dataset.portal); break;
      case 'start-portal-login': startPortalLogin(target.dataset.portal); break;
      case 'capture-portal-session': capturePortalSession(target.dataset.portal); break;

      // Modal close
      case 'close-cv-modal': closeCVModal(); break;
    }
  });

  // Change actions (select, date inputs)
  delegate(document, 'change', '[data-action]', (e, target) => {
    const action = target.dataset.action;
    switch (action) {
      case 'set-status': setStatus(target.dataset.id, target.value); break;
      case 'set-applied-via': setAppliedVia(target.dataset.id, target.value); break;
      case 'set-follow-up': setFollowUpDate(target.dataset.id, target.value); break;
    }
  });

  // Input actions (textarea)
  delegate(document, 'input', '[data-action="update-notes"]', (e, target) => {
    updateNotes(target.dataset.id, target.value);
  });

  // Kanban drag & drop (delegated)
  delegate(document, 'dragstart', '[data-drag-id]', (e, target) => {
    e.dataTransfer.setData('text/plain', target.dataset.dragId);
    target.classList.add('dragging');
  });
  delegate(document, 'dragend', '[data-drag-id]', (e, target) => {
    target.classList.remove('dragging');
  });
  delegate(document, 'dragover', '[data-drop-target="kanban"]', (e, target) => {
    e.preventDefault();
    target.classList.add('drag-over');
  });
  delegate(document, 'dragleave', '[data-drop-target="kanban"]', (e, target) => {
    target.classList.remove('drag-over');
  });
  delegate(document, 'drop', '[data-drop-target="kanban"]', (e, target) => {
    e.preventDefault();
    target.classList.remove('drag-over');
    kanbanDrop(e, target.dataset.status);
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
