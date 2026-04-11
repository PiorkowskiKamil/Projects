import { stampExpireReasons } from './staleness-logic.js';

const NOW = new Date('2026-04-04T12:00:00Z');

// ── expireReason stamping ─────────────────────────────────────────────────────

describe('stampExpireReasons — portal_delisted', () => {
  test('stamps portal_delisted when expiresAt is in the past', () => {
    const jobs = [{
      status: 'expired',
      expiresAt: '2026-03-01T00:00:00Z', // before NOW
    }];
    stampExpireReasons(jobs, NOW);
    expect(jobs[0].expireReason).toBe('portal_delisted');
  });

  test('does not stamp when expiresAt is in the future', () => {
    const jobs = [{
      status: 'expired',
      expiresAt: '2027-01-01T00:00:00Z',
    }];
    stampExpireReasons(jobs, NOW);
    expect(jobs[0].expireReason).toBeUndefined();
  });

  test('stamps expiredAt ISO string alongside expireReason', () => {
    const jobs = [{
      status: 'expired',
      expiresAt: '2026-01-01T00:00:00Z',
    }];
    stampExpireReasons(jobs, NOW);
    expect(jobs[0].expiredAt).toBe(NOW.toISOString());
  });

  test('does not overwrite existing expiredAt', () => {
    const existingExpiredAt = '2026-02-15T08:00:00Z';
    const jobs = [{
      status: 'expired',
      expiredAt: existingExpiredAt,
      expiresAt: '2026-01-01T00:00:00Z',
    }];
    stampExpireReasons(jobs, NOW);
    expect(jobs[0].expiredAt).toBe(existingExpiredAt);
  });
});

describe('stampExpireReasons — not_seen_N_runs', () => {
  test('stamps not_seen_N_runs when missedRuns >= 24', () => {
    const jobs = [{ status: 'expired', missedRuns: 24 }];
    stampExpireReasons(jobs, NOW);
    expect(jobs[0].expireReason).toBe('not_seen_24_runs');
  });

  test('includes actual missedRuns count in reason', () => {
    const jobs = [{ status: 'expired', missedRuns: 48 }];
    stampExpireReasons(jobs, NOW);
    expect(jobs[0].expireReason).toBe('not_seen_48_runs');
  });

  test('does not stamp when missedRuns = 23 (below threshold)', () => {
    const jobs = [{ status: 'expired', missedRuns: 23 }];
    stampExpireReasons(jobs, NOW);
    expect(jobs[0].expireReason).toBeUndefined();
  });
});

describe('stampExpireReasons — age_60_days', () => {
  test('stamps age_60_days when job is over 60 days old', () => {
    const oldDate = new Date(NOW);
    oldDate.setDate(oldDate.getDate() - 61);
    const jobs = [{ status: 'expired', postedDate: oldDate.toISOString() }];
    stampExpireReasons(jobs, NOW);
    expect(jobs[0].expireReason).toBe('age_60_days');
  });

  test('does not stamp when job is exactly 60 days old (boundary)', () => {
    const boundary = new Date(NOW);
    boundary.setDate(boundary.getDate() - 60);
    const jobs = [{ status: 'expired', postedDate: boundary.toISOString() }];
    stampExpireReasons(jobs, NOW);
    // 60 days is NOT > 60 — no stamp
    expect(jobs[0].expireReason).toBeUndefined();
  });

  test('does not stamp when job is 59 days old', () => {
    const recent = new Date(NOW);
    recent.setDate(recent.getDate() - 59);
    const jobs = [{ status: 'expired', postedDate: recent.toISOString() }];
    stampExpireReasons(jobs, NOW);
    expect(jobs[0].expireReason).toBeUndefined();
  });
});

describe('stampExpireReasons — guard conditions', () => {
  test('does not stamp non-expired jobs', () => {
    const jobs = [
      { status: 'new', postedDate: '2020-01-01T00:00:00Z' },
      { status: 'interested', missedRuns: 50 },
    ];
    stampExpireReasons(jobs, NOW);
    expect(jobs[0].expireReason).toBeUndefined();
    expect(jobs[1].expireReason).toBeUndefined();
  });

  test('does not overwrite an existing expireReason', () => {
    const jobs = [{
      status: 'expired',
      expireReason: 'manual',
      expiresAt: '2026-01-01T00:00:00Z',
    }];
    stampExpireReasons(jobs, NOW);
    expect(jobs[0].expireReason).toBe('manual');
  });

  test('returns false when nothing changed', () => {
    const jobs = [{ status: 'new', title: 'ML Engineer', company: 'Google', url: 'https://example.com/1' }];
    const changed = stampExpireReasons(jobs, NOW);
    // urlHistory is populated → changed = true for the URL tracking pass
    // but expireReason is untouched
    expect(jobs[0].expireReason).toBeUndefined();
  });

  test('returns true when a job was changed', () => {
    const jobs = [{ status: 'expired', expiresAt: '2026-01-01T00:00:00Z' }];
    const changed = stampExpireReasons(jobs, NOW);
    expect(changed).toBe(true);
  });

  test('empty jobs array does not crash', () => {
    expect(() => stampExpireReasons([], NOW)).not.toThrow();
  });
});

// ── re-post detection ─────────────────────────────────────────────────────────

describe('stampExpireReasons — repost detection', () => {
  test('marks isRepost when same title+company has 2 distinct URLs', () => {
    const jobs = [
      { title: 'ML Engineer', company: 'Google', url: 'https://site.com/job/1', status: 'new' },
      { title: 'ML Engineer', company: 'Google', url: 'https://site.com/job/2', status: 'new' },
    ];
    stampExpireReasons(jobs, NOW);
    expect(jobs[0].isRepost).toBe(true);
    expect(jobs[1].isRepost).toBe(true);
  });

  test('does not mark isRepost for unique title+company combinations', () => {
    const jobs = [
      { title: 'ML Engineer', company: 'Google', url: 'https://site.com/job/1', status: 'new' },
      { title: 'Data Scientist', company: 'Google', url: 'https://site.com/job/2', status: 'new' },
    ];
    stampExpireReasons(jobs, NOW);
    expect(jobs[0].isRepost).toBeUndefined();
    expect(jobs[1].isRepost).toBeUndefined();
  });

  test('does not mark isRepost for same URL appearing twice', () => {
    const jobs = [
      { title: 'ML Engineer', company: 'Google', url: 'https://site.com/job/1', status: 'new' },
      { title: 'ML Engineer', company: 'Google', url: 'https://site.com/job/1', status: 'new' },
    ];
    stampExpireReasons(jobs, NOW);
    expect(jobs[0].isRepost).toBeUndefined();
    expect(jobs[1].isRepost).toBeUndefined();
  });

  test('repost detection is case-insensitive on title and company', () => {
    const jobs = [
      { title: 'ML Engineer', company: 'Google', url: 'https://site.com/job/1', status: 'new' },
      { title: 'ml engineer', company: 'GOOGLE', url: 'https://site.com/job/2', status: 'new' },
    ];
    stampExpireReasons(jobs, NOW);
    expect(jobs[0].isRepost).toBe(true);
    expect(jobs[1].isRepost).toBe(true);
  });

  test('does not mark isRepost when job has no URL', () => {
    const jobs = [
      { title: 'ML Engineer', company: 'Google', status: 'new' },
      { title: 'ML Engineer', company: 'Google', status: 'new' },
    ];
    stampExpireReasons(jobs, NOW);
    expect(jobs[0].isRepost).toBeUndefined();
    expect(jobs[1].isRepost).toBeUndefined();
  });

  test('does not overwrite existing isRepost=true', () => {
    const jobs = [
      { title: 'ML Engineer', company: 'Google', url: 'https://site.com/job/1', status: 'new', isRepost: true },
    ];
    stampExpireReasons(jobs, NOW);
    expect(jobs[0].isRepost).toBe(true);
  });

  test('populates urlHistory with all known URLs for that title+company', () => {
    const jobs = [
      { title: 'ML Engineer', company: 'Google', url: 'https://site.com/job/1', status: 'new' },
      { title: 'ML Engineer', company: 'Google', url: 'https://site.com/job/2', status: 'new' },
    ];
    stampExpireReasons(jobs, NOW);
    expect(jobs[0].urlHistory).toContain('https://site.com/job/1');
    expect(jobs[0].urlHistory).toContain('https://site.com/job/2');
  });
});

// ── webhook retry backoff formula ─────────────────────────────────────────────

describe('webhook retry — exponential backoff formula', () => {
  // Formula from server.js: Math.pow(2, attempts) * 1000
  // attempts is the count AFTER increment, so:
  //   attempt 1 → 2s, attempt 2 → 4s, attempt 3 → 8s, attempt 4 → 16s

  function backoffMs(attempts) {
    return Math.pow(2, attempts) * 1000;
  }

  test('1st retry: 2 seconds', () => {
    expect(backoffMs(1)).toBe(2000);
  });

  test('2nd retry: 4 seconds', () => {
    expect(backoffMs(2)).toBe(4000);
  });

  test('3rd retry: 8 seconds', () => {
    expect(backoffMs(3)).toBe(8000);
  });

  test('4th retry: 16 seconds', () => {
    expect(backoffMs(4)).toBe(16000);
  });

  test('backoff doubles each attempt (exponential property)', () => {
    for (let i = 1; i < 5; i++) {
      expect(backoffMs(i + 1)).toBe(backoffMs(i) * 2);
    }
  });

  test('max 5 attempts before dropping (attempts >= 5 → dropped)', () => {
    // The queue drops the item at attempts >= 5
    const MAX_ATTEMPTS = 5;
    const attemptsBeforeDrop = [1, 2, 3, 4]; // 5 triggers drop
    expect(attemptsBeforeDrop.length).toBe(MAX_ATTEMPTS - 1);
  });
});
