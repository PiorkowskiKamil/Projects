// ── Job actions & helpers ─────────────────────────────────────

async function sendCV(jobId) {
  const btn = document.getElementById(`send-cv-btn-${jobId}`);
  if (btn) { btn.disabled = true; btn.textContent = 'Sending...'; }
  try {
    const res = await fetch('/api/apply-one', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jobId, profile, language: genLanguage || 'en' })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed');
    showToast('CV generating — will apply automatically when ready', 'success');
    if (btn) { btn.textContent = 'Queued'; }
  } catch (err) {
    showToast('Send CV failed: ' + err.message, 'error');
    if (btn) { btn.disabled = false; btn.textContent = 'Send'; }
  }
}

function setStatus(id, newStatus) {
  const job = jobs.find(j => j.id === id);
  if (!job) return;

  const prevStatus = job.status;
  job.status = newStatus;

  if (newStatus === 'applied' && prevStatus !== 'applied') {
    job.appliedAt = new Date().toISOString();
    const followUp = new Date();
    followUp.setDate(followUp.getDate() + 14);
    job.followUpDate = followUp.toISOString().split('T')[0];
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
