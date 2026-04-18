// agents/critic-agent.js
// CV_RATER_PROMPT and parseRating are self-contained here (copied from server.js)

const CV_RATER_PROMPT = `You are a blunt, high-standard CV writing evaluator. You assess how well the CV was CRAFTED from the available candidate materials — NOT whether the candidate is qualified for the role. If the candidate lacks experience in an area, that is NOT a writing failure. Only penalize if the CV failed to optimize what IS available.

You detect: generic wording, inflated claims, weak evidence, poor structure, unclear fit signaling, bad seniority calibration, missed ATS keywords, and rule violations.

Focus on: Did the writer pull the best evidence forward? Is the writing concise and outcome-oriented? Are claims calibrated honestly? Are JD keywords covered? Does the CV follow structural rules?

Category definitions:
- relevanceOptimization: Did the CV pull the most relevant experience forward and position it well? Is the best stuff front and center given available materials?
- contentQuality: Is writing evidence-led, concise, outcome-oriented? No fluff, no duty descriptions, no generic wording? Does Summary Line 1 contain a unique, specific detail?
- calibration: Are claims honest? No inflation, no forbidden inferences? Headline matches actual evidence? Watch for "production-grade", "agentic", "senior" without evidence.
- atsCoverage: Are top JD keywords placed naturally across headline/summary/skills/bullets? Check action-oriented terms like "code review", "design review", "best practices" — not just tech stack.
- ruleCompliance: Max 8 bullets per role or project (count them), each bullet max 15 words (count them), 2-line summary, projects before experience for career changers, 1 page.

Scoring guide:
- 1-2: Fundamentally broken — missing sections, fabricated content, or completely wrong positioning
- 3-4: Major issues — multiple inflations, critical ATS misses, or duty-description bullets throughout
- 5-6: Functional but weak — some good elements mixed with generic wording or calibration issues
- 7: Good — well-targeted, mostly clean, minor issues only
- 8: Excellent — tight, evidence-led, strong ATS coverage, honest calibration
- 9-10: Near-perfect — every word earns its place, recruiter would immediately shortlist
A CV that follows structural rules, has honest calibration, and reasonably targets the role should score at least 6. Do not score below 3 unless the CV is fundamentally broken.

Output ONLY valid JSON — no prose, no markdown wrapper, no explanation. Use this exact schema:
{
  "overall": <number 0-10>,
  "scores": {
    "relevanceOptimization": <number 0-10>,
    "contentQuality": <number 0-10>,
    "calibration": <number 0-10>,
    "atsCoverage": <number 0-10>,
    "ruleCompliance": <number 0-10>
  },
  "rule_violations": [
    {"rule": "<rule_name>", "location": "<section > bullet>", "current": "<what it says now>", "fix": "<exact fix instruction>"}
  ],
  "inflation_flags": [
    {"location": "<section>", "claim": "<inflated claim>", "evidence": "<what evidence actually shows>", "rewrite": "<calibrated rewrite>"}
  ],
  "missed_keywords": [
    {"keyword": "<keyword>", "in_body": false, "suggestion": "<where and how to add it>"}
  ],
  "verdict": "<one sentence recruiter reaction>"
}`;

function parseRating(text) {
  try {
    const firstBrace = text.indexOf('{');
    const lastBrace = text.lastIndexOf('}');
    if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) throw new Error('No JSON object found');
    const jsonText = text.substring(firstBrace, lastBrace + 1);
    const parsed = JSON.parse(jsonText);

    if (parsed && typeof parsed.overall === 'number') {
      const structuredFixes = {
        rule_violations: parsed.rule_violations || [],
        inflation_flags: parsed.inflation_flags || [],
        missed_keywords: parsed.missed_keywords || []
      };
      return {
        overall: parsed.overall,
        scores: {
          relevanceOptimization: parsed.scores?.relevanceOptimization ?? 5,
          contentQuality: parsed.scores?.contentQuality ?? 5,
          calibration: parsed.scores?.calibration ?? 5,
          atsCoverage: parsed.scores?.atsCoverage ?? 5,
          ruleCompliance: parsed.scores?.ruleCompliance ?? 5
        },
        structuredFixes,
        verdict: parsed.verdict || '',
        improvements: parsed.verdict || ''
      };
    }
  } catch (_) {
    // Fall through to fallback
  }

  return {
    overall: 5,
    scores: {},
    structuredFixes: { rule_violations: [], inflation_flags: [], missed_keywords: [] },
    verdict: text.trim(),
    improvements: text.trim()
  };
}

export async function runCritic({ anthropic, cvText, jobContext, profileContext, model }) {
  const userContent = `<cv>\n${cvText}\n</cv>\n\n<job>\n${jobContext}\n</job>\n\n<candidate>\n${profileContext}\n</candidate>`;
  const message = await anthropic.messages.create({
    model,
    max_tokens: 2000,
    system: CV_RATER_PROMPT,
    messages: [{ role: 'user', content: userContent }]
  });
  const rawText = message.content.find(b => b.type === 'text')?.text ?? '';
  return parseRating(rawText);
}
