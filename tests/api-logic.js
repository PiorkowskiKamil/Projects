/**
 * Pure handler logic extracted from server.js for unit testing without
 * starting the Express server.
 *
 * Mirrors:
 *   PATCH /api/jobs/:jobId  (server.js ~341)
 *   GET /api/jobs/expiry-alerts  (server.js ~365)
 *
 * Any change to those handlers must be reflected here.
 */

const PATCH_ALLOWED = new Set(['status', 'expireReason', 'notes']);
const EXPIRY_TRACKED = new Set(['interested', 'applied', 'interview']);

/**
 * Apply a PATCH update to a job in a jobs array.
 *
 * @param {Array}  jobs    - Array of job objects (mutated in place)
 * @param {string} jobId   - ID of the job to update
 * @param {object} body    - Request body (only allowed fields are applied)
 * @returns {{ status: number, body: object }}
 */
export function patchJob(jobs, jobId, body) {
  const idx = jobs.findIndex(j => j.id === jobId);
  if (idx === -1) {
    return { status: 404, body: { error: 'Job not found', code: 'NOT_FOUND' } };
  }

  const updates = {};
  for (const [k, v] of Object.entries(body || {})) {
    if (PATCH_ALLOWED.has(k)) updates[k] = v;
  }
  Object.assign(jobs[idx], updates);
  return { status: 200, body: { updated: true, job: jobs[idx] } };
}

/**
 * Build the expiry alerts list from a jobs array.
 * Mirrors GET /api/jobs/expiry-alerts in server.js.
 *
 * @param {Array} jobs
 * @returns {Array} alerts
 */
export function getExpiryAlerts(jobs) {
  return jobs
    .filter(j => EXPIRY_TRACKED.has(j.status) && j.expireReason)
    .map(j => ({
      id: j.id,
      title: j.title,
      company: j.company,
      status: j.status,
      expireReason: j.expireReason,
      expiredAt: j.expiredAt,
      url: j.url,
    }));
}
