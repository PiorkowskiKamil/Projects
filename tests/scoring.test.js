import { jest } from '@jest/globals';

import {
  computeMatchScore,
  cefrRank,
  isCompanyBoosted,
  isCompanyBlocked,
  detectOutsourcing,
  buildClusterMap,
  getCanonical,
} from './scoring-logic.js';

// ── Fixtures ─────────────────────────────────────────────────────────────────

const baseProfile = {
  skills: ['Python', 'PyTorch', 'NLP', 'Docker', 'AWS'],
  languages: [
    { language: 'English', level: 'C2' },
    { language: 'Polish', level: 'native' },
  ],
  blockedCompanies: [],
  boostedCompanies: [],
};

// ── cefrRank helper ──────────────────────────────────────────────────────────

describe('cefrRank', () => {
  test('ranks A1 < A2 < B1 < B2 < C1 < C2 in order 0-5', () => {
    expect(cefrRank('A1')).toBe(0);
    expect(cefrRank('A2')).toBe(1);
    expect(cefrRank('B1')).toBe(2);
    expect(cefrRank('B2')).toBe(3);
    expect(cefrRank('C1')).toBe(4);
    expect(cefrRank('C2')).toBe(5);
  });

  test('NATIVE ranks 6 (above C2)', () => {
    expect(cefrRank('native')).toBe(6);
    expect(cefrRank('NATIVE')).toBe(6);
  });

  test('FLUENT ranks 5 (same as C2)', () => {
    expect(cefrRank('fluent')).toBe(5);
    expect(cefrRank('FLUENT')).toBe(5);
  });

  test('null/undefined/empty returns -1 (not present)', () => {
    expect(cefrRank(null)).toBe(-1);
    expect(cefrRank(undefined)).toBe(-1);
    expect(cefrRank('')).toBe(-1);
  });

  test('unknown string returns -1', () => {
    expect(cefrRank('X9')).toBe(-1);
  });

  test('comparison is case-insensitive', () => {
    expect(cefrRank('b2')).toBe(cefrRank('B2'));
    expect(cefrRank('c1')).toBe(cefrRank('C1'));
  });
});

// ── isCompanyBoosted / isCompanyBlocked ──────────────────────────────────────

describe('isCompanyBoosted', () => {
  test('returns true when company is in boostedCompanies (case-insensitive)', () => {
    const p = { ...baseProfile, boostedCompanies: ['Google'] };
    expect(isCompanyBoosted('google', p)).toBe(true);
    expect(isCompanyBoosted('GOOGLE', p)).toBe(true);
  });

  test('returns false when company is not boosted', () => {
    expect(isCompanyBoosted('Microsoft', baseProfile)).toBe(false);
  });

  test('returns false for null/empty company', () => {
    const p = { ...baseProfile, boostedCompanies: ['Google'] };
    expect(isCompanyBoosted(null, p)).toBe(false);
    expect(isCompanyBoosted('', p)).toBe(false);
  });

  test('returns false when boostedCompanies is undefined', () => {
    const p = { skills: ['Python'] };
    expect(isCompanyBoosted('Google', p)).toBe(false);
  });
});

describe('isCompanyBlocked', () => {
  test('returns true when company is in blockedCompanies', () => {
    const p = { ...baseProfile, blockedCompanies: ['BadCorp'] };
    expect(isCompanyBlocked('badcorp', p)).toBe(true);
  });

  test('returns false when company is not blocked', () => {
    expect(isCompanyBlocked('Google', baseProfile)).toBe(false);
  });
});

// ── computeMatchScore — null cases ───────────────────────────────────────────

describe('computeMatchScore — returns null', () => {
  test('returns null when profile has no skills', () => {
    const p = { ...baseProfile, skills: [] };
    const job = { skills: ['Python'] };
    expect(computeMatchScore(job, p)).toBeNull();
  });

  test('returns null when profile.skills is undefined', () => {
    const p = { languages: [] };
    const job = { skills: ['Python'] };
    expect(computeMatchScore(job, p)).toBeNull();
  });

  test('returns null when job has no skills', () => {
    const job = { skills: [] };
    expect(computeMatchScore(job, baseProfile)).toBeNull();
  });

  test('returns null when job.skills is undefined', () => {
    const job = {};
    expect(computeMatchScore(job, baseProfile)).toBeNull();
  });
});

// ── computeMatchScore — perfect match ────────────────────────────────────────

describe('computeMatchScore — perfect match', () => {
  test('all tech skills match + 5.0 GoWork = 100', () => {
    const job = {
      skills: ['Python', 'PyTorch', 'NLP', 'Docker', 'AWS'],
      goworkRating: 5.0,
    };
    // skillFit = 100, goworkScore = (5-1)*25 = 100
    // score = 100*0.7 + 100*0.3 = 100
    expect(computeMatchScore(job, baseProfile)).toBe(100);
  });

  test('all skills match, no GoWork rating — returns skillFit alone', () => {
    const job = { skills: ['Python', 'PyTorch', 'NLP'] };
    // 3/3 matched = 100% skillFit, no gowork — score = 100
    expect(computeMatchScore(job, baseProfile)).toBe(100);
  });
});

// ── computeMatchScore — zero match ───────────────────────────────────────────

describe('computeMatchScore — zero match', () => {
  test('no skill overlap + no rating = 0', () => {
    const job = { skills: ['COBOL', 'FORTRAN', 'Assembly'] };
    // 0/3 matched = 0% skillFit, no gowork — score = 0
    expect(computeMatchScore(job, baseProfile)).toBe(0);
  });

  test('no skill overlap + 1.0 GoWork rating = 0', () => {
    const job = { skills: ['COBOL', 'FORTRAN'], goworkRating: 1.0 };
    // goworkScore = (1-1)*25 = 0
    // score = 0*0.7 + 0*0.3 = 0
    expect(computeMatchScore(job, baseProfile)).toBe(0);
  });
});

// ── computeMatchScore — 70/30 blend formula ──────────────────────────────────

describe('computeMatchScore — 70% skill fit + 30% GoWork blend', () => {
  test('50% skill fit + 3.0 GoWork rating', () => {
    // Profile: Python, PyTorch, NLP, Docker, AWS
    // Job: Python, PyTorch, COBOL, Ruby (2/4 matched = 50%)
    // goworkScore = (3.0-1)*25 = 50
    // score = 50*0.7 + 50*0.3 = 35 + 15 = 50
    const job = {
      skills: ['Python', 'PyTorch', 'COBOL', 'Ruby'],
      goworkRating: 3.0,
    };
    expect(computeMatchScore(job, baseProfile)).toBe(50);
  });

  test('100% skill fit + 3.0 GoWork rating', () => {
    // goworkScore = (3.0-1)*25 = 50
    // score = 100*0.7 + 50*0.3 = 70 + 15 = 85
    const job = {
      skills: ['Python', 'PyTorch'],
      goworkRating: 3.0,
    };
    expect(computeMatchScore(job, baseProfile)).toBe(85);
  });

  test('4.0 GoWork rating converts to goworkScore 75', () => {
    // goworkScore = (4.0-1)*25 = 75
    // skillFit = 100 (all match)
    // score = 100*0.7 + 75*0.3 = 70 + 22.5 = 92.5 → 93 (rounded)
    const job = {
      skills: ['Python'],
      goworkRating: 4.0,
    };
    expect(computeMatchScore(job, baseProfile)).toBe(93);
  });

  test('2.0 GoWork rating converts to goworkScore 25', () => {
    // goworkScore = (2.0-1)*25 = 25
    // 100% skill fit (Python in profile)
    // score = 100*0.7 + 25*0.3 = 70 + 7.5 = 77.5 → 78
    const job = {
      skills: ['Python'],
      goworkRating: 2.0,
    };
    expect(computeMatchScore(job, baseProfile)).toBe(78);
  });

  test('no GoWork data — skill fit alone (no rating penalty)', () => {
    // 100% match but no goworkRating
    const job = { skills: ['Python', 'NLP'] };
    expect(computeMatchScore(job, baseProfile)).toBe(100);
  });
});

// ── computeMatchScore — partial skill matches ─────────────────────────────────

describe('computeMatchScore — partial skill matches', () => {
  test('1 of 4 skills matched = 25% skillFit', () => {
    const job = { skills: ['Python', 'Ruby', 'COBOL', 'Haskell'] };
    // Python matches, rest do not — 1/4 = 25
    expect(computeMatchScore(job, baseProfile)).toBe(25);
  });

  test('nice-to-have skills are weighted 0.5', () => {
    // Profile has Python. Job: Python (required, weight 1.0) + Haskell (nice, weight 0.5)
    // techMax = 1.5, techScore = 1.0 (Python matched)
    // skillFit = (1.0/1.5)*100 = 66.67 → 67 (rounded at final)
    const job = {
      skills: [
        { name: 'Python', level: 'required' },
        { name: 'Haskell', level: 'nice to have' },
      ],
    };
    expect(computeMatchScore(job, baseProfile)).toBe(67);
  });

  test('all nice-to-have skills matched = 100%', () => {
    const job = {
      skills: [
        { name: 'Python', level: 'nice to have' },
        { name: 'NLP', level: 'nice to have' },
      ],
    };
    expect(computeMatchScore(job, baseProfile)).toBe(100);
  });

  test('no nice-to-have skills matched = 0%', () => {
    const job = {
      skills: [
        { name: 'Haskell', level: 'nice to have' },
        { name: 'FORTRAN', level: 'nice to have' },
      ],
    };
    expect(computeMatchScore(job, baseProfile)).toBe(0);
  });

  test('skill matching is case-insensitive (job "python" matches profile "Python")', () => {
    const job = { skills: ['python', 'pytorch', 'nlp'] };
    expect(computeMatchScore(job, baseProfile)).toBe(100);
  });

  test('substring matching: "pytorch lightning" matches profile "pytorch"', () => {
    // "pytorch lightning".includes("pytorch") = true
    const job = { skills: ['pytorch lightning'] };
    expect(computeMatchScore(job, baseProfile)).toBe(100);
  });

  test('substring matching: profile "nlp" matches job skill "nlp processing"', () => {
    // ps.includes(skill.name): "nlp".includes("nlp processing") false
    // skill.name.includes(ps): "nlp processing".includes("nlp") true
    const job = { skills: ['nlp processing'] };
    expect(computeMatchScore(job, baseProfile)).toBe(100);
  });
});

// ── computeMatchScore — no tech skills (neutral 50) ──────────────────────────

describe('computeMatchScore — no tech skills, only language skills', () => {
  test('no tech skills returns neutral 50 (before lang penalty)', () => {
    // Job has only a language requirement (level matches CEFR pattern)
    const job = {
      skills: [{ name: 'english', level: 'B2' }],
    };
    // Profile has English C2 (rank 5) >= B2 (rank 3) → no penalty
    // techMax = 0 → skillFit = 50 (neutral)
    // No gowork — score = 50
    expect(computeMatchScore(job, baseProfile)).toBe(50);
  });

  test('no tech skills + missing language = 50 - 15 = 35', () => {
    const job = {
      skills: [{ name: 'german', level: 'B2' }],
    };
    // Profile has no German → full penalty of 1.0
    // skillFit = 50, langPenalty*15 = 15 → skillFit = 35
    // baseScore - 30 cap: 50-30=20 (35 > 20, so 35 applies)
    expect(computeMatchScore(job, baseProfile)).toBe(35);
  });
});

// ── computeMatchScore — CEFR language penalty system ─────────────────────────

describe('computeMatchScore — CEFR language penalties', () => {
  test('language met at exact required level — no penalty', () => {
    // Profile: English C2. Job requires English B2.
    // cefrRank(C2)=5 >= cefrRank(B2)=3 → no penalty
    const job = {
      skills: [
        { name: 'Python', level: null },
        { name: 'english', level: 'B2' },
      ],
    };
    const score = computeMatchScore(job, baseProfile);
    // Python matched (100%), no lang penalty → score = 100
    expect(score).toBe(100);
  });

  test('language met above required level — no penalty', () => {
    // Profile: English C2. Job requires English A1.
    const job = {
      skills: [
        { name: 'Python', level: null },
        { name: 'english', level: 'A1' },
      ],
    };
    expect(computeMatchScore(job, baseProfile)).toBe(100);
  });

  test('have language but at too low level — partial penalty (-7.5 capped)', () => {
    // Profile: English C2. Job requires English C2 (should still pass)
    // Let's use a profile with lower English
    const p = {
      ...baseProfile,
      languages: [{ language: 'English', level: 'B1' }],
    };
    // haveRank=B1(2), requiredRank=C2(5): have < required → partial penalty 0.5
    // skillFit = 100 (Python matched), langPenalty*15 = 7.5
    // baseScore-30 cap = 70, skillFit after penalty = 92.5 → still 93 after Math.min/max, Math.round
    // Wait: 100 - 7.5 = 92.5, max(92.5, 100-30=70) → 92.5, clamp 0-100 → 92.5, round → 93
    const job = {
      skills: [
        { name: 'Python', level: null },
        { name: 'english', level: 'C2' },
      ],
    };
    expect(computeMatchScore(job, p)).toBe(93);
  });

  test('language completely absent from profile — full penalty (-15)', () => {
    const job = {
      skills: [
        { name: 'Python', level: null },
        { name: 'german', level: 'B2' },
      ],
    };
    // Python matched: skillFit = 100
    // German absent: langPenalty += 1.0 → penalty = 15
    // skillFit = 100-15 = 85, cap at max(85, 100-30=70) → 85
    expect(computeMatchScore(job, baseProfile)).toBe(85);
  });

  test('two missing languages — penalty capped at -30', () => {
    const job = {
      skills: [
        { name: 'Python', level: null },
        { name: 'german', level: 'B2' },
        { name: 'french', level: 'B1' },
      ],
    };
    // skillFit = 100 (Python), langPenalty = 2.0, penalty = 30
    // skillFit = 100-30 = 70, cap at max(70, 100-30=70) → 70
    expect(computeMatchScore(job, baseProfile)).toBe(70);
  });

  test('three missing languages — cap still at -30', () => {
    const job = {
      skills: [
        { name: 'Python', level: null },
        { name: 'german', level: 'B2' },
        { name: 'french', level: 'B1' },
        { name: 'spanish', level: 'A2' },
      ],
    };
    // langPenalty = 3.0, penalty = 45, but capped at baseScore-30=70
    // skillFit = max(100-45, 70) = 70
    expect(computeMatchScore(job, baseProfile)).toBe(70);
  });

  test('native level satisfies any CEFR requirement — no penalty', () => {
    const p = {
      ...baseProfile,
      languages: [{ language: 'Polish', level: 'native' }],
    };
    const job = {
      skills: [
        { name: 'Python', level: null },
        { name: 'polish', level: 'C1' },
      ],
    };
    // cefrRank(native)=6 >= cefrRank(C1)=4 → no penalty
    expect(computeMatchScore(job, p)).toBe(100);
  });
});

// ── computeMatchScore — company boosting ─────────────────────────────────────

describe('computeMatchScore — company boosting', () => {
  test('boosted company adds +10 to score (capped at 100)', () => {
    const p = { ...baseProfile, boostedCompanies: ['Google'] };
    // 100% skill fit, no GoWork, no lang — base = 100
    // boost +10, capped at 100 → still 100
    const job = { skills: ['Python', 'NLP'], company: 'Google' };
    expect(computeMatchScore(job, p)).toBe(100);
  });

  test('boosted company adds +10 when base < 90', () => {
    // 0% skill match (COBOL, FORTRAN), no gowork → base = 0 + 10 = 10
    const p = { ...baseProfile, boostedCompanies: ['BadMatch Corp'] };
    const job = { skills: ['COBOL', 'FORTRAN'], company: 'BadMatch Corp' };
    expect(computeMatchScore(job, p)).toBe(10);
  });

  test('boost is case-insensitive company match', () => {
    const p = { ...baseProfile, boostedCompanies: ['Google'] };
    const job = { skills: ['Python'], company: 'google' };
    expect(computeMatchScore(job, p)).toBe(100);
  });

  test('non-boosted company receives no bonus', () => {
    const job = { skills: ['Python'], company: 'Google' };
    // No boost list, 100% match → 100
    expect(computeMatchScore(job, baseProfile)).toBe(100);
  });
});

// ── computeMatchScore — company blocking (filter-level behavior) ──────────────

describe('computeMatchScore — company blocking (score not zeroed)', () => {
  test('blocked company still receives a numeric score (blocking is a filter, not a scorer)', () => {
    // isCompanyBlocked() exists but computeMatchScore() does NOT call it.
    // Blocking is applied in getFiltered() during rendering.
    // Score should still be calculated normally.
    const p = { ...baseProfile, blockedCompanies: ['BadCorp'] };
    const job = { skills: ['Python', 'NLP'], company: 'BadCorp' };
    expect(computeMatchScore(job, p)).toBe(100);
  });
});

// ── computeMatchScore — description bonus/penalty ────────────────────────────

describe('computeMatchScore — description signal analysis', () => {
  test('description shorter than 50 chars gets no bonus or penalty', () => {
    const job = {
      skills: ['Python'],
      description: 'short',
    };
    expect(computeMatchScore(job, baseProfile)).toBe(100);
  });

  test('"equity only" in long description gives -10 penalty', () => {
    const job = {
      skills: ['Python'],
      description: 'This role offers equity only compensation instead of a regular salary. '.repeat(3),
    };
    // base = 100, descBonus = -10 → 90
    expect(computeMatchScore(job, baseProfile)).toBe(90);
  });

  test('"unpaid" in long description gives -10 penalty', () => {
    const job = {
      skills: ['Python'],
      description: 'This is an unpaid internship program for students interested in AI. It offers amazing opportunities for learning and growth in the field.',
    };
    expect(computeMatchScore(job, baseProfile)).toBe(90);
  });

  test('3+ profile skills mentioned in description give +5 bonus', () => {
    // Profile has: python, pytorch, nlp, docker, aws
    // Description mentions python, pytorch, nlp → descSkillHits = 3 → +5
    const job = {
      skills: ['Python'],
      description: 'We use python and pytorch extensively in our nlp pipeline for production inference at scale across distributed systems running on cloud infrastructure.',
    };
    // base = 100, descBonus = +5 → 105 → capped at 100
    expect(computeMatchScore(job, baseProfile)).toBe(100);
  });

  test('5+ profile skills in description give +10 bonus', () => {
    // Profile: python, pytorch, nlp, docker, aws (all 5 mentioned)
    const job = {
      skills: ['Python'],
      description: 'We use python and pytorch extensively in our nlp pipeline. ' +
        'We deploy with docker on aws. Excellent engineering culture with great benefits.',
    };
    // base = 100, descBonus = +10 → 110 → capped at 100
    expect(computeMatchScore(job, baseProfile)).toBe(100);
  });

  test('red flags below 50-char threshold are ignored', () => {
    const job = {
      skills: ['Python'],
      description: 'unpaid',
    };
    // description length < 50, no penalty applied
    expect(computeMatchScore(job, baseProfile)).toBe(100);
  });
});

// ── computeMatchScore — edge cases ───────────────────────────────────────────

describe('computeMatchScore — edge cases', () => {
  test('skill objects with name but no level are treated as required (weight 1.0)', () => {
    const job = {
      skills: [
        { name: 'Python', level: null },
        { name: 'COBOL', level: null },
      ],
    };
    // 1/2 required = 50
    expect(computeMatchScore(job, baseProfile)).toBe(50);
  });

  test('job with only one skill (complete match)', () => {
    const job = { skills: ['Python'] };
    expect(computeMatchScore(job, baseProfile)).toBe(100);
  });

  test('job with only one skill (no match)', () => {
    const job = { skills: ['COBOL'] };
    expect(computeMatchScore(job, baseProfile)).toBe(0);
  });

  test('null goworkRating does not penalise — treated as unknown', () => {
    const job = { skills: ['Python'], goworkRating: null };
    expect(computeMatchScore(job, baseProfile)).toBe(100);
  });

  test('goworkRating 0 is falsy and treated as no rating', () => {
    // In the source: `if (job.goworkRating)` — 0 is falsy, so treated as null
    const job = { skills: ['Python'], goworkRating: 0 };
    expect(computeMatchScore(job, baseProfile)).toBe(100);
  });

  test('profile with no languages field does not crash', () => {
    const p = { skills: ['Python'] };
    const job = { skills: ['Python'] };
    expect(computeMatchScore(job, p)).toBe(100);
  });

  test('job has no company field — no boost/block concerns', () => {
    const job = { skills: ['Python'] };
    expect(computeMatchScore(job, baseProfile)).toBe(100);
  });

  test('score is always an integer (Math.round applied)', () => {
    const job = {
      skills: ['Python', 'COBOL', 'Ruby'], // 1/3 = 33.33%
    };
    const result = computeMatchScore(job, baseProfile);
    expect(Number.isInteger(result)).toBe(true);
  });

  test('score is always clamped between 0 and 100', () => {
    // Even with all bonuses stacked the result must not exceed 100
    const p = {
      ...baseProfile,
      boostedCompanies: ['MegaCorp'],
    };
    const job = {
      skills: ['Python', 'NLP', 'Docker'],
      goworkRating: 5.0,
      company: 'MegaCorp',
      description: 'We use python and pytorch extensively in our nlp pipeline. ' +
        'We deploy with docker on aws. Excellent culture.',
    };
    const result = computeMatchScore(job, p);
    expect(result).toBeGreaterThanOrEqual(0);
    expect(result).toBeLessThanOrEqual(100);
  });

  test('single profile skill — 100% match when job has that skill', () => {
    const p = { skills: ['Python'], languages: [], boostedCompanies: [], blockedCompanies: [] };
    const job = { skills: ['Python'] };
    expect(computeMatchScore(job, p)).toBe(100);
  });

  test('profile skills with mixed casing match case-insensitively', () => {
    const p = { skills: ['PyTorch', 'NLP'], languages: [], boostedCompanies: [], blockedCompanies: [] };
    const job = { skills: ['pytorch', 'nlp'] };
    expect(computeMatchScore(job, p)).toBe(100);
  });
});

// ── detectOutsourcing ─────────────────────────────────────────────────────────

describe('detectOutsourcing — known firm', () => {
  test('exact match on known firm name returns high confidence', () => {
    const result = detectOutsourcing({ company: 'Hays' });
    expect(result).toEqual({ isOutsourcing: true, confidence: 'high', reason: 'known firm' });
  });

  test('case-insensitive match on known firm', () => {
    expect(detectOutsourcing({ company: 'ACCENTURE' }).isOutsourcing).toBe(true);
    expect(detectOutsourcing({ company: 'Capgemini' }).isOutsourcing).toBe(true);
  });

  test('company name containing a known firm substring matches', () => {
    // "epam systems" contains "epam"
    const result = detectOutsourcing({ company: 'EPAM Systems' });
    expect(result.isOutsourcing).toBe(true);
    expect(result.confidence).toBe('high');
  });

  test('clean company name not in list returns false', () => {
    const result = detectOutsourcing({ company: 'Allegro' });
    expect(result.isOutsourcing).toBe(false);
  });

  test('null/missing company does not crash', () => {
    // empty string matches firm.includes('') = true — this is a known quirk;
    // the important thing is no exception is thrown
    expect(() => detectOutsourcing({})).not.toThrow();
    expect(() => detectOutsourcing({ company: null })).not.toThrow();
  });
});

describe('detectOutsourcing — name patterns', () => {
  test('"recruitment" in company name → medium confidence', () => {
    const result = detectOutsourcing({ company: 'TechRecruitment Sp. z o.o.' });
    expect(result).toEqual({ isOutsourcing: true, confidence: 'medium', reason: 'name pattern' });
  });

  test('"staffing" in company name → medium confidence', () => {
    const result = detectOutsourcing({ company: 'Staffing Solutions Ltd' });
    expect(result.isOutsourcing).toBe(true);
    expect(result.confidence).toBe('medium');
  });

  test('"outsourc" in company name → medium confidence', () => {
    const result = detectOutsourcing({ company: 'Outsourcing Partners' });
    expect(result.isOutsourcing).toBe(true);
    expect(result.confidence).toBe('medium');
  });

  test('"body leasing" in company name → medium confidence', () => {
    const result = detectOutsourcing({ company: 'body leasing sp' });
    expect(result.isOutsourcing).toBe(true);
    expect(result.confidence).toBe('medium');
  });

  test('name pattern does not fire on short description (< 50 chars)', () => {
    // Name pattern fires on company name, not description — still fires
    const result = detectOutsourcing({ company: 'recruitment ag', description: 'short' });
    expect(result.isOutsourcing).toBe(true);
  });
});

describe('detectOutsourcing — description patterns', () => {
  const longDesc = 'We are looking for our client, a leading fintech company in Warsaw. ' +
    'We are hiring on behalf of an undisclosed client. Great opportunity.';

  test('2 description pattern matches → high confidence', () => {
    // "for our client" + "on behalf of" → 2 matches → high
    const result = detectOutsourcing({ company: 'SomeUnknownCorp', description: longDesc });
    expect(result).toEqual({ isOutsourcing: true, confidence: 'high', reason: 'description' });
  });

  test('1 description pattern match → low confidence hint', () => {
    const desc = 'We are recruiting for our client, a leading bank. Join us today for an exciting career opportunity!';
    const result = detectOutsourcing({ company: 'SomeUnknownCorp', description: desc });
    expect(result).toEqual({ isOutsourcing: true, confidence: 'low', reason: 'description hint' });
  });

  test('description shorter than 50 chars — pattern matching skipped', () => {
    const result = detectOutsourcing({ company: 'SomeUnknownCorp', description: 'For our client.' });
    expect(result.isOutsourcing).toBe(false);
  });

  test('no outsourcing signals in long description → false', () => {
    const desc = 'Join our product team to build AI-powered tools. We offer remote work, competitive salary, and great benefits in a flat organization.';
    expect(detectOutsourcing({ company: 'ProductCo', description: desc }).isOutsourcing).toBe(false);
  });

  test('Polish description pattern: "dla naszego klienta"', () => {
    const desc = 'Szukamy kandydatów dla naszego klienta, wiodącej firmy z branży IT. Praca zdalna, ' +
      'atrakcyjne wynagrodzenie. Rekrutujemy dla najlepszych pracodawców na rynku.';
    const result = detectOutsourcing({ company: 'Rekrutacja24', description: desc });
    expect(result.isOutsourcing).toBe(true);
  });
});

// ── buildClusterMap ─────────────────────────────────────────────────────────

describe('buildClusterMap — hardcoded fallback', () => {
  test('returns a non-empty map when no AI clusters provided', () => {
    const map = buildClusterMap(null);
    expect(Object.keys(map).length).toBeGreaterThan(0);
  });

  test('maps "react.js" to "react"', () => {
    const map = buildClusterMap(null);
    expect(map['react.js']).toBe('react');
  });

  test('maps "reactjs" to "react"', () => {
    const map = buildClusterMap(null);
    expect(map['reactjs']).toBe('react');
  });

  test('maps "k8s" to "kubernetes"', () => {
    const map = buildClusterMap(null);
    expect(map['k8s']).toBe('kubernetes');
  });

  test('maps "node.js" to "node"', () => {
    const map = buildClusterMap(null);
    expect(map['node.js']).toBe('node');
  });

  test('maps "ml" to "ai"', () => {
    const map = buildClusterMap(null);
    expect(map['ml']).toBe('ai');
  });

  test('maps "python3" to "python"', () => {
    const map = buildClusterMap(null);
    expect(map['python3']).toBe('python');
  });

  test('maps "cicd" to "ci/cd"', () => {
    const map = buildClusterMap(null);
    expect(map['cicd']).toBe('ci/cd');
  });
});

describe('buildClusterMap — AI clusters override', () => {
  test('uses AI clusters when provided', () => {
    const aiClusters = { 'vue': ['Vue.js', 'vuejs', 'vue 3'] };
    const map = buildClusterMap(aiClusters);
    expect(map['vue.js']).toBe('vue');
    expect(map['vuejs']).toBe('vue');
    expect(map['vue 3']).toBe('vue');
  });

  test('AI clusters replace hardcoded fallback entirely', () => {
    const aiClusters = { 'vue': ['Vue.js'] };
    const map = buildClusterMap(aiClusters);
    expect(map['k8s']).toBeUndefined();
    expect(map['react.js']).toBeUndefined();
  });

  test('normalizes hyphens and underscores in AI cluster variants', () => {
    const aiClusters = { 'react': ['React-Native', 'react_native'] };
    const map = buildClusterMap(aiClusters);
    expect(map['react native']).toBe('react');
  });
});

// ── getCanonical ────────────────────────────────────────────────────────────

describe('getCanonical', () => {
  const map = buildClusterMap(null);

  test('normalizes "React.js" to canonical "react"', () => {
    expect(getCanonical('React.js', map)).toBe('react');
  });

  test('normalizes "K8s" to canonical "kubernetes"', () => {
    expect(getCanonical('K8s', map)).toBe('kubernetes');
  });

  test('normalizes "Node.js" to canonical "node"', () => {
    expect(getCanonical('Node.js', map)).toBe('node');
  });

  test('normalizes "ML" to canonical "ai"', () => {
    expect(getCanonical('ML', map)).toBe('ai');
  });

  test('returns lowercased input when no cluster match', () => {
    expect(getCanonical('Haskell', map)).toBe('haskell');
  });

  test('handles hyphens and underscores in cluster variants', () => {
    // "node.js" is in the fallback cluster, but "node_js" normalizes to "node js" which is not
    // The normalization replaces -/_ with spaces; matching depends on what's in the cluster
    expect(getCanonical('node_js', map)).toBe('node js');
    // "nodejs" is in the cluster and maps to "node"
    expect(getCanonical('nodejs', map)).toBe('node');
  });

  test('trims whitespace', () => {
    expect(getCanonical('  python3  ', map)).toBe('python');
  });

  test('collapses multiple spaces', () => {
    expect(getCanonical('amazon  web   services', map)).toBe('aws');
  });
});
