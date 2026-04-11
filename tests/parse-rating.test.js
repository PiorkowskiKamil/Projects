import { parseRating } from './parse-rating-logic.js';

// ── JSON happy path ───────────────────────────────────────────────────────────

describe('parseRating — JSON happy path (all fields present)', () => {
  const jsonInput = JSON.stringify({
    overall: 8,
    scores: {
      relevanceOptimization: 7,
      contentQuality: 8,
      calibration: 9,
      atsCoverage: 6,
      ruleCompliance: 8
    },
    rule_violations: [
      { location: 'Summary', fix: 'Remove "passionate" — vague filler' }
    ],
    inflation_flags: [
      { location: 'Experience', claim: 'led 50-person team', rewrite: 'managed 3-person squad' }
    ],
    missed_keywords: [
      { keyword: 'LLM fine-tuning', in_body: false, suggestion: 'Add to skills section' }
    ],
    verdict: 'Strong CV with minor keyword gaps.'
  });

  test('extracts overall score', () => {
    expect(parseRating(jsonInput).overall).toBe(8);
  });

  test('extracts all 5 category scores', () => {
    const { scores } = parseRating(jsonInput);
    expect(scores.relevanceOptimization).toBe(7);
    expect(scores.contentQuality).toBe(8);
    expect(scores.calibration).toBe(9);
    expect(scores.atsCoverage).toBe(6);
    expect(scores.ruleCompliance).toBe(8);
  });

  test('extracts verdict', () => {
    expect(parseRating(jsonInput).verdict).toBe('Strong CV with minor keyword gaps.');
  });

  test('raw field contains original text', () => {
    expect(parseRating(jsonInput).raw).toBe(jsonInput);
  });

  test('structuredFixes contains rule_violations', () => {
    const { structuredFixes } = parseRating(jsonInput);
    expect(structuredFixes.rule_violations).toHaveLength(1);
    expect(structuredFixes.rule_violations[0].location).toBe('Summary');
    expect(structuredFixes.rule_violations[0].fix).toBe('Remove "passionate" — vague filler');
  });

  test('structuredFixes contains inflation_flags', () => {
    const { structuredFixes } = parseRating(jsonInput);
    expect(structuredFixes.inflation_flags).toHaveLength(1);
    expect(structuredFixes.inflation_flags[0].claim).toBe('led 50-person team');
    expect(structuredFixes.inflation_flags[0].rewrite).toBe('managed 3-person squad');
  });

  test('structuredFixes contains missed_keywords', () => {
    const { structuredFixes } = parseRating(jsonInput);
    expect(structuredFixes.missed_keywords).toHaveLength(1);
    expect(structuredFixes.missed_keywords[0].keyword).toBe('LLM fine-tuning');
  });

  test('improvements built with [RULE] tag from rule_violations', () => {
    const { improvements } = parseRating(jsonInput);
    expect(improvements).toContain('[RULE] Summary: Remove "passionate" — vague filler');
  });

  test('improvements built with [INFLATION] tag from inflation_flags', () => {
    const { improvements } = parseRating(jsonInput);
    expect(improvements).toContain('[INFLATION] Experience — "led 50-person team" → "managed 3-person squad"');
  });

  test('improvements built with [KEYWORD] tag from missed_keywords', () => {
    const { improvements } = parseRating(jsonInput);
    expect(improvements).toContain('[KEYWORD] Add "LLM fine-tuning": Add to skills section');
  });
});

// ── JSON in markdown code fence ───────────────────────────────────────────────

describe('parseRating — JSON wrapped in markdown code fence', () => {
  const payload = { overall: 7, scores: { relevanceOptimization: 6, contentQuality: 7, calibration: 7, atsCoverage: 6, ruleCompliance: 7 }, rule_violations: [], inflation_flags: [], missed_keywords: [], verdict: 'Decent CV.' };

  test('strips ```json fence and parses correctly', () => {
    const fenced = '```json\n' + JSON.stringify(payload) + '\n```';
    const result = parseRating(fenced);
    expect(result.overall).toBe(7);
    expect(result.verdict).toBe('Decent CV.');
  });

  test('strips plain ``` fence and parses correctly', () => {
    const fenced = '```\n' + JSON.stringify(payload) + '\n```';
    const result = parseRating(fenced);
    expect(result.overall).toBe(7);
  });
});

// ── JSON missing optional fields — defaults ───────────────────────────────────

describe('parseRating — JSON with missing optional fields defaults to 5', () => {
  const minimalJson = JSON.stringify({ overall: 6, verdict: 'Minimal.' });

  test('missing scores default to 5', () => {
    const { scores } = parseRating(minimalJson);
    expect(scores.relevanceOptimization).toBe(5);
    expect(scores.contentQuality).toBe(5);
    expect(scores.calibration).toBe(5);
    expect(scores.atsCoverage).toBe(5);
    expect(scores.ruleCompliance).toBe(5);
  });

  test('missing fix arrays default to empty arrays', () => {
    const { structuredFixes } = parseRating(minimalJson);
    expect(structuredFixes.rule_violations).toEqual([]);
    expect(structuredFixes.inflation_flags).toEqual([]);
    expect(structuredFixes.missed_keywords).toEqual([]);
  });

  test('improvements is empty string when no fixes', () => {
    expect(parseRating(minimalJson).improvements).toBe('');
  });
});

// ── Malformed JSON falls back to legacy regex ─────────────────────────────────

describe('parseRating — malformed JSON falls back to legacy regex', () => {
  test('partial JSON braces fall back gracefully', () => {
    const partial = '{ "overall": 7, "scores":';
    const result = parseRating(partial);
    // Legacy fallback: no OVERALL: X/10 pattern, so overall defaults to 5
    expect(result.overall).toBe(5);
    expect(result.structuredFixes).toEqual({ rule_violations: [], inflation_flags: [], missed_keywords: [] });
  });

  test('valid JSON but overall is not a number falls back to legacy', () => {
    const text = JSON.stringify({ overall: '8', verdict: 'Bad type.' });
    const result = parseRating(text);
    // Falls back to regex — no OVERALL: X/10 present, defaults to 5
    expect(result.overall).toBe(5);
  });

  test('JSON array (not object) falls back to legacy regex', () => {
    const arrayJson = '[1, 2, 3]';
    const result = parseRating(arrayJson);
    expect(result.overall).toBe(5);
  });
});

// ── Legacy regex fallback ─────────────────────────────────────────────────────

describe('parseRating — legacy regex fallback (prose format)', () => {
  const fullOutput = `OVERALL: 8/10
RELEVANCE_OPTIMIZATION: 7/10
CONTENT_QUALITY: 8/10
CALIBRATION: 9/10
ATS_COVERAGE: 6/10
RULE_COMPLIANCE: 8/10
IMPROVEMENTS:
- Strengthen the summary opening with a specific metric
- Add "code review" and "design review" keywords from the JD
- Shorten the third project bullet to under 15 words
VERDICT: Solid CV that positions available evidence well but misses key JD action terms.`;

  test('extracts overall score', () => {
    expect(parseRating(fullOutput).overall).toBe(8);
  });

  test('extracts all 5 category scores', () => {
    const { scores } = parseRating(fullOutput);
    expect(scores.relevanceOptimization).toBe(7);
    expect(scores.contentQuality).toBe(8);
    expect(scores.calibration).toBe(9);
    expect(scores.atsCoverage).toBe(6);
    expect(scores.ruleCompliance).toBe(8);
  });

  test('extracts improvements as trimmed string', () => {
    const { improvements } = parseRating(fullOutput);
    expect(improvements).toContain('Strengthen the summary');
    expect(improvements).toContain('Add "code review"');
    expect(improvements).toContain('Shorten the third project bullet');
  });

  test('extracts verdict', () => {
    expect(parseRating(fullOutput).verdict).toBe(
      'Solid CV that positions available evidence well but misses key JD action terms.'
    );
  });

  test('raw field contains original text', () => {
    expect(parseRating(fullOutput).raw).toBe(fullOutput);
  });

  test('structuredFixes is empty for legacy format', () => {
    const { structuredFixes } = parseRating(fullOutput);
    expect(structuredFixes).toEqual({ rule_violations: [], inflation_flags: [], missed_keywords: [] });
  });
});

// ── Partial legacy output (missing scores default to 5) ──────────────────────

describe('parseRating — partial legacy output (missing scores default to 5)', () => {
  const partialOutput = `OVERALL: 7/10
CONTENT_QUALITY: 6/10
CALIBRATION: 8/10
IMPROVEMENTS:
- Add more specific metrics to project bullets
VERDICT: Decent but lacks ATS keyword coverage.`;

  test('present scores are extracted correctly', () => {
    const { overall, scores } = parseRating(partialOutput);
    expect(overall).toBe(7);
    expect(scores.contentQuality).toBe(6);
    expect(scores.calibration).toBe(8);
  });

  test('missing RELEVANCE_OPTIMIZATION defaults to 5', () => {
    expect(parseRating(partialOutput).scores.relevanceOptimization).toBe(5);
  });

  test('missing ATS_COVERAGE defaults to 5', () => {
    expect(parseRating(partialOutput).scores.atsCoverage).toBe(5);
  });

  test('missing RULE_COMPLIANCE defaults to 5', () => {
    expect(parseRating(partialOutput).scores.ruleCompliance).toBe(5);
  });
});

// ── Decimal scores (legacy) ───────────────────────────────────────────────────

describe('parseRating — decimal scores (legacy format)', () => {
  const decimalOutput = `OVERALL: 7.5/10
RELEVANCE_OPTIMIZATION: 6.5/10
CONTENT_QUALITY: 7.5/10
CALIBRATION: 8.0/10
ATS_COVERAGE: 6.5/10
RULE_COMPLIANCE: 7.5/10
IMPROVEMENTS:
- Tighten bullet lengths
VERDICT: Good craftsmanship with minor structural issues.`;

  test('parses decimal overall score as float', () => {
    expect(parseRating(decimalOutput).overall).toBe(7.5);
  });

  test('parses decimal category scores as floats', () => {
    const { scores } = parseRating(decimalOutput);
    expect(scores.relevanceOptimization).toBe(6.5);
    expect(scores.contentQuality).toBe(7.5);
    expect(scores.calibration).toBe(8.0);
    expect(scores.atsCoverage).toBe(6.5);
    expect(scores.ruleCompliance).toBe(7.5);
  });
});

// ── Edge case: no IMPROVEMENTS section (legacy) ───────────────────────────────

describe('parseRating — no IMPROVEMENTS section (legacy format)', () => {
  const noImprovementsOutput = `OVERALL: 9/10
RELEVANCE_OPTIMIZATION: 9/10
CONTENT_QUALITY: 9/10
CALIBRATION: 9/10
ATS_COVERAGE: 9/10
RULE_COMPLIANCE: 9/10
VERDICT: Near-perfect CV — every available material is optimised for this role.`;

  test('improvements defaults to empty string', () => {
    expect(parseRating(noImprovementsOutput).improvements).toBe('');
  });

  test('verdict still extracted when IMPROVEMENTS is absent', () => {
    expect(parseRating(noImprovementsOutput).verdict).toBe(
      'Near-perfect CV — every available material is optimised for this role.'
    );
  });

  test('scores are still extracted correctly', () => {
    const { overall, scores } = parseRating(noImprovementsOutput);
    expect(overall).toBe(9);
    expect(scores.relevanceOptimization).toBe(9);
    expect(scores.ruleCompliance).toBe(9);
  });
});

// ── Edge case: completely empty / garbage input ───────────────────────────────

describe('parseRating — empty or minimal input', () => {
  test('empty string — all scores default to 5, improvements and verdict empty', () => {
    const result = parseRating('');
    expect(result.overall).toBe(5);
    expect(result.scores.relevanceOptimization).toBe(5);
    expect(result.scores.contentQuality).toBe(5);
    expect(result.scores.calibration).toBe(5);
    expect(result.scores.atsCoverage).toBe(5);
    expect(result.scores.ruleCompliance).toBe(5);
    expect(result.improvements).toBe('');
    expect(result.verdict).toBe('');
  });

  test('returns object with expected shape regardless of input', () => {
    const result = parseRating('garbage text with no scores');
    expect(result).toHaveProperty('overall');
    expect(result).toHaveProperty('scores');
    expect(result.scores).toHaveProperty('relevanceOptimization');
    expect(result.scores).toHaveProperty('contentQuality');
    expect(result.scores).toHaveProperty('calibration');
    expect(result.scores).toHaveProperty('atsCoverage');
    expect(result.scores).toHaveProperty('ruleCompliance');
    expect(result).toHaveProperty('improvements');
    expect(result).toHaveProperty('verdict');
    expect(result).toHaveProperty('raw');
    expect(result).toHaveProperty('structuredFixes');
  });
});

// ── Format variations (legacy) ────────────────────────────────────────────────

describe('parseRating — format variations (legacy)', () => {
  test('extra spaces around slash are handled', () => {
    const text = 'OVERALL: 7 / 10\nRELEVANCE_OPTIMIZATION: 8 / 10\nVERDICT: Ok.';
    const result = parseRating(text);
    expect(result.overall).toBe(7);
    expect(result.scores.relevanceOptimization).toBe(8);
  });

  test('matching is case-insensitive for labels', () => {
    const text = 'overall: 6/10\nrelevance_optimization: 7/10\nverdict: Fine.';
    const result = parseRating(text);
    expect(result.overall).toBe(6);
    expect(result.scores.relevanceOptimization).toBe(7);
  });
});
