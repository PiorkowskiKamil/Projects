// Server-side match scoring — mirrors client-side js/scoring.js logic
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

// ── Profile weights (same as js/utils.js) ────────────────────
const PROF_WEIGHTS = { expert: 1.15, proficient: 1.0, familiar: 0.75, learning: 0.5 };

function skillName(s) {
  return typeof s === 'string' ? s : (s?.name || '');
}

// ── Outsourcing detection (same as js/scoring.js) ────────────

const KNOWN_OUTSOURCING_FIRMS = new Set([
  'hays', 'randstad', 'adecco', 'manpower', 'manpowergroup', 'michael page',
  'robert half', 'kelly services', 'gi group', 'synergie', 'page personnel',
  'hudson', 'harvey nash', 'modis', 'experis', 'sprint', 'staffigo',
  'devire', 'antal', 'grafton recruitment', 'cpl', 'otto workforce',
  'job impulse', 'praca.pl', 'golden line', 'it kontrakt', 'sii',
  'luxoft', 'epam', 'infosys', 'wipro', 'tcs', 'hcl', 'cognizant',
  'capgemini', 'accenture', 'atos', 'dxc technology', 'globant',
  'endava', 'n-ix', 'intellias', 'sigma software', 'ciklum',
  'stefanini', 'softserve', 'modus create', 'nearform',
  'teamquest', 'sollers consulting', 'it talents', 'talent place',
  'people force', 'natek', 'brunel', 'computer futures', 'hitachi vantara',
  'req recruitment', 'it contracting', 'talent alpha'
]);

const OUTSOURCING_NAME_PATTERNS = [
  /outsourc/i, /staffing/i, /recruitment/i, /rekrutac/i,
  /consulting group/i, /body ?leasing/i, /staff ?augmentation/i,
  /talent ?acqui/i, /hr ?partner/i, /personnel/i
];

const OUTSOURCING_DESC_PATTERNS = [
  /for (our|a) client/i, /dla (naszego|swojego) klienta/i,
  /on behalf of/i, /w imieniu/i,
  /body ?leasing/i, /staff ?augmentation/i,
  /outsourcing/i, /we are (looking|searching|hiring) for our client/i,
  /szukamy .* dla (naszego )?klienta/i,
  /undisclosed client/i, /confidential client/i,
  /rekrutujemy dla/i
];

export function detectOutsourcing(job) {
  const company = (job.company || '').toLowerCase().trim();
  const desc = (job.description || '').toLowerCase();

  if (!company && !desc) return { isOutsourcing: false };

  if (KNOWN_OUTSOURCING_FIRMS.has(company)) return { isOutsourcing: true, confidence: 'high', reason: 'known firm' };
  for (const firm of KNOWN_OUTSOURCING_FIRMS) {
    if (company.includes(firm) || firm.includes(company)) {
      return { isOutsourcing: true, confidence: 'high', reason: 'known firm' };
    }
  }

  for (const pattern of OUTSOURCING_NAME_PATTERNS) {
    if (pattern.test(company)) {
      return { isOutsourcing: true, confidence: 'medium', reason: 'name pattern' };
    }
  }

  if (desc.length > 50) {
    const matches = OUTSOURCING_DESC_PATTERNS.filter(p => p.test(desc));
    if (matches.length >= 2) {
      return { isOutsourcing: true, confidence: 'high', reason: 'description' };
    }
    if (matches.length === 1) {
      return { isOutsourcing: true, confidence: 'low', reason: 'description hint' };
    }
  }

  return { isOutsourcing: false };
}

// ── Skill cluster normalization ──────────────────────────────

function loadClusters() {
  try {
    const raw = readFileSync(join(__dirname, '..', 'data', 'skill-clusters.json'), 'utf-8');
    const data = JSON.parse(raw);
    return data.clusters || {};
  } catch {
    return {};
  }
}

function buildClusterMap(clusters) {
  const map = {};
  if (clusters && Object.keys(clusters).length > 0) {
    for (const [canonical, variants] of Object.entries(clusters)) {
      for (const variant of variants) {
        map[variant.toLowerCase().replace(/[-_]/g, ' ').replace(/\s+/g, ' ').trim()] = canonical;
      }
    }
  } else {
    const fallback = [
      ['ai', 'artificial intelligence', 'machine learning', 'ml', 'deep learning'],
      ['llm', 'large language models', 'gpt', 'langchain'],
      ['rag', 'retrieval augmented generation', 'vector databases', 'embeddings'],
      ['natural language processing', 'nlp'],
      ['javascript', 'js'], ['typescript', 'ts'], ['react', 'react.js', 'reactjs'],
      ['node', 'node.js', 'nodejs'], ['python', 'python3'],
      ['postgres', 'postgresql'], ['kubernetes', 'k8s'],
      ['aws', 'amazon web services', 'cloud computing', 'cloud'],
      ['docker', 'containerization', 'containers'],
      ['ci/cd', 'cicd', 'continuous integration'],
    ];
    for (const cluster of fallback) {
      for (const v of cluster) map[v] = cluster[0];
    }
  }
  return map;
}

// ── Match scoring ────────────────────────────────────────────

/**
 * Compute match scores for all jobs against a profile.
 * @param {Array} jobs - Array of job objects
 * @param {Object} profile - User profile with skills, languages, boostedCompanies
 * @param {Object} [clusters] - Skill clusters (loaded from file if not provided)
 */
export function scoreAllJobs(jobs, profile, clusters) {
  if (!clusters) clusters = loadClusters();
  const clusterMap = buildClusterMap(clusters);

  const getCanonical = (skill) => {
    const normalized = skill.toLowerCase().replace(/[-_]/g, ' ').replace(/\s+/g, ' ').trim();
    return clusterMap[normalized] || normalized;
  };

  const isCompanyBoosted = (company) => {
    return (profile.boostedCompanies || []).some(
      c => c.toLowerCase() === (company || '').toLowerCase()
    );
  };

  for (const job of jobs) {
    job.matchScore = computeMatchScore(job, profile, getCanonical, isCompanyBoosted);
    const outsourcingResult = detectOutsourcing(job);
    job.isOutsourcing = outsourcingResult.isOutsourcing;
    job.outsourcingConfidence = outsourcingResult.confidence;
    job.outsourcingReason = outsourcingResult.reason;
  }
}

function computeMatchScore(job, profile, getCanonical, isCompanyBoosted) {
  if (!profile.skills || profile.skills.length === 0) return null;

  const jobSkills = (job.skills || []).map(s =>
    typeof s === 'string' ? { name: s.toLowerCase(), level: null } : { name: (s.name || '').toLowerCase(), level: s.level }
  );
  if (jobSkills.length === 0) return null;

  const langPattern = /^[ABC]\d/i;
  const techSkills = jobSkills.filter(s => !langPattern.test(s.level || ''));
  const langSkills = jobSkills.filter(s => langPattern.test(s.level || ''));

  const profileSkillsNorm = (profile.skills || []).map(s => ({
    name: skillName(s).toLowerCase(),
    weight: PROF_WEIGHTS[s.level] || 1.0
  }));
  const profileSkillsLower = profileSkillsNorm.map(s => s.name);
  let techScore = 0;
  let techMax = 0;

  for (const skill of techSkills) {
    const weight = skill.level === 'nice to have' ? 0.5 : 1.0;
    techMax += weight;
    const skillCanonical = getCanonical(skill.name);
    const matchedProfile = profileSkillsNorm.find(ps =>
      skillCanonical === getCanonical(ps.name) || skill.name.includes(ps.name) || ps.name.includes(skill.name)
    );
    if (matchedProfile) techScore += weight * matchedProfile.weight;
  }

  const profileLangs = {};
  for (const l of (profile.languages || [])) {
    profileLangs[l.language.toLowerCase()] = (l.level || '').toUpperCase();
  }

  const cefrOrder = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
  const cefrRank = (lvl) => {
    if (!lvl) return -1;
    const upper = lvl.toUpperCase();
    if (upper === 'NATIVE') return 6;
    if (upper === 'FLUENT') return 5;
    return cefrOrder.indexOf(upper);
  };

  let langPenalty = 0;
  let langCount = 0;
  for (const lang of langSkills) {
    langCount++;
    const profileLevel = profileLangs[lang.name] || '';
    const requiredRank = cefrRank(lang.level);
    const haveRank = cefrRank(profileLevel);

    if (haveRank >= requiredRank) {
      // no penalty
    } else if (haveRank >= 0) {
      langPenalty += 0.5;
    } else {
      langPenalty += 1.0;
    }
  }

  let skillFit;
  if (techMax > 0) {
    skillFit = (techScore / techMax) * 100;
  } else {
    skillFit = 50;
  }

  if (langCount > 0) {
    const baseScore = skillFit;
    skillFit -= langPenalty * 15;
    skillFit = Math.max(skillFit, baseScore - 30);
  }
  skillFit = Math.max(0, Math.min(100, skillFit));

  let goworkScore;
  if (job.goworkRating) {
    goworkScore = Math.max(0, Math.min(100, (job.goworkRating - 1) * 25));
  } else {
    goworkScore = null;
  }

  let descBonus = 0;
  const desc = (job.description || '').toLowerCase();
  if (desc.length > 50) {
    if (/\b(unpaid|no salary|equity only|volunteer)\b/.test(desc)) descBonus -= 10;
    if (/\b(mandatory|required)\b.*\b(5 days?|on[- ]?site daily)\b/.test(desc)) descBonus -= 5;
    const descSkillHits = profileSkillsLower.filter(ps => ps.length > 2 && desc.includes(ps)).length;
    if (descSkillHits >= 3) descBonus += 5;
    if (descSkillHits >= 5) descBonus += 5;
  }

  let score;
  if (goworkScore !== null) {
    score = skillFit * 0.7 + goworkScore * 0.3;
  } else {
    score = skillFit;
  }

  score += descBonus;

  const boosted = isCompanyBoosted(job.company);
  if (boosted) score += 10;

  // Experience-gap penalty: job level vs profile level
  const EXP_ORDER = ['intern', 'junior', 'mid', 'senior', 'lead'];
  const jobRank = EXP_ORDER.indexOf((job.experience || '').toLowerCase());
  const profRank = EXP_ORDER.indexOf((profile.experience || '').toLowerCase());
  let expPenalty = 0;
  if (jobRank >= 0 && profRank >= 0) {
    const gap = jobRank - profRank;
    if (gap === 1) expPenalty = 10;
    else if (gap === 2) expPenalty = 25;
    else if (gap >= 3) expPenalty = 40;
  }
  score -= expPenalty;

  return Math.max(0, Math.min(100, Math.round(score)));
}
