import { jest } from '@jest/globals';

import {
  normalizeTitle,
  normalizeCompany,
  normalizeTitleSemantic,
  normalizeUrl,
  companiesMatch,
  findDuplicate,
  jobRichness,
} from '../scrape.js';

// ── normalizeUrl ─────────────────────────────────────────────

describe('normalizeUrl', () => {
  test('strips trailing slashes and lowercases', () => {
    expect(normalizeUrl('https://example.com/job/123/')).toBe('example.com/job/123');
  });

  test('returns same result for different protocols', () => {
    expect(normalizeUrl('http://example.com/job/123')).toBe(
      normalizeUrl('https://example.com/job/123')
    );
  });

  test('matches same path across justjoin.it and pracuj.pl domains', () => {
    // Different hostnames produce different normalizations — they should NOT match
    const jj = normalizeUrl('https://justjoin.it/offers/company-ml-engineer');
    const pr = normalizeUrl('https://pracuj.pl/offers/company-ml-engineer');
    // Same path but different hostname means different normalized URLs
    expect(jj).not.toBe(pr);
    expect(jj).toBe('justjoin.it/offers/company-ml-engineer');
    expect(pr).toBe('pracuj.pl/offers/company-ml-engineer');
  });

  test('strips query parameters (only hostname + pathname)', () => {
    const withQuery = normalizeUrl('https://example.com/job/123?utm_source=google');
    const without = normalizeUrl('https://example.com/job/123');
    expect(withQuery).toBe(without);
  });

  test('returns empty string for null/undefined/empty', () => {
    expect(normalizeUrl(null)).toBe('');
    expect(normalizeUrl(undefined)).toBe('');
    expect(normalizeUrl('')).toBe('');
  });

  test('returns empty string for invalid URL', () => {
    expect(normalizeUrl('not-a-url')).toBe('');
  });
});

// ── normalizeTitle ───────────────────────────────────────────

describe('normalizeTitle', () => {
  test('lowercases and removes special characters', () => {
    expect(normalizeTitle('Senior ML Engineer (Remote)')).toBe('senior ml engineer remote');
  });

  test('collapses multiple spaces', () => {
    expect(normalizeTitle('Data   Scientist  -  NLP')).toBe('data scientist nlp');
  });

  test('handles unicode characters by stripping them', () => {
    expect(normalizeTitle('Inżynier ML / AI')).toBe('inynier ml ai');
  });
});

// ── normalizeCompany ─────────────────────────────────────────

describe('normalizeCompany', () => {
  test('strips Polish legal suffixes (sp. z o.o.)', () => {
    expect(normalizeCompany('Allegro sp. z o.o.')).toBe('allegro');
  });

  test('strips sp z oo without dots', () => {
    expect(normalizeCompany('Allegro sp z oo')).toBe('allegro');
  });

  test('strips S.A.', () => {
    expect(normalizeCompany('CD Projekt S.A.')).toBe('cd projekt');
  });

  test('strips Ltd', () => {
    expect(normalizeCompany('DeepMind Ltd')).toBe('deepmind');
  });

  test('strips GmbH', () => {
    expect(normalizeCompany('Siemens GmbH')).toBe('siemens');
  });

  test('strips "Polska" and "Poland"', () => {
    expect(normalizeCompany('Google Poland')).toBe('google');
    expect(normalizeCompany('Google Polska')).toBe('google');
  });

  test('handles null/undefined gracefully', () => {
    expect(normalizeCompany(null)).toBe('');
    expect(normalizeCompany(undefined)).toBe('');
    expect(normalizeCompany('')).toBe('');
  });
});

// ── normalizeTitleSemantic ───────────────────────────────────

describe('normalizeTitleSemantic', () => {
  test('replaces "machine learning" with "ml"', () => {
    // "engineer" is group[0] in its synonym group, so it stays as-is
    expect(normalizeTitleSemantic('Machine Learning Engineer')).toBe('ml engineer');
  });

  test('replaces "developer" with "engineer"', () => {
    const result = normalizeTitleSemantic('Senior Python Developer');
    expect(result).toContain('engineer');
    expect(result).not.toContain('developer');
  });

  test('replaces "junior"/"jr" consistently', () => {
    expect(normalizeTitleSemantic('Jr Data Scientist')).toBe(
      normalizeTitleSemantic('Junior Data Scientist')
    );
  });

  test('replaces "artificial intelligence" with "ai"', () => {
    const result = normalizeTitleSemantic('Artificial Intelligence Researcher');
    expect(result).toContain('ai');
    expect(result).not.toContain('artificial');
  });

  test('makes "ML Engineer" and "Machine Learning Developer" equivalent', () => {
    expect(normalizeTitleSemantic('ML Engineer')).toBe(
      normalizeTitleSemantic('Machine Learning Developer')
    );
  });

  test('makes "DevOps Engineer" and "SRE" resolve to the same base', () => {
    const devops = normalizeTitleSemantic('DevOps Engineer');
    const sre = normalizeTitleSemantic('SRE');
    expect(devops).toContain('devops');
    expect(sre).toContain('devops');
  });
});

// ── companiesMatch ───────────────────────────────────────────

describe('companiesMatch', () => {
  test('exact match returns true', () => {
    expect(companiesMatch('google', 'google')).toBe(true);
  });

  test('prefix match: "google" matches "google poland"', () => {
    expect(companiesMatch('google', 'google poland')).toBe(true);
  });

  test('first-word match with 3+ char words', () => {
    expect(companiesMatch('allegro', 'allegro financial services')).toBe(true);
  });

  test('short first-word (< 3 chars) does NOT match via first-word rule', () => {
    // "ey" is only 2 chars, so first-word match is skipped
    // but prefix match still works: "ey" startsWith "ey" -> true only if aFirst.length >= 3
    expect(companiesMatch('ey', 'ey global')).toBe(false);
  });

  test('returns false for null/empty inputs (except both empty)', () => {
    expect(companiesMatch('', 'google')).toBe(false);
    expect(companiesMatch('google', '')).toBe(false);
    // Note: companiesMatch('', '') returns true because a === b check passes
    // This is arguably a bug but reflects current behavior
    expect(companiesMatch('', '')).toBe(true);
  });

  test('completely different companies do not match', () => {
    expect(companiesMatch('google', 'microsoft')).toBe(false);
  });
});

// ── findDuplicate ────────────────────────────────────────────

describe('findDuplicate', () => {
  const existingJobs = [
    {
      title: 'ML Engineer',
      company: 'Google Poland',
      url: 'https://justjoin.it/offers/google-ml-engineer',
    },
    {
      title: 'Data Scientist',
      company: 'Allegro sp. z o.o.',
      url: 'https://pracuj.pl/praca/data-scientist-allegro',
    },
    {
      title: 'NLP Researcher',
      company: 'Samsung',
      url: 'https://nofluffjobs.com/job/samsung-nlp-researcher',
    },
  ];

  test('detects duplicate by exact URL match', () => {
    const job = {
      title: 'Completely Different Title',
      company: 'Different Company',
      url: 'https://justjoin.it/offers/google-ml-engineer',
    };
    expect(findDuplicate(job, existingJobs)).toBe(existingJobs[0]);
  });

  test('detects duplicate by exact title + company match', () => {
    const job = {
      title: 'ML Engineer',
      company: 'Google Polska',  // Different suffix but same after normalization
      url: 'https://different-site.com/some-job',
    };
    expect(findDuplicate(job, existingJobs)).toBe(existingJobs[0]);
  });

  test('detects duplicate by semantic title match (ML = Machine Learning)', () => {
    const job = {
      title: 'Machine Learning Developer',  // Semantic match to "ML Engineer"
      company: 'Google',
      url: 'https://other-site.com/job',
    };
    expect(findDuplicate(job, existingJobs)).toBe(existingJobs[0]);
  });

  test('returns null for genuinely new job', () => {
    const job = {
      title: 'Frontend Developer',
      company: 'Netflix',
      url: 'https://example.com/new-job',
    };
    expect(findDuplicate(job, existingJobs)).toBeNull();
  });

  test('does not false-positive on same title but different company', () => {
    const job = {
      title: 'ML Engineer',
      company: 'Microsoft',
      url: 'https://example.com/microsoft-ml',
    };
    expect(findDuplicate(job, existingJobs)).toBeNull();
  });

  test('handles job with empty/null title gracefully', () => {
    const job = { title: '', company: 'Google', url: '' };
    // Should not throw
    const result = findDuplicate(job, existingJobs);
    // Empty title should not randomly match
    expect(result).toBeNull();
  });

  test('handles job with null company gracefully', () => {
    const job = { title: 'ML Engineer', company: null, url: '' };
    // No company means exact title match requires companiesMatch to pass,
    // but companiesMatch('', 'google') returns false
    expect(findDuplicate(job, existingJobs)).toBeNull();
  });

  test('word overlap ratio near the 0.7 threshold — just above', () => {
    // Existing: "NLP Researcher" at Samsung
    // Need a title that after semantic normalization has >0.7 word overlap
    // "NLP Researcher" -> semantic: "nlp researcher" (2 words)
    // "NLP Research Engineer" -> semantic: "nlp research engineer" (3 words)
    // Overlap: "nlp" shared = 1 word, max(2,3) = 3, ratio = 0.33 — below 0.7
    // Let's construct a case with longer titles:
    // Existing job with long title to trigger the shorter > 10 check
    const longTitleJobs = [
      {
        title: 'Senior Machine Learning Data Pipeline Engineer',
        company: 'Acme Corp',
        url: 'https://example.com/job1',
      },
    ];
    // Same words rearranged — 5/6 shared = 0.83 > 0.7
    const job = {
      title: 'Machine Learning Senior Data Pipeline Developer',
      company: 'Acme Corp',
      url: 'https://other.com/job2',
    };
    expect(findDuplicate(job, longTitleJobs)).toBe(longTitleJobs[0]);
  });

  test('word overlap ratio near the 0.7 threshold — just below', () => {
    const longTitleJobs = [
      {
        title: 'Senior Machine Learning Data Pipeline Engineer',
        company: 'Acme Corp',
        url: 'https://example.com/job1',
      },
    ];
    // Only 2 shared words out of many — well below 0.7
    const job = {
      title: 'Senior Backend Infrastructure Cloud Architect',
      company: 'Acme Corp',
      url: 'https://other.com/job3',
    };
    expect(findDuplicate(job, longTitleJobs)).toBeNull();
  });

  test('substring title match when company matches and title > 10 chars', () => {
    const jobs = [
      {
        title: 'Data Scientist NLP',
        company: 'TestCorp',
        url: 'https://example.com/1',
      },
    ];
    // "data scientist" is included in "data scientist nlp" (normalized)
    const job = {
      title: 'Data Scientist',
      company: 'TestCorp',
      url: 'https://other.com/2',
    };
    expect(findDuplicate(job, jobs)).toBe(jobs[0]);
  });
});

// ── jobRichness ──────────────────────────────────────────────

describe('jobRichness', () => {
  test('empty job gets score 0', () => {
    expect(jobRichness({})).toBe(0);
  });

  test('job with description adds description length', () => {
    expect(jobRichness({ description: 'A'.repeat(100) })).toBe(100);
  });

  test('short description (< 50 chars) does not count', () => {
    expect(jobRichness({ description: 'short' })).toBe(0);
  });

  test('skills add 20 per skill', () => {
    expect(jobRichness({ skills: ['python', 'ml', 'aws'] })).toBe(60);
  });

  test('salary adds 50 per field', () => {
    expect(jobRichness({ salaryMin: 15000, salaryMax: 25000 })).toBe(100);
  });
});
