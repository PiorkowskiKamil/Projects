/**
 * Pure salary filter logic extracted from js/filters.js getFiltered() for testing.
 * Mirrors the salary range block at ~line 56. Any change there must be reflected here.
 *
 * The salary filter rules:
 *   - Only applied when salaryMinInput > 0 OR salaryMaxInput > 0
 *   - Only applied to jobs that have at least one salary field (jobMin || jobMax truthy)
 *   - Jobs without listed salary pass through (no penalty for missing data)
 *   - Excluded when: (salaryMinInput > 0 && jobMax > 0 && jobMax < salaryMinInput)
 *                 OR (salaryMaxInput > 0 && jobMin > 0 && jobMin > salaryMaxInput)
 */

const skillName = (s) => typeof s === 'string' ? s : (s?.name || '');

/**
 * Apply the salary range filter to a single job.
 * @param {object} job            - Job with optional salaryMin/salaryMax
 * @param {number} salaryMinInput - User-entered min (0 = not set)
 * @param {number} salaryMaxInput - User-entered max (0 = not set)
 * @returns {boolean}             - true = job passes (should be shown)
 */
export function passesSalaryFilter(job, salaryMinInput, salaryMaxInput) {
  if (!(salaryMinInput > 0 || salaryMaxInput > 0)) return true; // filter inactive

  const jobMin = job.salaryMin || 0;
  const jobMax = job.salaryMax || 0;

  if (jobMin || jobMax) {
    // Job's max is below the user's minimum — too low
    if (salaryMinInput > 0 && jobMax > 0 && jobMax < salaryMinInput) return false;
    // Job's min is above the user's maximum — too high
    if (salaryMaxInput > 0 && jobMin > 0 && jobMin > salaryMaxInput) return false;
  }

  return true;
}

/**
 * Filter and sort a jobs array the same way getFiltered() does for salary,
 * without the DOM-dependent parts.
 */
export function filterBySalary(jobs, salaryMinInput, salaryMaxInput) {
  return jobs.filter(job => passesSalaryFilter(job, salaryMinInput, salaryMaxInput));
}
