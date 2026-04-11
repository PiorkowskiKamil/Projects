import { patchJob, getExpiryAlerts } from './api-logic.js';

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

// ── GET /api/jobs/expiry-alerts ───────────────────────────────────────────────

describe('getExpiryAlerts — filtering', () => {
  const baseJobs = [
    { id: '1', title: 'ML Engineer', company: 'Google', status: 'interested', expireReason: 'portal_delisted', expiredAt: '2026-04-01T00:00:00Z', url: 'https://a.com' },
    { id: '2', title: 'Data Scientist', company: 'Allegro', status: 'applied', expireReason: 'age_60_days', expiredAt: '2026-03-20T00:00:00Z', url: 'https://b.com' },
    { id: '3', title: 'NLP Engineer', company: 'Samsung', status: 'interview', expireReason: 'not_seen_24_runs', expiredAt: '2026-04-02T00:00:00Z', url: 'https://c.com' },
    { id: '4', title: 'Frontend Dev', company: 'Spotify', status: 'new', expireReason: 'age_60_days', url: 'https://d.com' },
    { id: '5', title: 'Backend Dev', company: 'Netflix', status: 'expired', expireReason: 'portal_delisted', url: 'https://e.com' },
    { id: '6', title: 'DevOps', company: 'AWS', status: 'interested', url: 'https://f.com' }, // no expireReason
  ];

  test('returns only tracked-status jobs that have expireReason', () => {
    const alerts = getExpiryAlerts(baseJobs);
    const ids = alerts.map(a => a.id);
    expect(ids).toContain('1'); // interested + expireReason
    expect(ids).toContain('2'); // applied + expireReason
    expect(ids).toContain('3'); // interview + expireReason
    expect(ids).not.toContain('4'); // new — not tracked
    expect(ids).not.toContain('5'); // expired — not tracked
    expect(ids).not.toContain('6'); // no expireReason
  });

  test('returned alert shape contains required fields', () => {
    const alerts = getExpiryAlerts(baseJobs);
    const alert = alerts.find(a => a.id === '1');
    expect(alert).toMatchObject({
      id: '1',
      title: 'ML Engineer',
      company: 'Google',
      status: 'interested',
      expireReason: 'portal_delisted',
      expiredAt: '2026-04-01T00:00:00Z',
      url: 'https://a.com',
    });
  });

  test('returns empty array when no tracked jobs have expired', () => {
    const jobs = [
      { id: '1', status: 'new', expireReason: 'age_60_days' },
      { id: '2', status: 'interested' }, // no expireReason
    ];
    expect(getExpiryAlerts(jobs)).toEqual([]);
  });

  test('returns empty array for empty jobs list', () => {
    expect(getExpiryAlerts([])).toEqual([]);
  });

  test('"applied" status is included in tracked set', () => {
    const jobs = [{ id: 'x', title: 'T', company: 'C', status: 'applied', expireReason: 'portal_delisted', url: 'u' }];
    expect(getExpiryAlerts(jobs)).toHaveLength(1);
  });

  test('"interview" status is included in tracked set', () => {
    const jobs = [{ id: 'x', title: 'T', company: 'C', status: 'interview', expireReason: 'portal_delisted', url: 'u' }];
    expect(getExpiryAlerts(jobs)).toHaveLength(1);
  });

  test('"hidden" status is NOT included in tracked set', () => {
    const jobs = [{ id: 'x', status: 'hidden', expireReason: 'portal_delisted' }];
    expect(getExpiryAlerts(jobs)).toHaveLength(0);
  });

  test('"rejected" status is NOT included in tracked set', () => {
    const jobs = [{ id: 'x', status: 'rejected', expireReason: 'portal_delisted' }];
    expect(getExpiryAlerts(jobs)).toHaveLength(0);
  });
});
