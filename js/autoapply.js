// ── Auto-apply queue & portal sync ───────────────────────────

let applyQueue = [];
let applySettings = { minScore: 80, dailyCap: 10, autoQueue: true };
let applyDailyCount = 0;
let applyLog = [];
let applySSE = null;
let credentialStatus = { enabled: false, portals: [] };

async function loadApplyQueue() {
  try {
    const res = await fetch('/api/apply-queue');
    const data = await res.json();
    applyQueue = data.queue || [];
    applySettings = data.settings || applySettings;
    applyDailyCount = data.dailyCount?.[new Date().toISOString().slice(0, 10)] || 0;
    applyLog = data.recentLog || [];
  } catch { /* server offline */ }

  try {
    const res = await fetch('/api/credentials/status');
    credentialStatus = await res.json();
  } catch { /* ignore */ }

  renderAutoApply();
  // Re-render the job list so the auto-applied / manual-apply badges reflect
  // the latest queue + log state.
  if (typeof render === 'function') render();
}

// Returns the auto-apply status of a given jobId.
// - 'applied'  : successfully auto-submitted by us (queue state=success or log has success)
// - 'manual'   : attempted but requires user to finish (external redirect, registration wall,
//                or human-review required)
// - null       : not attempted or still in flight
// Used by rendering.js to show a per-row badge.
function getAutoApplyStatus(jobId) {
  const item = (applyQueue || []).find(q => q.jobId === jobId);
  if (item) {
    if (item.state === 'success') {
      return { status: 'applied', at: item.appliedAt, screenshot: item.submitConfirmationScreenshot };
    }
    if (item.state === 'requires_registration' || item.state === 'requires_human_review') {
      return { status: 'manual', externalUrl: item.externalUrl, reason: item.error };
    }
    if (item.state === 'failed' && (item.errorType === 'requires_human_review' || item.errorType === 'requires_registration')) {
      return { status: 'manual', externalUrl: item.externalUrl, reason: item.error };
    }
    // `failed` with an externalUrl + "redirects to external site" copy from our bail path
    if (item.state === 'failed' && item.error && /apply manually|requires registration|requires_human_review/i.test(item.error)) {
      return { status: 'manual', externalUrl: item.externalUrl, reason: item.error };
    }
  }
  const logged = (applyLog || []).find(l => l.jobId === jobId);
  if (logged) {
    if (logged.result === 'success') return { status: 'applied', at: logged.appliedAt };
    if (logged.errorType === 'requires_human_review' || logged.errorType === 'requires_registration') {
      return { status: 'manual', reason: logged.error };
    }
  }
  return null;
}

function renderAutoApply() {
  const badge = document.getElementById('applyDailyBadge');
  if (badge) badge.textContent = `${applyDailyCount}/${applySettings.dailyCap} today`;

  const pendingItems = applyQueue.filter(q => ['queued', 'generating', 'ready', 'gen_failed'].includes(q.state));
  const approvedItems = applyQueue.filter(q => ['approved', 'applying'].includes(q.state));
  const pendingRegItems = applyQueue.filter(q => q.state === 'requires_registration');
  const doneItems = applyQueue.filter(q => ['success', 'failed', 'skipped'].includes(q.state));

  document.getElementById('pendingCount').textContent = pendingItems.length;
  document.getElementById('approvedCount').textContent = approvedItems.length;
  document.getElementById('historyCount').textContent = (doneItems.length + applyLog.length);

  const pendingEl = document.getElementById('pendingCards');
  if (pendingItems.length === 0) {
    pendingEl.innerHTML = '<div class="empty-state"><span class="material-symbols-outlined">inbox</span><h3>No jobs in queue</h3><p>Jobs matching your criteria will appear here</p></div>';
  } else {
    pendingEl.innerHTML = pendingItems.map(item => renderQueueCard(item, 'pending')).join('');
  }

  const approvedEl = document.getElementById('approvedCards');
  if (approvedItems.length === 0) {
    approvedEl.innerHTML = '<div class="empty-state"><span class="material-symbols-outlined">done_all</span><h3>No approved jobs</h3><p>Approve queued jobs to move them here</p></div>';
  } else {
    approvedEl.innerHTML = approvedItems.map(item => renderQueueCard(item, 'approved')).join('');
  }

  // Pending manual registration (V1 — employer ATS requires sign-up)
  // All dynamic fields inside renderPendingRegCard are routed through esc(),
  // matching the existing renderQueueCard pattern. DOMPurify is also loaded
  // at page scope as a belt-and-suspenders guard against future regressions.
  const pendingRegEl = document.getElementById('pendingRegCards');
  const pendingRegCountEl = document.getElementById('pendingRegCount');
  if (pendingRegCountEl) pendingRegCountEl.textContent = String(pendingRegItems.length);
  if (pendingRegEl) {
    const raw = pendingRegItems.length === 0
      ? '<p class="queue-empty">None. Jobs where the employer&apos;s ATS requires a sign-in/sign-up will appear here.</p>'
      : pendingRegItems.map(renderPendingRegCard).join('');
    pendingRegEl.innerHTML = (typeof DOMPurify !== 'undefined') ? DOMPurify.sanitize(raw) : raw;
  }

  const historyEl = document.getElementById('historyCards');
  const allHistory = [
    ...doneItems.map(i => ({ ...i, fromQueue: true })),
    ...applyLog.map(l => ({ ...l, fromLog: true }))
  ].sort((a, b) => new Date(b.appliedAt || b.queuedAt || 0) - new Date(a.appliedAt || a.queuedAt || 0))
    .slice(0, 30);

  if (allHistory.length === 0) {
    historyEl.innerHTML = '<div class="empty-state"><span class="material-symbols-outlined">history</span><h3>No application history</h3><p>Completed applications will appear here</p></div>';
  } else {
    historyEl.innerHTML = allHistory.map(entry => {
      const isSuccess = entry.state === 'success' || entry.result === 'success';
      const time = entry.appliedAt ? new Date(entry.appliedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '';
      const date = entry.appliedAt ? new Date(entry.appliedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '';
      return `<div class="history-entry">
        <span class="history-icon ${isSuccess ? 'success' : 'failed'}">${isSuccess ? '&#10004;' : '&#10008;'}</span>
        <span class="history-title">${esc(entry.jobTitle || '')} at ${esc(entry.company || entry.jobCompany || '')}</span>
        <span class="history-detail">${esc(entry.portal || '')}${entry.error ? ' — ' + esc(entry.error.slice(0, 50)) : ''}${entry.duration ? ' (' + entry.duration + 's)' : ''}</span>
        <span class="history-time">${date} ${time}</span>
      </div>`;
    }).join('');
  }
}

function renderQueueCard(item, mode) {
  const scoreHue = (item.matchScore / 100) * 120;
  const stateClass = `state-${esc(item.state)}`;
  const stateLabel = {
    queued: 'Queued', generating: 'Generating...', ready: 'Ready',
    gen_failed: 'Gen Failed', approved: 'Approved', applying: 'Applying...',
    success: 'Success', failed: 'Failed'
  }[item.state] || item.state;

  const clPreview = item.coverLetter ? item.coverLetter.slice(0, 100) + '...' : '';

  let actions = '';
  if (mode === 'pending' && (item.state === 'ready' || item.state === 'gen_failed')) {
    actions = `
      <button class="btn-approve" data-action="approve-queue" data-job-id="${esc(item.jobId)}">&#10004; Approve</button>
      <button class="btn-reject" data-action="reject-queue" data-job-id="${esc(item.jobId)}">&#10008; Reject</button>
      ${item.coverLetter ? `<button data-action="preview-queue-cl" data-job-id="${esc(item.jobId)}">View CL</button>` : ''}
      ${item.cvText ? `<button data-action="preview-queue-cv" data-job-id="${esc(item.jobId)}">View CV</button>` : ''}
    `;
  } else if (mode === 'approved' && item.state === 'approved') {
    actions = `<button class="btn-reject" data-action="reject-queue" data-job-id="${esc(item.jobId)}">Remove</button>`;
  }

  return `<div class="queue-card">
    <div class="queue-card-header">
      <div>
        <div class="queue-card-title">${esc(item.jobTitle || '')}</div>
        <div class="queue-card-company">${esc(item.jobCompany || '')}</div>
      </div>
    </div>
    <div class="queue-card-meta">
      <span class="queue-card-badge score" style="background:hsl(${scoreHue},70%,35%)">${item.matchScore}%</span>
      <span class="queue-card-badge portal">${esc(item.portal || '')}</span>
      <span class="queue-card-badge state ${stateClass}">${stateLabel}</span>
    </div>
    ${clPreview ? `<div class="queue-card-preview">${esc(clPreview)}</div>` : ''}
    ${item.error ? `<div class="queue-card-preview" style="color:#f87171">Error: ${esc(item.error.slice(0, 100))}</div>` : ''}
    <div class="queue-card-actions">${actions}</div>
  </div>`;
}

async function approveQueueItem(jobId) {
  try {
    await fetch(`/api/apply-queue/${encodeURIComponent(jobId)}/approve`, { method: 'PUT' });
    await loadApplyQueue();
  } catch (err) {
    console.error('Approve failed:', err);
  }
}

async function rejectQueueItem(jobId) {
  try {
    await fetch(`/api/apply-queue/${encodeURIComponent(jobId)}/reject`, { method: 'PUT' });
    await loadApplyQueue();
  } catch (err) {
    console.error('Reject failed:', err);
  }
}

async function processQueue() {
  const btn = document.getElementById('processQueueBtn');
  if (btn) { btn.disabled = true; btn.textContent = 'Processing...'; }

  try {
    const res = await fetch('/api/apply-queue/process', { method: 'POST' });
    const data = await res.json();
    if (data.status === 'already_processing') {
      showToast('Already processing queue', 'info');
    } else {
      showToast('Processing started — watch for updates', 'success');
    }
  } catch (err) {
    showToast('Failed to start processing', 'error');
  }

  setTimeout(() => {
    if (btn) { btn.disabled = false; btn.textContent = 'Process Approved'; }
  }, 5000);
}

function previewQueueCL(jobId) {
  const item = applyQueue.find(q => q.jobId === jobId);
  if (!item?.coverLetter) return;
  document.getElementById('coverLetterBody').innerHTML =
    `<h2>Cover Letter Preview</h2><pre style="white-space:pre-wrap;font-family:inherit">${esc(item.coverLetter)}</pre>`;
  document.getElementById('coverLetterModal').style.display = 'flex';
}

function previewQueueCV(jobId) {
  const item = applyQueue.find(q => q.jobId === jobId);
  if (!item?.cvText) return;
  document.getElementById('coverLetterBody').innerHTML =
    `<h2>CV Preview</h2><pre style="white-space:pre-wrap;font-family:inherit">${esc(item.cvText)}</pre>`;
  document.getElementById('coverLetterModal').style.display = 'flex';
}

async function queueHighScoreJobs() {
  if (!applySettings.autoQueue) return;
  const threshold = applySettings.minScore || 80;
  const eligible = jobs.filter(j =>
    (j.matchScore || 0) >= threshold &&
    j.status !== 'applied' && j.status !== 'rejected' && j.status !== 'hidden' &&
    !applyQueue.some(q => q.jobId === j.id)
  );
  if (!eligible.length) return;

  try {
    await fetch('/api/apply-queue', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jobs: eligible.slice(0, 20).map(j => ({
          jobId: j.id,
          jobData: j,
          matchScore: j.matchScore
        }))
      })
    });
    await loadApplyQueue();
  } catch { /* ignore */ }
}

async function saveApplySettings() {
  const minScore = Number(document.getElementById('settingMinScore')?.value) || 80;
  const dailyCap = Number(document.getElementById('settingDailyCap')?.value) || 10;
  const autoQueue = document.getElementById('settingAutoQueue')?.checked ?? true;

  try {
    const res = await fetch('/api/apply-queue/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ minScore, dailyCap, autoQueue })
    });
    applySettings = await res.json();
    showToast('Settings saved', 'success');
    renderAutoApply();
  } catch {
    showToast('Failed to save settings', 'error');
  }
}

async function saveCredential(portal) {
  const row = document.querySelector(`.credential-row[data-portal="${portal}"]`);
  if (!row) return;
  const email = row.querySelector('.cred-email')?.value;
  const password = row.querySelector('.cred-password')?.value;
  if (!email || !password) { showToast('Enter email and password', 'error'); return; }

  try {
    const res = await fetch('/api/credentials', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ portal, email, password })
    });
    const data = await res.json();
    if (data.saved) {
      showToast(`Credentials saved for ${portal}`, 'success');
      row.querySelector('.cred-email').value = '';
      row.querySelector('.cred-password').value = '';
      const statusRes = await fetch('/api/credentials/status');
      credentialStatus = await statusRes.json();
      updateCredentialIndicators();
    } else {
      showToast(data.error || 'Failed to save', 'error');
    }
  } catch {
    showToast('Failed to save credentials', 'error');
  }
}

async function verifyCredential(portal) {
  const btn = document.getElementById(`verifyBtn-${portal}`);
  if (!btn) return;
  const origText = btn.textContent;
  btn.textContent = '...';
  btn.disabled = true;
  try {
    const res = await fetch(`/api/credentials/${portal}/verify`, { method: 'POST' });
    const data = await res.json();
    if (data.ok) {
      btn.textContent = 'OK';
      btn.style.color = '#4CAF50';
      showToast(`${portal}: session verified`, 'success');
    } else {
      btn.textContent = 'Fail';
      btn.style.color = '#f44336';
      showToast(`${portal}: ${data.error || 'not logged in'}`, 'error');
    }
  } catch {
    btn.textContent = 'Err';
    btn.style.color = '#f44336';
    showToast(`${portal}: verification failed`, 'error');
  }
  btn.disabled = false;
  if (btn._verifyTimeout) clearTimeout(btn._verifyTimeout);
  btn._verifyTimeout = setTimeout(() => { btn.textContent = origText; btn.style.color = ''; }, 15000);
  loadSessionStatus();
}

let sessionStatus = {};

async function loadSessionStatus() {
  try {
    const res = await fetch('/api/session/status');
    sessionStatus = await res.json();
  } catch { sessionStatus = {}; }
  updateSessionIndicators();
}

function updateSessionIndicators() {
  document.querySelectorAll('.session-row').forEach(row => {
    const portal = row.dataset.portal;
    const statusEl = row.querySelector('.session-status');
    const s = sessionStatus[portal];
    if (!statusEl) return;

    if (s?.hasCookies && !s.isExpired) {
      statusEl.textContent = `Active — expires in ${s.expiresIn}`;
      statusEl.className = 'session-status session-active';
    } else if (s?.hasCookies && s.isExpired) {
      statusEl.textContent = 'Expired — re-login needed';
      statusEl.className = 'session-status session-expired';
    } else {
      statusEl.textContent = 'No session';
      statusEl.className = 'session-status session-none';
    }
  });
}

function updateCredentialIndicators() {
  loadSessionStatus();
}

async function startPortalLogin(portal) {
  const row = document.querySelector(`.session-row[data-portal="${portal}"]`);
  const loginBtn = row?.querySelector('.btn-login-portal');
  const captureBtn = row?.querySelector('.btn-capture-session');

  if (loginBtn) { loginBtn.disabled = true; loginBtn.textContent = 'Opening...'; }

  try {
    const res = await fetch('/api/session/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ portal })
    });
    const data = await res.json();
    if (data.error) { showToast(data.error, 'error'); return; }

    showToast(`Browser opened for ${portal} — log in manually, then click "Done"`, 'info');
    if (loginBtn) loginBtn.style.display = 'none';
    if (captureBtn) { captureBtn.style.display = 'inline-block'; captureBtn.dataset.sessionId = data.sessionId; }
    // Countdown timer — browser auto-closes after 5 min
    if (row?.dataset.countdownTimer) clearInterval(parseInt(row.dataset.countdownTimer));
    const statusEl = row?.querySelector('.session-status');
    if (statusEl) {
      let remaining = 300;
      statusEl.textContent = `Browser open — 5:00 remaining`;
      statusEl.className = 'session-status session-active';
      const timer = setInterval(() => {
        remaining--;
        if (remaining <= 0) {
          clearInterval(timer);
          statusEl.textContent = 'Timed out — try again';
          statusEl.className = 'session-status session-expired';
          if (captureBtn) captureBtn.style.display = 'none';
          if (loginBtn) loginBtn.style.display = 'inline-block';
          return;
        }
        const m = Math.floor(remaining / 60);
        const s = String(remaining % 60).padStart(2, '0');
        statusEl.textContent = `Browser open — ${m}:${s} remaining`;
      }, 1000);
      if (row) row.dataset.countdownTimer = timer;
    }
  } catch (err) {
    showToast(`Failed to open browser: ${err.message}`, 'error');
  } finally {
    if (loginBtn) { loginBtn.disabled = false; loginBtn.textContent = 'Login'; }
  }
}

async function capturePortalSession(portal) {
  const row = document.querySelector(`.session-row[data-portal="${portal}"]`);
  const loginBtn = row?.querySelector('.btn-login-portal');
  const captureBtn = row?.querySelector('.btn-capture-session');

  if (captureBtn) { captureBtn.disabled = true; captureBtn.textContent = 'Capturing...'; }
  // Clear countdown timer
  if (row?.dataset.countdownTimer) {
    clearInterval(parseInt(row.dataset.countdownTimer));
    delete row.dataset.countdownTimer;
  }

  try {
    const res = await fetch('/api/session/capture', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ portal })
    });
    const data = await res.json();
    if (data.error) {
      showToast(data.error, 'error');
    } else {
      showToast(`${portal}: ${data.cookieCount} cookies captured — session active until ${new Date(data.expiresAt).toLocaleDateString()}`, 'success');
    }
    await loadSessionStatus();
  } catch (err) {
    showToast(`Capture failed: ${err.message}`, 'error');
  } finally {
    if (captureBtn) { captureBtn.style.display = 'none'; captureBtn.disabled = false; captureBtn.textContent = 'Done'; }
    if (loginBtn) loginBtn.style.display = 'inline-block';
  }
}

function initApplySSE() {
  if (applySSE) return;
  try {
    applySSE = new EventSource('/api/apply-events');
    applySSE.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        handleApplyEvent(data);
      } catch { /* ignore */ }
    };
    applySSE.onerror = () => {
      applySSE?.close();
      applySSE = null;
      setTimeout(initApplySSE, 5000);
    };
  } catch { /* ignore */ }
}

function handleApplyEvent(event) {
  const statusBar = document.getElementById('applyStatusBar');
  const statusText = document.getElementById('applyStatusText');

  switch (event.type) {
    case 'applying':
      if (statusBar) statusBar.style.display = 'flex';
      if (statusText) statusText.textContent = `Applying to ${event.jobTitle || event.jobId} on ${event.portal}...`;
      break;
    case 'success':
      showToast(`Applied to ${event.jobTitle || 'job'} on ${event.portal}`, 'success');
      loadApplyQueue();
      break;
    case 'failed':
      showToast(`Failed: ${event.error || 'unknown error'}`, 'error');
      loadApplyQueue();
      break;
    case 'daily_cap_reached':
      if (statusText) statusText.textContent = 'Daily cap reached';
      showToast('Daily application cap reached', 'error');
      break;
    case 'paused':
      if (statusText) statusText.textContent = `Paused: ${event.reason}`;
      showToast(`Auto-apply paused: ${event.reason}`, 'error');
      break;
    case 'processing_complete':
      if (statusBar) statusBar.style.display = 'none';
      loadApplyQueue();
      const btn = document.getElementById('processQueueBtn');
      if (btn) { btn.disabled = false; btn.textContent = 'Process Approved'; }
      break;
    case 'waiting':
      if (statusText) statusText.textContent = `Waiting before next application...`;
      break;
  }
}

// ── Portal Profile Sync ─────────────────────────────────────────

let syncFields = {};
let syncLabels = {};
let syncStatus = {};
let syncConflicts = [];
let syncResolutions = {};

async function loadSyncData() {
  try {
    const fieldsRes = await fetch('/api/profile-sync/fields');
    const fieldsData = await fieldsRes.json();
    syncFields = fieldsData.fields || {};
    syncLabels = fieldsData.labels || {};
  } catch { /* server offline */ }

  try {
    const statusRes = await fetch('/api/profile-sync/status');
    syncStatus = await statusRes.json();
  } catch { /* ignore */ }

  renderSyncPortalGrid();
}

function renderSyncPortalGrid() {
  const grid = document.getElementById('syncPortalGrid');
  if (!grid) return;

  const portals = Object.keys(syncFields);
  const storedPortals = credentialStatus.portals || [];

  grid.innerHTML = portals.map(portal => {
    const hasCreds = storedPortals.includes(portal);
    const fields = syncFields[portal] || {};
    const pushFields = fields.push || [];
    const pullFields = fields.pull || [];
    const canUpload = fields.upload;
    const allFields = [...new Set([...pushFields, ...pullFields])];
    const history = syncStatus.perPortal?.[portal] || {};
    const lastSync = history.lastPush || history.lastPull || history.lastUpload;
    const statusText = lastSync ? `Last: ${new Date(lastSync).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : (hasCreds ? 'Not synced' : 'No credentials');

    return `<div class="sync-portal-card" data-portal="${esc(portal)}">
      <div class="sync-portal-header">
        <span class="sync-portal-name">${esc(portal)}</span>
        <span class="sync-portal-status">${statusText}</span>
      </div>
      ${allFields.length ? `<div class="sync-field-checks">
        ${allFields.map(f => `<label><input type="checkbox" checked data-field="${f}" data-portal="${esc(portal)}"> ${syncLabels[f] || f}</label>`).join('')}
      </div>` : '<div class="sync-field-checks" style="font-size:0.8rem;color:var(--text-muted)">CV upload only</div>'}
      <div class="sync-portal-actions">
        ${pushFields.length ? `<button data-action="sync-push" data-portal="${esc(portal)}" ${hasCreds ? '' : 'disabled'}>Push</button>` : ''}
        ${pullFields.length ? `<button data-action="sync-pull" data-portal="${esc(portal)}" ${hasCreds ? '' : 'disabled'}>Pull</button>` : ''}
        ${canUpload ? `<button data-action="sync-upload-cv" data-portal="${esc(portal)}" ${hasCreds ? '' : 'disabled'}>CV</button>` : ''}
      </div>
    </div>`;
  }).join('');
}

function getSelectedFields(portal) {
  const checks = document.querySelectorAll(`.sync-portal-card[data-portal="${portal}"] input[type="checkbox"]:checked`);
  return Array.from(checks).map(cb => cb.dataset.field);
}

function setSyncProgress(show, label, percent) {
  const container = document.getElementById('syncProgressContainer');
  const fill = document.getElementById('syncProgressFill');
  const labelEl = document.getElementById('syncProgressLabel');
  if (container) container.style.display = show ? 'block' : 'none';
  if (fill) fill.style.width = `${percent || 0}%`;
  if (labelEl) labelEl.textContent = label || '';
}

async function syncPush(portal) {
  const fields = getSelectedFields(portal);
  if (!fields.length) { showToast('No fields selected', 'error'); return; }

  setSyncProgress(true, `Pushing to ${portal}...`, 30);
  try {
    const res = await fetch('/api/profile-sync/push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ portal, profile, fields })
    });
    const data = await res.json();
    if (data.error) { showToast(`Error: ${data.error}`, 'error'); }
    else {
      const updated = data.fieldsUpdated?.length || 0;
      const failed = data.fieldsFailed?.length || 0;
      showToast(`${portal}: ${updated} updated${failed ? `, ${failed} failed` : ''}`, 'success');
    }
    await loadSyncData();
  } catch (err) {
    showToast(`Push failed: ${err.message}`, 'error');
  }
  setSyncProgress(false);
}

async function syncPull(portal) {
  setSyncProgress(true, `Pulling from ${portal}...`, 30);
  try {
    const res = await fetch('/api/profile-sync/pull', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ portal })
    });
    const data = await res.json();
    if (data.error) { showToast(`Error: ${data.error}`, 'error'); return; }
    if (data.profile) {
      showPullReview(portal, data.profile);
    }
    await loadSyncData();
  } catch (err) {
    showToast(`Pull failed: ${err.message}`, 'error');
  }
  setSyncProgress(false);
}

async function syncUploadCV(portal) {
  setSyncProgress(true, `Uploading CV to ${portal}...`, 30);
  try {
    const res = await fetch('/api/profile-sync/generate-and-upload-cv', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile, language: genLanguage || 'en', portals: [portal] })
    });
    const data = await res.json();
    if (data.error) { showToast(`Error: ${data.error}`, 'error'); }
    else {
      const success = data.uploads?.filter(u => u.success).length || 0;
      showToast(`CV uploaded to ${success} portal(s)`, 'success');
    }
    await loadSyncData();
  } catch (err) {
    showToast(`CV upload failed: ${err.message}`, 'error');
  }
  setSyncProgress(false);
}

async function syncPushAll() {
  const portals = Object.keys(syncFields).filter(p => {
    const fields = syncFields[p];
    return fields.push?.length > 0 && (credentialStatus.portals || []).includes(p);
  });
  if (!portals.length) { showToast('No portals with credentials and push support', 'error'); return; }

  setSyncProgress(true, 'Pushing to all portals...', 10);
  const allFields = [...new Set(portals.flatMap(p => getSelectedFields(p)))];
  try {
    const res = await fetch('/api/profile-sync/push-all', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile, fields: allFields, portals })
    });
    const data = await res.json();
    const successes = (data.results || []).filter(r => r.success).length;
    showToast(`Pushed to ${successes}/${portals.length} portals`, 'success');
    await loadSyncData();
  } catch (err) {
    showToast(`Push all failed: ${err.message}`, 'error');
  }
  setSyncProgress(false);
}

async function syncPullAll() {
  const portals = Object.keys(syncFields).filter(p => {
    const fields = syncFields[p];
    return fields.pull?.length > 0 && (credentialStatus.portals || []).includes(p);
  });
  if (!portals.length) { showToast('No portals with credentials and pull support', 'error'); return; }

  setSyncProgress(true, 'Pulling from all portals...', 10);
  try {
    const res = await fetch('/api/profile-sync/pull-all', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ portals, localProfile: profile })
    });
    const data = await res.json();
    if (data.conflicts?.length) {
      showConflictModal(data.conflicts, data.merged);
    } else if (data.merged) {
      showPullReview('All Portals', data.merged);
    }
    await loadSyncData();
  } catch (err) {
    showToast(`Pull all failed: ${err.message}`, 'error');
  }
  setSyncProgress(false);
}

async function syncUploadCVAll() {
  const portals = Object.keys(syncFields).filter(p =>
    syncFields[p].upload && (credentialStatus.portals || []).includes(p));
  if (!portals.length) { showToast('No portals with credentials', 'error'); return; }

  setSyncProgress(true, 'Generating and uploading CV...', 10);
  try {
    const res = await fetch('/api/profile-sync/generate-and-upload-cv', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile, language: genLanguage || 'en', portals })
    });
    const data = await res.json();
    const successes = (data.uploads || []).filter(u => u.success).length;
    showToast(`CV uploaded to ${successes}/${portals.length} portals`, 'success');
    await loadSyncData();
  } catch (err) {
    showToast(`CV upload failed: ${err.message}`, 'error');
  }
  setSyncProgress(false);
}

function showPullReview(source, pulledProfile) {
  const conflicts = [];
  for (const [field, value] of Object.entries(pulledProfile)) {
    if (field.startsWith('_')) continue;
    if (value === undefined || value === null) continue;
    const currentValue = profile[field];
    if (JSON.stringify(value) !== JSON.stringify(currentValue)) {
      conflicts.push({
        field,
        type: 'priority',
        current: currentValue,
        recommended: value,
        recommendedSource: source
      });
    }
  }
  if (conflicts.length) {
    showConflictModal(conflicts, pulledProfile);
  } else {
    showToast('No changes detected from pull', 'info');
  }
}

function showConflictModal(conflicts, mergedProfile) {
  syncConflicts = conflicts;
  syncResolutions = {};

  const list = document.getElementById('conflictList');
  list.innerHTML = conflicts.map((c, i) => {
    const fieldLabel = syncLabels[c.field] || c.field;
    const currentStr = Array.isArray(c.current) ? c.current.join(', ') : (c.current || '(empty)');
    const recommendedStr = Array.isArray(c.recommended) ? c.recommended.join(', ') : (c.recommended || '(empty)');

    if (c.type === 'union' && c.newItems) {
      return `<div class="conflict-item">
        <div class="conflict-field-name">${esc(fieldLabel)} &mdash; ${c.newItems.length} new found</div>
        <div class="conflict-values">
          <div class="conflict-value selected" data-idx="${i}" data-choice="add" data-action="select-conflict">
            <span class="conflict-source">Add all</span>
            <span class="conflict-text">${c.newItems.map(s => esc(s)).join(', ')}</span>
          </div>
          <div class="conflict-value" data-idx="${i}" data-choice="skip" data-action="select-conflict">
            <span class="conflict-source">Skip</span>
            <span class="conflict-text">Keep current only</span>
          </div>
        </div>
      </div>`;
    }

    return `<div class="conflict-item">
      <div class="conflict-field-name">${esc(fieldLabel)}</div>
      <div class="conflict-values">
        <div class="conflict-value" data-idx="${i}" data-choice="current" data-action="select-conflict">
          <span class="conflict-source">Current</span>
          <span class="conflict-text">${esc(String(currentStr).slice(0, 100))}</span>
        </div>
        <div class="conflict-value selected" data-idx="${i}" data-choice="recommended" data-action="select-conflict">
          <span class="conflict-source">${esc(c.recommendedSource || 'Portal')}</span>
          <span class="conflict-text">${esc(String(recommendedStr).slice(0, 100))}</span>
        </div>
      </div>
    </div>`;
  }).join('');

  conflicts.forEach((c, i) => {
    syncResolutions[i] = c.type === 'union' ? 'add' : 'recommended';
  });

  document.getElementById('syncConflictModal').style.display = 'flex';
}

function selectConflict(idx, choice) {
  syncResolutions[idx] = choice;
  document.querySelectorAll(`.conflict-value[data-idx="${idx}"]`).forEach(el => {
    el.classList.toggle('selected', el.dataset.choice === choice);
  });
}

function applyConflictResolutions() {
  for (const [idxStr, choice] of Object.entries(syncResolutions)) {
    const conflict = syncConflicts[Number(idxStr)];
    if (!conflict) continue;

    if (choice === 'recommended') {
      profile[conflict.field] = conflict.recommended;
    } else if (choice === 'add' && conflict.type === 'union') {
      const current = Array.isArray(profile[conflict.field]) ? profile[conflict.field] : [];
      profile[conflict.field] = [...new Set([...current, ...conflict.newItems])];
    }
  }

  saveProfile();
  loadProfileForm();
  document.getElementById('syncConflictModal').style.display = 'none';
  showToast('Profile updated from sync', 'success');
}

// ── Pending manual registration (V1) ─────────────────────────
// Flow: each job here has already been detected as requiring a sign-in/up wall.
// Kamil clicks [Open to register] → server launches visible puppeteer with a
// per-ATS profile. Kamil registers in that window, clicks [I'm registered,
// continue] → server re-invokes the external-filler using the now-authenticated
// session. V2 will automate both steps via credentials + Gmail IMAP.

function renderPendingRegCard(item) {
  const title = esc(item.jobTitle || '(no title)');
  const company = esc(item.jobCompany || '');
  const ats = esc(item.atsFamily || 'unknown');
  // Fix for validator finding #2: safeHttpUrl() strips javascript: / data: /
  // file: URLs at attribute-construction time. Belt-and-suspenders with
  // DOMPurify in renderAutoApply — so href sanitisation no longer depends on
  // DOMPurify loading successfully.
  const safeUrl = safeHttpUrl(item.externalUrl || '') || '';
  const extUrlAttr = esc(safeUrl); // for href / data-url (protocol already checked)
  const extUrlHuman = esc((item.externalUrl || '').slice(0, 70));
  const detectedAt = item.detectedAt ? new Date(item.detectedAt).toLocaleString('en-GB') : '';
  const openedAt = item.openedForRegistrationAt ? new Date(item.openedForRegistrationAt).toLocaleTimeString('en-GB') : null;
  const alreadyOpened = !!openedAt;
  // If the URL failed the safe-URL check, block external-link actions entirely
  // rather than rendering a dead-or-dangerous anchor.
  const urlIsSafe = !!safeUrl;

  return `<div class="queue-card pending-reg-card">
    <div class="queue-card-head">
      <div>
        <div class="queue-card-title">${title}</div>
        <div class="queue-card-company">${company} &middot; <span class="ats-tag">${ats}</span></div>
      </div>
      <span class="state-badge state-requires_registration">Needs registration</span>
    </div>
    <div class="queue-card-body">
      <div class="reg-url">${extUrlHuman}${(item.externalUrl || '').length > 70 ? '…' : ''}</div>
      ${detectedAt ? `<div class="reg-meta">Detected: ${detectedAt}</div>` : ''}
      ${alreadyOpened ? `<div class="reg-meta">Browser opened at: ${openedAt}</div>` : ''}
      ${!urlIsSafe ? `<div class="reg-meta reg-warn">⚠ External URL rejected (non-http/https). Actions disabled.</div>` : ''}
      ${ats === 'workday' ? `<div class="reg-meta reg-warn" title="Workday session tokens expire between navigation steps. If Resume fails, open the URL in your own browser and finish the application there.">⚠ Workday: Resume may fail. Use 'Open in my browser' as fallback.</div>` : ''}
    </div>
    <div class="queue-card-actions">
      ${urlIsSafe ? (alreadyOpened
        ? `<button class="btn-primary" data-action="resume-registration" data-jobid="${esc(item.jobId)}">I'm registered, continue</button>`
        : `<button class="btn-primary" data-action="open-registration" data-jobid="${esc(item.jobId)}">Open to register</button>`) : ''}
      ${urlIsSafe ? `<a class="btn-secondary" href="${extUrlAttr}" target="_blank" rel="noopener noreferrer">Open in my browser</a>` : ''}
      <button class="btn-subtle" data-action="skip-registration" data-jobid="${esc(item.jobId)}">Skip</button>
    </div>
  </div>`;
}

async function handleOpenForRegistration(jobId) {
  try {
    const res = await fetch(`/api/apply-queue/${encodeURIComponent(jobId)}/open-for-registration`, { method: 'POST' });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || 'open failed');
    showToast('Browser opened. Register there, then click "I\'m registered".', 'success');
  } catch (e) {
    showToast('Open failed: ' + e.message, 'error');
  }
  await loadApplyQueue();
}

async function handleResumeRegistration(jobId) {
  const btn = document.querySelector(`[data-action="resume-registration"][data-jobid="${CSS.escape(jobId)}"]`);
  if (btn) { btn.disabled = true; btn.textContent = 'Resuming…'; }
  try {
    const res = await fetch(`/api/apply-queue/${encodeURIComponent(jobId)}/resume-external`, { method: 'POST' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'resume failed');
    if (data.ok === false && data.status === 'requires_registration') {
      showToast('Still on the registration page. Finish there, then retry.', 'warning');
    } else if (data.status === 'submitted' || data.status === 'submitted_no_confirmation') {
      showToast('Application submitted.', 'success');
    } else {
      showToast(`Resume finished with status: ${data.status}`, 'warning');
    }
  } catch (e) {
    showToast('Resume failed: ' + e.message, 'error');
  }
  await loadApplyQueue();
}

async function handleSkipRegistration(jobId) {
  if (!confirm('Skip this job? It will be marked as declined.')) return;
  try {
    const res = await fetch(`/api/apply-queue/${encodeURIComponent(jobId)}/skip-registration`, { method: 'POST' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'skip failed');
    showToast('Skipped.', 'success');
  } catch (e) {
    showToast('Skip failed: ' + e.message, 'error');
  }
  await loadApplyQueue();
}

document.addEventListener('click', (ev) => {
  const t = ev.target.closest('[data-action]');
  if (!t) return;
  const jobId = t.getAttribute('data-jobid');
  switch (t.getAttribute('data-action')) {
    case 'open-registration':    handleOpenForRegistration(jobId); break;
    case 'resume-registration':  handleResumeRegistration(jobId); break;
    case 'skip-registration':    handleSkipRegistration(jobId); break;
  }
});
