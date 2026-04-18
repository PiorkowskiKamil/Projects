// ── Shared utilities ───────────────────────────────────────────

const skillName = (s) => typeof s === 'string' ? s : (s?.name || '');
const norm = (s) => (s || '').trim().toLowerCase();
const langRank = { native: 4, fluent: 3, intermediate: 2, basic: 1 };
const profWeights = { expert: 1.15, proficient: 1.0, familiar: 0.75, learning: 0.5 };

function migrateSkills(skills) {
  if (!Array.isArray(skills)) return [];
  return skills.map(s => typeof s === 'string' ? { name: s, level: 'proficient' } : s);
}

function debounce(fn, ms) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

function esc(str) {
  if (!str) return '';
  return str.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function safeHttpUrl(u) {
  if (typeof u !== 'string' || !u) return null;
  try {
    const parsed = new URL(u);
    return (parsed.protocol === 'http:' || parsed.protocol === 'https:') ? u : null;
  } catch {
    return null;
  }
}

function capitalize(s) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function formatDate(dateStr) {
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function getDateAge(dateStr) {
  const now = new Date();
  const posted = new Date(dateStr);
  return Math.floor((now - posted) / (1000 * 60 * 60 * 24));
}

function daysSince(dateStr) {
  return Math.floor((Date.now() - new Date(dateStr).getTime()) / (1000 * 60 * 60 * 24));
}

function hashCode(str) {
  let hash = 0;
  for (let i = 0; i < (str || '').length; i++) {
    hash = ((hash << 5) - hash) + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

let _focusTrapEl = null;
let _previousFocus = null;
const _focusableSelector = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function trapFocus(el) {
  _previousFocus = document.activeElement;
  _focusTrapEl = el;
  const focusable = el.querySelectorAll(_focusableSelector);
  if (focusable.length) focusable[0].focus();
  document.addEventListener('keydown', _handleFocusTrap);
}

function releaseFocus() {
  document.removeEventListener('keydown', _handleFocusTrap);
  _focusTrapEl = null;
  if (_previousFocus) { _previousFocus.focus(); _previousFocus = null; }
}

function _handleFocusTrap(e) {
  if (e.key !== 'Tab' || !_focusTrapEl) return;
  const focusable = Array.from(_focusTrapEl.querySelectorAll(_focusableSelector));
  if (!focusable.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
}

function delegate(parent, event, selector, handler) {
  parent.addEventListener(event, (e) => {
    const target = e.target.closest(selector);
    if (target && parent.contains(target)) {
      handler(e, target);
    }
  });
}

function companyAvatar(name) {
  const initial = (name || '?')[0].toUpperCase();
  const hue = hashCode(name) % 360;
  return `<span class="company-avatar" style="background:hsl(${hue},45%,35%)">${initial}</span>`;
}

// Highlight search query matches within a plain text string (returns HTML safe)
function highlight(text, query) {
  if (!query || !text) return esc(text || '');
  const escapedQuery = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return esc(text).replace(new RegExp(`(${escapedQuery})`, 'gi'), '<mark class="search-highlight">$1</mark>');
}

function ratingGradient(rating) {
  let hue, sat, lit;
  if (rating >= 4.0) {
    hue = 140; sat = 70; lit = 45;
  } else if (rating >= 3.0) {
    hue = 36; sat = 85; lit = 55;
  } else if (rating >= 2.0) {
    hue = 30; sat = 10; lit = 47;
  } else {
    hue = 15; sat = 100; lit = 55;
  }
  return `color: hsl(${hue}, ${sat}%, ${lit}%); background: hsla(${hue}, ${sat}%, ${lit}%, 0.12);`;
}

function scoreGradient(score) {
  let hue, sat, lit;
  if (score >= 80) {
    const t = (score - 80) / 20;
    hue = 36;
    sat = Math.round(90 + t * 10);
    lit = Math.round(55 + t * 10);
  } else if (score >= 50) {
    const t = (score - 50) / 29;
    hue = Math.round(43 - t * 7);
    sat = Math.round(70 + t * 20);
    lit = Math.round(45 + t * 10);
  } else {
    const t = score / 49;
    hue = 43;
    sat = Math.round(t * 70);
    lit = Math.round(35 + t * 12);
  }
  return `color: #1a1a1a; background: hsl(${hue}, ${sat}%, ${lit}%);`;
}

function showLoading(el, message) {
  if (!el) return;
  el.innerHTML = `<div class="state-message generating-indicator">${esc(message || 'Loading...')}</div>`;
}

function showEmpty(el, icon, title, subtitle) {
  if (!el) return;
  el.innerHTML = `<div class="empty-state"><span class="material-symbols-outlined">${esc(icon || 'inbox')}</span><h3>${esc(title || 'Nothing here')}</h3>${subtitle ? `<p>${esc(subtitle)}</p>` : ''}</div>`;
}

function showError(el, message) {
  if (!el) return;
  el.innerHTML = `<div class="error-message">${esc(message || 'Something went wrong')}</div>`;
}
