/**
 * Extracted scoring logic from app.js for unit testing.
 *
 * app.js is a browser script with no ES module exports, so we re-implement
 * the pure computation here.  Any change to computeMatchScore() in app.js
 * must be mirrored here.
 */

// ── CEFR rank helper ────────────────────────────────────────────────────────
const cefrOrder = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

export function cefrRank(lvl) {
  if (!lvl) return -1;
  const upper = lvl.toUpperCase();
  if (upper === 'NATIVE') return 6;
  if (upper === 'FLUENT') return 5;
  return cefrOrder.indexOf(upper);
}

// ── Company boost/block helpers ─────────────────────────────────────────────
export function isCompanyBoosted(company, profile) {
  return (profile.boostedCompanies || []).some(
    c => c.toLowerCase() === (company || '').toLowerCase()
  );
}

export function isCompanyBlocked(company, profile) {
  return (profile.blockedCompanies || []).some(
    c => c.toLowerCase() === (company || '').toLowerCase()
  );
}

// ── Main scoring function ───────────────────────────────────────────────────
/**
 * Compute a match score (0-100) for a job against a user profile.
 *
 * @param {object} job     - Job object (skills, goworkRating, company, description)
 * @param {object} profile - User profile (skills[], languages[], boostedCompanies[])
 * @returns {number|null}  - Integer score 0-100, or null if scoring is not possible
 */
export function computeMatchScore(job, profile) {
  if (!profile.skills || profile.skills.length === 0) return null;

  const jobSkills = (job.skills || []).map(s =>
    typeof s === 'string'
      ? { name: s.toLowerCase(), level: null }
      : { name: (s.name || '').toLowerCase(), level: s.level }
  );
  if (jobSkills.length === 0) return null;

  // Separate tech skills from language requirements (CEFR levels like B2, C1)
  const langPattern = /^[ABC]\d/i;
  const techSkills = jobSkills.filter(s => !langPattern.test(s.level || ''));
  const langSkills = jobSkills.filter(s => langPattern.test(s.level || ''));

  // --- Tech skill matching (0-100) ---
  const profileSkillsLower = profile.skills.map(s => s.toLowerCase());
  let techScore = 0;
  let techMax = 0;

  for (const skill of techSkills) {
    const weight = skill.level === 'nice to have' ? 0.5 : 1.0;
    techMax += weight;
    const matched = profileSkillsLower.some(
      ps => skill.name.includes(ps) || ps.includes(skill.name)
    );
    if (matched) techScore += weight;
  }

  // --- Language matching (penalty for missing required languages) ---
  const profileLangs = {};
  for (const l of (profile.languages || [])) {
    profileLangs[l.language.toLowerCase()] = (l.level || '').toUpperCase();
  }

  let langPenalty = 0;
  let langCount = 0;
  for (const lang of langSkills) {
    langCount++;
    const profileLevel = profileLangs[lang.name] || '';
    const requiredRank = cefrRank(lang.level);
    const haveRank = cefrRank(profileLevel);

    if (haveRank >= requiredRank) {
      // Have the language at required level or above — no penalty
    } else if (haveRank >= 0) {
      // Have the language but at a lower level — partial penalty
      langPenalty += 0.5;
    } else {
      // Don't have the language at all — full penalty
      langPenalty += 1.0;
    }
  }

  // Skill fit score (0-100)
  let skillFit;
  if (techMax > 0) {
    skillFit = (techScore / techMax) * 100;
  } else {
    skillFit = 50; // No tech skills listed — neutral
  }

  // Apply language penalty (each missing language -15 pts, capped at -30)
  if (langCount > 0) {
    const baseScore = skillFit;
    skillFit -= langPenalty * 15;
    skillFit = Math.max(skillFit, baseScore - 30);
  }
  skillFit = Math.max(0, Math.min(100, skillFit));

  // --- GoWork company rating (0-100) ---
  // 5.0 → 100, 4.0 → 75, 3.0 → 50, 2.0 → 25, 1.0 → 0
  let goworkScore;
  if (job.goworkRating) {
    goworkScore = Math.max(0, Math.min(100, (job.goworkRating - 1) * 25));
  } else {
    goworkScore = null; // Unknown — don't penalise
  }

  // --- Description signal analysis (bonus/penalty up to ±10) ---
  let descBonus = 0;
  const desc = (job.description || '').toLowerCase();
  if (desc.length > 50) {
    if (/\b(unpaid|no salary|equity only|volunteer)\b/.test(desc)) descBonus -= 10;
    if (/\b(mandatory|required)\b.*\b(5 days?|on[- ]?site daily)\b/.test(desc)) descBonus -= 5;
    const descSkillHits = profileSkillsLower.filter(
      ps => ps.length > 2 && desc.includes(ps)
    ).length;
    if (descSkillHits >= 3) descBonus += 5;
    if (descSkillHits >= 5) descBonus += 5;
  }

  // --- Final blend: 70% skill fit + 30% GoWork ---
  let score;
  if (goworkScore !== null) {
    score = skillFit * 0.7 + goworkScore * 0.3;
  } else {
    score = skillFit;
  }

  score += descBonus;

  // Boosted companies get +10 bonus (capped at 100)
  const boosted = isCompanyBoosted(job.company, profile);
  if (boosted) score += 10;

  return Math.max(0, Math.min(100, Math.round(score)));
}
