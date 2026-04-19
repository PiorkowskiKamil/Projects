// Build a cv-template/generate.mjs config from a candidate profile + target job.
// Uses Haiku to pick the best roles, keywords, and produce language variants.
//
// Returns a plain JS object matching the schema consumed by cv-template/generate.mjs.

const VALID_ROLE_IDS = [
  'nordea-it-service-desk',
  'databroker',
  'blockchain-automation',
  'memecoin-b2b',
  'trading-education',
  'o2-debt',
  'nhs-covid'
];

const VALID_PROJECT_IDS = ['ai-job-hunter', 'open-mind-property'];
const VALID_ROLE_TYPES = ['engineering', 'support', 'operations', 'qa'];

function slugify(s) {
  return (s || 'job').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40) || 'job';
}

function jobSummary(job) {
  const skills = Array.isArray(job.skills)
    ? job.skills.map(s => typeof s === 'string' ? s : s.name).filter(Boolean).join(', ')
    : '';
  return [
    `Title: ${job.title || ''}`,
    `Company: ${job.company || ''}`,
    `Experience: ${job.experience || ''}`,
    `Work type: ${job.type || ''}`,
    `Skills: ${skills}`,
    job.description ? `\nDescription (truncated):\n${String(job.description).slice(0, 3500)}` : ''
  ].filter(Boolean).join('\n');
}

function profileSummary(profile) {
  const skills = (profile.skills || [])
    .map(s => typeof s === 'string' ? s : s.name)
    .filter(Boolean).join(', ');
  return [
    `Name: ${profile.name || ''}`,
    `Title: ${profile.title || ''}`,
    `Experience level: ${profile.experience || ''}`,
    `Summary: ${profile.summary || ''}`,
    `Skills: ${skills}`
  ].filter(Boolean).join('\n');
}

function shapeSummary(text, maxWordsPerSentence = 35) {
  if (!text) return ['', ''];
  const sentences = String(text).replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s+/).filter(Boolean);
  const cap = (s) => {
    const words = s.split(' ');
    return words.length <= maxWordsPerSentence ? s : words.slice(0, maxWordsPerSentence).join(' ').replace(/[,;]$/, '') + '.';
  };
  const first = cap(sentences[0] || '');
  const second = cap(sentences[1] || sentences[0] || '');
  return [first, second];
}

export async function buildCvConfig(anthropic, profile, job, language = 'en') {
  if (!anthropic) throw new Error('buildCvConfig requires anthropic client');

  const skeleton = {
    job: '<short_job_slug>',
    roleType: '<one of: engineering | support | operations | qa>',
    selectionMode: 'auto',
    threshold: 50,
    minBulletsPerRole: 3,
    maxBulletsPerRole: 5,
    minBulletsPerProject: 3,
    maxBulletsPerProject: 5,
    jdKeywords: ['10-20 lowercase terms from the JD'],
    roles: ['2-5 role IDs from the whitelist below'],
    projects: ['ai-job-hunter and/or open-mind-property'],
    headline: {
      en: 'Role title · Tech1 · Tech2',
      pl: 'Polish translation'
    },
    summary: {
      en: [
        'Sentence 1 — concrete fact about the candidate (max 35 words, under 40).',
        'Sentence 2 — tie to target role (max 35 words, under 40).'
      ],
      pl: [
        'Polish translation of sentence 1.',
        'Polish translation of sentence 2.'
      ]
    },
    skills: {
      en: {
        'Category A (e.g. AI & Tools)': ['3-6 skills'],
        'Category B (e.g. Programming)': ['3-6 skills'],
        'Category C (e.g. Infrastructure)': ['3-6 skills']
      },
      pl: {
        'Polish category A': ['3-6 skills'],
        'Polish category B': ['3-6 skills'],
        'Polish category C': ['3-6 skills']
      }
    }
  };

  const system = `You output strict JSON for a CV tailoring pipeline. Copy the schema below verbatim, FILLING IN every placeholder. NO wrappers, NO extra keys, NO "candidate" or "cv_tailoring" objects — the response's top level IS the config.

SCHEMA (fill in, don't wrap):
${JSON.stringify(skeleton, null, 2)}

Whitelist:
  roles:    ${VALID_ROLE_IDS.join(', ')}
  projects: ${VALID_PROJECT_IDS.join(', ')}
  roleType: ${VALID_ROLE_TYPES.join(', ')}

HARD RULES (preflight will reject violations):
- summary.en and summary.pl MUST each be an array of EXACTLY 2 strings.
- Each summary string MUST be ≤ 35 words.
- skills.en and skills.pl MUST each have ≥ 2 groups, each with 3–6 skills.
- Pick 2–5 role IDs — never all 7, never zero.
- roleType: engineering for dev/ML/AI/data; support for IT-support/helpdesk; operations for management/sales; qa for QA/tester.
- Return ONLY the JSON object. No prose, no markdown, no code fences.`;

  const user = `Candidate:\n${profileSummary(profile)}\n\nTarget job:\n${jobSummary(job)}\n\nLanguage: ${language}\n\nReturn the JSON object.`;

  const msg = await anthropic.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 2500,
    system,
    messages: [{ role: 'user', content: user }]
  });

  const raw = (msg.content?.[0]?.text || '').trim();
  // Strip accidental code fences
  const jsonText = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');

  let cfg;
  try {
    cfg = JSON.parse(jsonText);
  } catch (e) {
    throw new Error(`buildCvConfig: model returned invalid JSON: ${e.message}\n---\n${raw.slice(0, 500)}`);
  }

  // Unwrap if the model nested the real fields under a common key
  for (const wrapper of ['cv_tailoring', 'config', 'data', 'cv']) {
    if (cfg && typeof cfg[wrapper] === 'object' && (cfg[wrapper].roles || cfg[wrapper].summary || cfg[wrapper].skills)) {
      cfg = { ...cfg[wrapper], ...cfg }; // keep top-level fields if any
      delete cfg[wrapper];
      break;
    }
  }
  // Also lift roleIds (alt naming) and candidate.target_role
  if (Array.isArray(cfg.roleIds) && !Array.isArray(cfg.roles)) cfg.roles = cfg.roleIds;
  if (Array.isArray(cfg.projectIds) && !Array.isArray(cfg.projects)) cfg.projects = cfg.projectIds;

  // Validate + normalize
  cfg.job = slugify(cfg.job || `${job.company || 'Company'}_${job.title || 'Role'}`);
  if (!VALID_ROLE_TYPES.includes(cfg.roleType)) cfg.roleType = 'engineering';
  cfg.selectionMode = 'auto';
  cfg.threshold = Number.isFinite(cfg.threshold) ? cfg.threshold : 50;
  cfg.minBulletsPerRole = cfg.minBulletsPerRole || 3;
  cfg.maxBulletsPerRole = cfg.maxBulletsPerRole || 5;
  cfg.minBulletsPerProject = cfg.minBulletsPerProject || 3;
  cfg.maxBulletsPerProject = cfg.maxBulletsPerProject || 5;

  cfg.roles = (Array.isArray(cfg.roles) ? cfg.roles : []).filter(r => VALID_ROLE_IDS.includes(r));
  if (cfg.roles.length === 0) cfg.roles = ['nordea-it-service-desk', 'databroker'];
  cfg.projects = (Array.isArray(cfg.projects) ? cfg.projects : VALID_PROJECT_IDS)
    .filter(p => VALID_PROJECT_IDS.includes(p));
  if (cfg.projects.length === 0) cfg.projects = [...VALID_PROJECT_IDS];

  cfg.jdKeywords = Array.isArray(cfg.jdKeywords)
    ? [...new Set(cfg.jdKeywords.map(k => String(k).toLowerCase().trim()).filter(Boolean))].slice(0, 25)
    : [];

  // Headline — both languages
  cfg.headline = cfg.headline || {};
  if (!cfg.headline.en) cfg.headline.en = profile.title || 'Developer';
  if (!cfg.headline.pl) cfg.headline.pl = cfg.headline.en;

  // Summary — hard enforce: exactly 2 sentences, ≤35 words each
  cfg.summary = cfg.summary || {};
  const reshape = (val, fallbackText) => {
    if (Array.isArray(val) && val.length === 2 && val.every(s => typeof s === 'string' && s.split(/\s+/).length <= 40)) {
      return val;
    }
    if (Array.isArray(val) && val.length >= 1) {
      return shapeSummary(val.join(' '));
    }
    if (typeof val === 'string') return shapeSummary(val);
    return shapeSummary(fallbackText);
  };
  cfg.summary.en = reshape(cfg.summary.en, profile.summary);
  cfg.summary.pl = reshape(cfg.summary.pl, profile.summary);

  // Skills — hard enforce: ≥2 groups with 3-6 items each
  cfg.skills = cfg.skills || {};
  const hasGroups = (s) => s && typeof s === 'object' && Object.keys(s).filter(k => Array.isArray(s[k]) && s[k].length >= 3).length >= 2;
  if (!hasGroups(cfg.skills.en)) {
    const profSkills = (profile.skills || []).map(s => typeof s === 'string' ? s : s.name).filter(Boolean);
    cfg.skills.en = {
      'AI & Tools': profSkills.filter(s => /claude|anthropic|ai|llm|puppeteer|firecrawl|prompt|mcp/i.test(s)).slice(0, 6),
      'Programming': profSkills.filter(s => /javascript|node|express|react|python|sql|php|typescript/i.test(s)).slice(0, 6),
      'Infrastructure': profSkills.filter(s => /aws|docker|git|linux|ci|cd|vps|rest|microsoft|active directory/i.test(s)).slice(0, 6)
    };
    // Guarantee ≥3 each
    for (const key of Object.keys(cfg.skills.en)) {
      if (cfg.skills.en[key].length < 3) cfg.skills.en[key] = profSkills.slice(0, 4);
    }
  }
  if (!hasGroups(cfg.skills.pl)) cfg.skills.pl = cfg.skills.en;

  return cfg;
}
