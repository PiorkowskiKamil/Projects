/**
 * Pure staleness logic extracted from server.js for unit testing.
 * Mirrors stampExpireReasonsAndDetectReposts() in server.js — any change
 * to that function's logic must be reflected here.
 */

/**
 * Stamp expireReason on newly expired jobs and detect reposts.
 * Operates on a plain jobs array (no file I/O).
 *
 * @param {Array}  jobs - Array of job objects (mutated in place)
 * @param {Date}  [now] - Current date (injectable for testing)
 * @returns {boolean}   - true if any job was changed
 */
export function stampExpireReasons(jobs, now = new Date()) {
  let changed = false;

  // Build lookup: "title||company" → [urls] for re-post detection
  const titleCompanyUrls = {};
  for (const job of jobs) {
    const key = (job.title || '').toLowerCase().trim() + '||' + (job.company || '').toLowerCase().trim();
    if (!titleCompanyUrls[key]) titleCompanyUrls[key] = [];
    if (job.url && !titleCompanyUrls[key].includes(job.url)) {
      titleCompanyUrls[key].push(job.url);
    }
  }

  for (const job of jobs) {
    // Track URL history & mark reposts
    if (job.url) {
      const key = (job.title || '').toLowerCase().trim() + '||' + (job.company || '').toLowerCase().trim();
      const knownUrls = titleCompanyUrls[key] || [];
      if (!job.urlHistory) job.urlHistory = [];
      for (const u of knownUrls) {
        if (!job.urlHistory.includes(u)) {
          job.urlHistory.push(u);
          changed = true;
        }
      }
      const isRepost = job.urlHistory.length > 1;
      if (isRepost && !job.isRepost) {
        job.isRepost = true;
        changed = true;
      }
    }

    // Stamp expireReason on newly expired jobs
    if (job.status === 'expired' && !job.expireReason) {
      if (job.expiresAt && new Date(job.expiresAt) < now) {
        job.expireReason = 'portal_delisted';
      } else if ((job.missedRuns || 0) >= 24) {
        job.expireReason = `not_seen_${job.missedRuns}_runs`;
      } else if (job.postedDate) {
        const ageDays = (now - new Date(job.postedDate)) / (1000 * 60 * 60 * 24);
        if (ageDays > 60) job.expireReason = 'age_60_days';
      }
      if (job.expireReason) {
        job.expiredAt = job.expiredAt || now.toISOString();
        changed = true;
      }
    }
  }

  return changed;
}
