// ── Browser notifications & toast ────────────────────────────

let alertsEnabled = localStorage.getItem('alertsEnabled') === 'true';
let lastKnownRun = localStorage.getItem('lastKnownRun') || '';

function enableAlerts() {
  if (!('Notification' in window)) return;
  if (Notification.permission === 'granted') {
    alertsEnabled = true;
    localStorage.setItem('alertsEnabled', 'true');
    updateAlertButton();
    startAlertPolling();
  } else if (Notification.permission !== 'denied') {
    Notification.requestPermission().then(p => {
      if (p === 'granted') {
        alertsEnabled = true;
        localStorage.setItem('alertsEnabled', 'true');
        updateAlertButton();
        startAlertPolling();
      }
    });
  }
}

function disableAlerts() {
  alertsEnabled = false;
  localStorage.setItem('alertsEnabled', 'false');
  if (_alertPollInterval) { clearInterval(_alertPollInterval); _alertPollInterval = null; }
  updateAlertButton();
}

function updateAlertButton() {
  const btn = document.getElementById('enableNotify');
  if (btn) btn.classList.toggle('active', alertsEnabled);
}

let _alertPollInterval = null;

function startAlertPolling() {
  if (!alertsEnabled) return;
  if (_alertPollInterval) clearInterval(_alertPollInterval);
  _alertPollInterval = setInterval(async () => {
    try {
      const res = await fetch('/api/status');
      const status = await res.json();
      if (status.lastRun && status.lastRun !== lastKnownRun && status.lastRunNewJobs > 0) {
        lastKnownRun = status.lastRun;
        localStorage.setItem('lastKnownRun', lastKnownRun);
        await loadData();
        const highMatch = jobs.filter(j => !j.isDuplicate && j.matchScore >= 80 && j.status === 'new');
        if (highMatch.length > 0) {
          if (Notification.permission === 'granted') {
            const top = highMatch[0];
            new Notification('New AI Job Match', {
              body: `${top.title} at ${top.company} — ${top.matchScore}% match${highMatch.length > 1 ? ` (+${highMatch.length - 1} more)` : ''}`,
              icon: '/favicon.ico',
              tag: 'job-alert'
            });
          }
          if (profile.discordWebhook) {
            fetch('/api/discord-alert', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ jobs: highMatch.slice(0, 10) })
            }).catch(() => {});
          }
        }
      }
    } catch { /* server offline */ }
  }, 60000);
}

function showToast(msg, severity = 'info') {
  const existing = document.querySelector('.toast-msg');
  if (existing) existing.remove();
  const toast = document.createElement('div');
  toast.className = `toast-msg toast-${severity}`;
  toast.setAttribute('role', 'status');
  toast.setAttribute('aria-live', 'polite');
  toast.textContent = msg;
  document.body.appendChild(toast);
  const timeout = severity === 'error' ? 6000 : 4000;
  setTimeout(() => toast.remove(), timeout);
}
