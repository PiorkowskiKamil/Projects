/**
 * Extracted sanitizer logic from js/rendering.js:renderDescription() for unit testing.
 * js/rendering.js is a browser script (globals: DOMPurify, esc, document), so we
 * re-implement the pure dispatch logic here with injected dependencies.
 *
 * Any change to SANITIZE_CONFIG or the dispatch order in js/rendering.js must be
 * mirrored here. The behavioural guarantees of DOMPurify.sanitize() itself are
 * provided by the pinned vendored build at js/vendor/dompurify-3.4.0.min.js and
 * verified by DOMPurify's own test suite — this file only verifies wiring and
 * config shape.
 */

export const SANITIZE_CONFIG = {
  ALLOWED_TAGS: ['p', 'ul', 'ol', 'li', 'b', 'strong', 'i', 'em', 'br', 'a', 'h3', 'h4', 'h5'],
  ALLOWED_ATTR: ['href', 'target', 'rel'],
  ALLOWED_URI_REGEXP: /^(?:https?:|#|\/)/i
};

// Minimal esc() mirror — matches js/utils.js:21-24.
function esc(str) {
  if (!str) return '';
  return str.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * Pure dispatcher mirroring renderDescription()'s sanitizer choice logic.
 * Accepts injected globals so we can simulate browser presence/absence.
 */
export function sanitizeHTML(html, { DOMPurify = null, hasNativeSanitizer = false } = {}) {
  if (!html) return '<em class="desc-empty">No description available</em>';

  // Native Sanitizer branch is outside this pure function's scope — it needs a real DOM.
  // The dispatcher only exposes the feature-detection decision here; browsers with
  // setHTML + trustedTypes short-circuit at that step.
  if (hasNativeSanitizer) return { usedNative: true };

  if (DOMPurify && typeof DOMPurify.sanitize === 'function') {
    return DOMPurify.sanitize(html, SANITIZE_CONFIG);
  }

  return esc(html);
}
