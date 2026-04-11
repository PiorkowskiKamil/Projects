import { passesSalaryFilter, filterBySalary } from './filter-salary-logic.js';

// ── filter inactive ───────────────────────────────────────────────────────────

describe('passesSalaryFilter — filter inactive', () => {
  const jobWithSalary = { salaryMin: 10000, salaryMax: 20000 };
  const jobNoSalary   = {};

  test('passes all jobs when both inputs are 0', () => {
    expect(passesSalaryFilter(jobWithSalary, 0, 0)).toBe(true);
    expect(passesSalaryFilter(jobNoSalary, 0, 0)).toBe(true);
  });

  test('passes all jobs when inputs are negative (treated as 0)', () => {
    // parseInt of empty string is NaN, || 0 produces 0; negative would still be <= 0
    expect(passesSalaryFilter(jobWithSalary, -1000, 0)).toBe(true);
    expect(passesSalaryFilter(jobNoSalary, 0, -5000)).toBe(true);
  });
});

// ── jobs without listed salary pass through ───────────────────────────────────

describe('passesSalaryFilter — jobs without listed salary', () => {
  test('job with no salary fields always passes (no penalty for missing data)', () => {
    expect(passesSalaryFilter({}, 15000, 0)).toBe(true);
    expect(passesSalaryFilter({}, 0, 30000)).toBe(true);
    expect(passesSalaryFilter({}, 15000, 30000)).toBe(true);
  });

  test('job with salaryMin=0 and salaryMax=0 (explicit zeros) passes through', () => {
    const job = { salaryMin: 0, salaryMax: 0 };
    expect(passesSalaryFilter(job, 15000, 0)).toBe(true);
  });

  test('job with null salary fields passes through', () => {
    const job = { salaryMin: null, salaryMax: null };
    expect(passesSalaryFilter(job, 15000, 0)).toBe(true);
  });
});

// ── salaryMinInput only ───────────────────────────────────────────────────────

describe('passesSalaryFilter — minimum salary filter only', () => {
  test('job whose max is above the minimum passes', () => {
    // salaryMax 20000 >= salaryMinInput 15000
    expect(passesSalaryFilter({ salaryMin: 10000, salaryMax: 20000 }, 15000, 0)).toBe(true);
  });

  test('job whose max equals the minimum passes (boundary)', () => {
    expect(passesSalaryFilter({ salaryMin: 10000, salaryMax: 15000 }, 15000, 0)).toBe(true);
  });

  test('job whose max is below the minimum is excluded', () => {
    // salaryMax 14999 < salaryMinInput 15000
    expect(passesSalaryFilter({ salaryMin: 10000, salaryMax: 14999 }, 15000, 0)).toBe(false);
  });

  test('job with only salaryMin (no salaryMax) passes through — max=0 does not trigger', () => {
    // jobMax=0, condition: salaryMinInput > 0 && jobMax > 0 — second clause false
    expect(passesSalaryFilter({ salaryMin: 5000 }, 15000, 0)).toBe(true);
  });

  test('job with only salaryMax (no salaryMin) can be excluded', () => {
    // jobMax=8000 < salaryMinInput=15000 — excluded
    expect(passesSalaryFilter({ salaryMax: 8000 }, 15000, 0)).toBe(false);
  });
});

// ── salaryMaxInput only ───────────────────────────────────────────────────────

describe('passesSalaryFilter — maximum salary filter only', () => {
  test('job whose min is below the maximum passes', () => {
    expect(passesSalaryFilter({ salaryMin: 10000, salaryMax: 25000 }, 0, 30000)).toBe(true);
  });

  test('job whose min equals the maximum passes (boundary)', () => {
    expect(passesSalaryFilter({ salaryMin: 30000, salaryMax: 40000 }, 0, 30000)).toBe(true);
  });

  test('job whose min exceeds the maximum is excluded', () => {
    expect(passesSalaryFilter({ salaryMin: 30001, salaryMax: 40000 }, 0, 30000)).toBe(false);
  });

  test('job with only salaryMax (no salaryMin) passes through — min=0 does not trigger', () => {
    // jobMin=0, condition: salaryMaxInput > 0 && jobMin > 0 — second clause false
    expect(passesSalaryFilter({ salaryMax: 50000 }, 0, 30000)).toBe(true);
  });

  test('job with only salaryMin above max is excluded', () => {
    expect(passesSalaryFilter({ salaryMin: 35000 }, 0, 30000)).toBe(false);
  });
});

// ── both min and max set ──────────────────────────────────────────────────────

describe('passesSalaryFilter — both min and max active', () => {
  test('job fully within range passes', () => {
    // filter: 15k-30k, job: 18k-25k
    expect(passesSalaryFilter({ salaryMin: 18000, salaryMax: 25000 }, 15000, 30000)).toBe(true);
  });

  test('job overlapping lower end passes (job max above filter min)', () => {
    // filter: 15k-30k, job: 10k-16k — jobMax(16k) >= filterMin(15k), jobMin(10k) <= filterMax(30k)
    expect(passesSalaryFilter({ salaryMin: 10000, salaryMax: 16000 }, 15000, 30000)).toBe(true);
  });

  test('job overlapping upper end passes (job min below filter max)', () => {
    // filter: 15k-30k, job: 28k-40k — jobMax(40k) >= filterMin(15k), jobMin(28k) <= filterMax(30k)
    expect(passesSalaryFilter({ salaryMin: 28000, salaryMax: 40000 }, 15000, 30000)).toBe(true);
  });

  test('job entirely below range is excluded', () => {
    // filter: 15k-30k, job: 5k-12k — jobMax(12k) < filterMin(15k)
    expect(passesSalaryFilter({ salaryMin: 5000, salaryMax: 12000 }, 15000, 30000)).toBe(false);
  });

  test('job entirely above range is excluded', () => {
    // filter: 15k-30k, job: 35k-50k — jobMin(35k) > filterMax(30k)
    expect(passesSalaryFilter({ salaryMin: 35000, salaryMax: 50000 }, 15000, 30000)).toBe(false);
  });

  test('job with no salary passes through even with both bounds active', () => {
    expect(passesSalaryFilter({}, 15000, 30000)).toBe(true);
  });
});

// ── filterBySalary on an array ────────────────────────────────────────────────

describe('filterBySalary — array filtering', () => {
  const jobs = [
    { id: 'a', salaryMin: 8000,  salaryMax: 12000 },  // too low
    { id: 'b', salaryMin: 15000, salaryMax: 22000 },  // in range
    { id: 'c', salaryMin: 25000, salaryMax: 35000 },  // too high
    { id: 'd' },                                       // no salary — passes through
  ];

  test('filters to only in-range and no-salary jobs', () => {
    const result = filterBySalary(jobs, 14000, 24000);
    const ids = result.map(j => j.id);
    expect(ids).toContain('b');
    expect(ids).toContain('d');
    expect(ids).not.toContain('a');
    expect(ids).not.toContain('c');
  });

  test('no filter applied returns all jobs', () => {
    expect(filterBySalary(jobs, 0, 0)).toHaveLength(jobs.length);
  });

  test('empty jobs array returns empty array', () => {
    expect(filterBySalary([], 15000, 30000)).toEqual([]);
  });
});
