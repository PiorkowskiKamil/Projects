/**
 * Extracted parseRating() from server.js for unit testing.
 *
 * server.js cannot be imported directly in tests (it starts a server and
 * requires env vars). This file re-implements the pure parsing function.
 * Any change to parseRating() in server.js must be mirrored here.
 */

export function parseRating(text) {
  // Try JSON parsing first (new structured format)
  try {
    // Strip markdown code fences if present
    const jsonText = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
    const parsed = JSON.parse(jsonText);

    if (parsed && typeof parsed.overall === 'number') {
      const structuredFixes = {
        rule_violations: parsed.rule_violations || [],
        inflation_flags: parsed.inflation_flags || [],
        missed_keywords: parsed.missed_keywords || []
      };

      // Stringify structured fixes for backwards-compat improvements field
      const improvementLines = [
        ...structuredFixes.rule_violations.map(v => `[RULE] ${v.location}: ${v.fix}`),
        ...structuredFixes.inflation_flags.map(f => `[INFLATION] ${f.location} — "${f.claim}" → "${f.rewrite}"`),
        ...structuredFixes.missed_keywords.map(k => `[KEYWORD] Add "${k.keyword}": ${k.suggestion}`)
      ];

      return {
        overall: parsed.overall,
        scores: {
          relevanceOptimization: parsed.scores?.relevanceOptimization ?? 5,
          contentQuality: parsed.scores?.contentQuality ?? 5,
          calibration: parsed.scores?.calibration ?? 5,
          atsCoverage: parsed.scores?.atsCoverage ?? 5,
          ruleCompliance: parsed.scores?.ruleCompliance ?? 5
        },
        improvements: improvementLines.join('\n'),
        verdict: parsed.verdict || '',
        structuredFixes,
        raw: text
      };
    }
  } catch (_) {
    // Fall through to legacy regex parsing
  }

  // Legacy regex fallback for old prose format
  const extractScore = (label) => {
    const m = text.match(new RegExp(`${label}:\\s*(\\d+(?:\\.\\d+)?)\\s*/\\s*10`, 'i'));
    return m ? parseFloat(m[1]) : 5;
  };

  const improvementsMatch = text.match(/IMPROVEMENTS:\s*([\s\S]*?)(?=VERDICT:|$)/i);
  const verdictMatch = text.match(/VERDICT:\s*(.+)/i);

  return {
    overall: extractScore('OVERALL'),
    scores: {
      relevanceOptimization: extractScore('RELEVANCE_OPTIMIZATION'),
      contentQuality: extractScore('CONTENT_QUALITY'),
      calibration: extractScore('CALIBRATION'),
      atsCoverage: extractScore('ATS_COVERAGE'),
      ruleCompliance: extractScore('RULE_COMPLIANCE')
    },
    improvements: improvementsMatch ? improvementsMatch[1].trim() : '',
    verdict: verdictMatch ? verdictMatch[1].trim() : '',
    structuredFixes: { rule_violations: [], inflation_flags: [], missed_keywords: [] },
    raw: text
  };
}
