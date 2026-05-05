import { patchJob } from './api-logic.js';

// ── PATCH /api/jobs/:jobId ────────────────────────────────────────────────────

describe('patchJob — field allowlist', () => {
  function makeJobs() {
    return [
      { id: 'job-1', title: 'ML Engineer', company: 'Google', status: 'new', url: 'https://example.com/1' },
      { id: 'job-2', title: 'Data Scientist', company: 'Allegro', status: 'interested', url: 'https://example.com/2' },
    ];
  }

  test('updates allowed field "status"', () => {
    const jobs = makeJobs();
    const result = patchJob(jobs, 'job-1', { status: 'interested' });
    expect(result.status).toBe(200);
    expect(result.body.updated).toBe(true);
    expect(jobs[0].status).toBe('interested');
  });

  test('updates allowed field "expireReason"', () => {
    const jobs = makeJobs();
    patchJob(jobs, 'job-1', { expireReason: 'portal_delisted' });
    expect(jobs[0].expireReason).toBe('portal_delisted');
  });

  test('updates allowed field "notes"', () => {
    const jobs = makeJobs();
    patchJob(jobs, 'job-1', { notes: 'Looks promising' });
    expect(jobs[0].notes).toBe('Looks promising');
  });

  test('ignores disallowed fields (e.g. title, company)', () => {
    const jobs = makeJobs();
    patchJob(jobs, 'job-1', { title: 'Hacker', company: 'Evil Corp', status: 'applied' });
    expect(jobs[0].title).toBe('ML Engineer');
    expect(jobs[0].company).toBe('Google');
    expect(jobs[0].status).toBe('applied'); // status is allowed
  });

  test('ignores unknown fields entirely', () => {
    const jobs = makeJobs();
    patchJob(jobs, 'job-1', { _admin: true, __proto__: 'attack', status: 'hidden' });
    expect(jobs[0]._admin).toBeUndefined();
    expect(jobs[0].status).toBe('hidden');
  });

  test('returns updated job object in response', () => {
    const jobs = makeJobs();
    const result = patchJob(jobs, 'job-1', { status: 'applied', notes: 'applied on Monday' });
    expect(result.body.job).toMatchObject({ id: 'job-1', status: 'applied', notes: 'applied on Monday' });
  });

  test('returns 404 when job id does not exist', () => {
    const jobs = makeJobs();
    const result = patchJob(jobs, 'nonexistent', { status: 'applied' });
    expect(result.status).toBe(404);
    expect(result.body.code).toBe('NOT_FOUND');
  });

  test('empty body causes no changes but still returns 200', () => {
    const jobs = makeJobs();
    const before = { ...jobs[0] };
    const result = patchJob(jobs, 'job-1', {});
    expect(result.status).toBe(200);
    expect(jobs[0]).toEqual(before);
  });

  test('null/undefined body causes no changes', () => {
    const jobs = makeJobs();
    const before = { ...jobs[0] };
    patchJob(jobs, 'job-1', null);
    expect(jobs[0]).toEqual(before);
  });

  test('updates multiple allowed fields in one call', () => {
    const jobs = makeJobs();
    patchJob(jobs, 'job-1', { status: 'applied', expireReason: 'age_60_days', notes: 'stale' });
    expect(jobs[0].status).toBe('applied');
    expect(jobs[0].expireReason).toBe('age_60_days');
    expect(jobs[0].notes).toBe('stale');
  });

  test('does not affect other jobs in the array', () => {
    const jobs = makeJobs();
    patchJob(jobs, 'job-1', { status: 'applied' });
    expect(jobs[1].status).toBe('interested');
  });
});

