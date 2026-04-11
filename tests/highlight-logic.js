/**
 * Pure highlight() and esc() logic extracted from js/utils.js for testing.
 * Mirrors highlight() at line 61 and esc() at line 21. Any change there must
 * be reflected here.
 */

export function esc(str) {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function highlight(text, query) {
  if (!query || !text) return esc(text || '');
  const escapedQuery = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return esc(text).replace(
    new RegExp(`(${escapedQuery})`, 'gi'),
    '<mark class="search-highlight">$1</mark>'
  );
}
