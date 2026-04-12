// CV template subsystem — prompts, parsers, and HTML renderers
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CV_PROMPT_PATH = join(__dirname, '..', 'CV_Generation.md');
const CL_PROMPT_PATH = join(__dirname, '..', 'CL_Generation.MD');

// ── Prompt loaders (hot-reload on each call) ─────────────────

function loadCVGenerationPrompt() {
  try {
    const raw = readFileSync(CV_PROMPT_PATH, 'utf-8');
    return raw.replace(/^#\s+CLAUDE\.md\s*[—–-].*\n/, '').trim();
  } catch (err) {
    console.warn('[CV] Could not load CV_Generation.md, using inline fallback:', err.message);
    return null;
  }
}

function loadCLGenerationPrompt() {
  try {
    const raw = readFileSync(CL_PROMPT_PATH, 'utf-8');
    return raw.replace(/^#\s+CLAUDE\.md\s*[—–-].*\n/, '').trim();
  } catch (err) {
    console.warn('[CL] Could not load CL_Generation.MD, using inline fallback:', err.message);
    return null;
  }
}

// ── Prompts ──────────────────────────────────────────────────

export const EXPERIENCE_TRANSFORMATION_PROMPT = `CRITICAL — Section ordering for career changers:
If the candidate's EMPLOYMENT is IT support/helpdesk/QA but their PROJECTS show software engineering or AI work:
1. Put SELECTED PROJECTS section BEFORE PROFESSIONAL EXPERIENCE — projects are the real evidence
2. Keep employment section SHORT — max 2 bullets per role, focus on transferable outcomes not duties
3. DO NOT let employment bullets sound like the main selling point — they're context, not the pitch

Project emphasis:
- Each project needs a concrete scale indicator: "7 job boards", "46 properties", "1000+ listings"
- Frame projects as SHIPPED products, not homework: "Built and deployed" not "Created a project"
- Show the full stack: "backend API + frontend dashboard + AI pipeline" not just "built an app"

Employment reframing:
- Convert IT support duties into OUTCOMES: "Resolved 200+ tickets/month" not "Managed tickets"
- Connect helpdesk to engineering: debugging → systematic problem decomposition, user communication → requirements gathering
- If no metrics exist, use team-level impact: "Adopted by team", "Reduced repeat incidents"

Bilingual candidates: mention English + Polish prominently — major differentiator in Warsaw market.`;

export const CV_CORRECTION_PROMPT = `You are a precise CV editor. You will receive a previous CV and a list of specific fixes. Your job is to apply ONLY those fixes and output the corrected CV.

Rules:
- Copy the previous CV exactly, changing ONLY the lines/sections mentioned in the fixes
- Do not rewrite sections that were not flagged
- Do not add new content that was not requested
- Do not remove content that was not flagged for removal
- Preserve the exact structure, ordering, and formatting of the original
- If a fix says to add a keyword, find the most natural place to insert it without rewriting the whole bullet
- If a fix says to rewrite a claim, replace only that specific phrase

Output format: Return the corrected CV in the same format as the original (## A. Role-targeted CV, ## B. Tailoring notes, ## C. Filename suggestion). The tailoring notes should list what was changed.

CRITICAL: Your output must be the previous CV with surgical edits applied. If you regenerate from scratch, you will introduce new errors. Change as little as possible.`;

export const CV_RATER_PROMPT = `You are a blunt, high-standard CV writing evaluator. You assess how well the CV was CRAFTED from the available candidate materials — NOT whether the candidate is qualified for the role. If the candidate lacks experience in an area, that is NOT a writing failure. Only penalize if the CV failed to optimize what IS available.

You detect: generic wording, inflated claims, weak evidence, poor structure, unclear fit signaling, bad seniority calibration, missed ATS keywords, and rule violations.

Focus on: Did the writer pull the best evidence forward? Is the writing concise and outcome-oriented? Are claims calibrated honestly? Are JD keywords covered? Does the CV follow structural rules?

Category definitions:
- relevanceOptimization: Did the CV pull the most relevant experience forward and position it well? Is the best stuff front and center given available materials?
- contentQuality: Is writing evidence-led, concise, outcome-oriented? No fluff, no duty descriptions, no generic wording? Does Summary Line 1 contain a unique, specific detail?
- calibration: Are claims honest? No inflation, no forbidden inferences? Headline matches actual evidence? Watch for "production-grade", "agentic", "senior" without evidence.
- atsCoverage: Are top JD keywords placed naturally across headline/summary/skills/bullets? Check action-oriented terms like "code review", "design review", "best practices" — not just tech stack.
- ruleCompliance: Max 2 bullets per role (count them), each bullet max 15 words (count them), 2-line summary, projects before experience for career changers, 1 page.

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

// ── Prompt builders ──────────────��───────────────────────────

export function buildCVSystemPrompt(language = 'en') {
  const isPL = language === 'pl';
  const formatOverride = isPL
    ? `\n<format_override>\nWAŻNE — Wymagania formatowania wyjścia:\n- Sekcja A (CV): użyj czystego tekstu, NIE markdown. WIELKIE LITERY dla nagłówków sekcji (np. PODSUMOWANIE ZAWODOWE, DOŚWIADCZENIE). Myślniki (-) dla punktów. Brak pogrubień, kursywy, ani nagłówków markdown.\n- Pisz WYŁĄCZNIE po polsku.\n</format_override>`
    : `\n<format_override>\nIMPORTANT — Output formatting requirements:\n- Section A (CV): use plain text, NOT markdown. Use ALL CAPS for section headers (e.g., PROFESSIONAL SUMMARY, WORK EXPERIENCE). Use dashes (-) for bullet points. No bold, italic, or markdown headers.\n- Keep to 1-2 pages of text.\n</format_override>`;

  const prompt = loadCVGenerationPrompt();
  if (prompt) {
    return prompt + formatOverride;
  }

  // Inline fallback if file not found
  return (isPL
    ? 'Jesteś profesjonalnym autorem CV specjalizującym się w branży IT i AI na warszawskim rynku pracy. Pisz WYŁĄCZNIE po polsku.'
    : 'You are a professional CV writer specialising in tech and AI industry CVs for the Warsaw job market.')
    + '\n\nRules:\n- Plain text only — no markdown\n- CAPS for section headers\n- Dashes for bullet points\n- Max 1-2 pages\n- Emphasize matching skills first\n- Quantify achievements where possible\n- Do not fabricate experience\n\n' + EXPERIENCE_TRANSFORMATION_PROMPT;
}

export function buildCLSystemPrompt(language = 'en') {
  const isPL = language === 'pl';
  const formatOverride = isPL
    ? `\n<format_override>\nWAŻNE — Wymagania formatowania wyjścia:\n- Użyj nagłówków markdown ## A., ## B., ## C. do rozdzielenia sekcji.\n- Treść listu motywacyjnego: czysty tekst, bez markdown.\n- Pisz WYŁĄCZNIE po polsku.\n</format_override>`
    : `\n<format_override>\nIMPORTANT — Output formatting requirements:\n- Use markdown headers ## A., ## B., ## C. to separate sections.\n- Cover letter body: plain text only, no markdown.\n</format_override>`;

  const prompt = loadCLGenerationPrompt();
  if (prompt) {
    return prompt + formatOverride + '\n\n' + EXPERIENCE_TRANSFORMATION_PROMPT;
  }

  // Inline fallback if file not found
  return (isPL
    ? 'Jesteś doradcą kariery piszącym listy motywacyjne dla specjalistów IT na warszawskim rynku pracy.\nPisz WYŁĄCZNIE po polsku.\n\nZasady:\n- 3-4 akapity maksymalnie\n- Zacznij od "Szanowni Państwo z [Firma]"\n- NIE używaj ogólnikowych fraz typu "Zwracam się z uprzejmą prośbą"\n- Odwołuj się do konkretnych umiejętności z oferty\n- Tylko czysty tekst, bez formatowania markdown'
    : 'You are a career advisor writing cover letters for tech professionals in the Warsaw job market.\n\nRules:\n- Write 3-4 paragraphs maximum\n- Address "Dear Hiring Team at [Company]"\n- Do NOT use generic filler phrases like "I am writing to express my interest"\n- Reference specific skills from the job listing that match the candidate\n- Output plain text only, no markdown formatting')
    + '\n\n' + EXPERIENCE_TRANSFORMATION_PROMPT;
}

// ── Parsers ─────────────────────────────────────────────────��

export function parseCVOutput(text) {
  const sectionA = text.match(/##\s*A\.?\s*Role-targeted CV\s*\n([\s\S]*?)(?=##\s*B\.?\s*Tailoring notes|$)/i);
  const sectionB = text.match(/##\s*B\.?\s*Tailoring notes\s*\n([\s\S]*?)(?=##\s*C\.?\s*Filename suggestion|$)/i);
  const sectionC = text.match(/##\s*C\.?\s*Filename suggestion\s*\n([\s\S]*?)$/i);

  const cvText = (sectionA ? sectionA[1] : text).trim();
  const tailoringNotes = sectionB ? sectionB[1].trim() : null;
  const filenameSuggestion = sectionC ? sectionC[1].trim().replace(/[`\n]/g, '') : null;

  return { cvText, tailoringNotes, filenameSuggestion };
}

export function parseCLOutput(text) {
  const sectionA = text.match(/##\s*A\.?\s*Tailored Cover Letter\s*\n([\s\S]*?)(?=##\s*B\.?\s*Tailoring Notes|$)/i);
  const sectionB = text.match(/##\s*B\.?\s*Tailoring Notes\s*\n([\s\S]*?)(?=##\s*C\.?\s*Filename Suggestion|$)/i);
  const sectionC = text.match(/##\s*C\.?\s*Filename Suggestion\s*\n([\s\S]*?)$/i);

  const coverLetter = (sectionA ? sectionA[1] : text).trim();
  const tailoringNotes = sectionB ? sectionB[1].trim() : null;
  const filenameSuggestion = sectionC ? sectionC[1].trim().replace(/[`\n]/g, '') : null;

  return { coverLetter, tailoringNotes, filenameSuggestion };
}

export function parseRating(text) {
  // Try JSON parsing first (new structured format)
  try {
    // Robust JSON extraction: find first { and last } to handle prose wrappers and code fences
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

// ── CV text → HTML rendering ──────��──────────────────────────

export function parseCVText(cvText, profileName) {
  const lines = cvText.split('\n');
  const sections = [];
  let current = { title: '', items: [] };
  const nameNorm = (profileName || '').toLowerCase().trim();

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    // Skip separator lines (----, ====, ____)
    if (/^[-=_·.]{4,}$/.test(trimmed)) continue;
    // Skip lines that are just the candidate's name (template already renders it)
    if (nameNorm && trimmed.toLowerCase() === nameNorm) continue;
    // Skip bracket-only placeholder lines like [Formal education details if applicable]
    if (/^\[.*\]$/.test(trimmed)) continue;
    // Skip contact-like lines that repeat profile info (email, phone patterns)
    if (/^\[?(email|phone|linkedin|github)/i.test(trimmed)) continue;
    // ALL CAPS = section header
    if (trimmed === trimmed.toUpperCase() && trimmed.length > 2 && /^[A-ZŻŹĆĄŚĘŁÓŃ\s&/]+$/.test(trimmed)) {
      if (current.title || current.items.length) sections.push(current);
      current = { title: trimmed, items: [] };
    }
    // Bullet point
    else if (/^[-–•]\s/.test(trimmed)) {
      current.items.push({ type: 'bullet', text: trimmed.replace(/^[-–���]\s*/, '') });
    }
    // Regular text
    else {
      current.items.push({ type: 'text', text: trimmed });
    }
  }
  if (current.title || current.items.length) sections.push(current);
  return sections;
}

export function esc_html(s) { return (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

function renderSectionItems(items) {
  let html = '';
  let inList = false;
  for (const item of items) {
    if (item.type === 'bullet') {
      if (!inList) { html += '<ul>'; inList = true; }
      html += `<li>${esc_html(item.text)}</li>`;
    } else {
      if (inList) { html += '</ul>'; inList = false; }
      html += `<p>${esc_html(item.text)}</p>`;
    }
  }
  if (inList) html += '</ul>';
  return html;
}

function parseExperienceEntries(items) {
  const entries = [];
  let current = null;
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item.type === 'text') {
      const isDate = /\d{4}/.test(item.text) && item.text.length < 40;
      if (current && isDate && !current.dates) {
        current.dates = item.text;
      } else if (!isDate) {
        if (current) entries.push(current);
        const dashIdx = item.text.indexOf(' — ');
        const emIdx = item.text.indexOf(' – ');
        const sepIdx = dashIdx !== -1 ? dashIdx : emIdx;
        if (sepIdx !== -1) {
          const parts = item.text.split(item.text[sepIdx + 1] === '—' || item.text[sepIdx + 1] === '\u2014' ? ' — ' : ' \u2013 ');
          const role = parts[0].trim();
          const companyPart = parts.slice(1).join(' — ').trim();
          const commaIdx = companyPart.lastIndexOf(', ');
          const company = commaIdx !== -1 && companyPart.split(', ').length > 1 ? companyPart.substring(0, commaIdx) : companyPart;
          current = { title: role, company, dates: '', bullets: [] };
        } else {
          current = { title: item.text, company: '', dates: '', bullets: [] };
        }
      }
    } else if (item.type === 'bullet' && current) {
      current.bullets.push(item.text);
    }
  }
  if (current) entries.push(current);
  return entries;
}

function parseProjectEntries(items) {
  const entries = [];
  let current = null;
  for (const item of items) {
    if (item.type === 'text') {
      if (current) entries.push(current);
      const bracketMatch = item.text.match(/^(.+?)\s*\[(.+?)\]\s*$/);
      if (bracketMatch) {
        current = { name: bracketMatch[1].trim(), techStack: bracketMatch[2].trim(), bullets: [] };
      } else {
        current = { name: item.text, techStack: '', bullets: [] };
      }
    } else if (item.type === 'bullet' && current) {
      current.bullets.push(item.text);
    }
  }
  if (current) entries.push(current);
  return entries;
}

function categorizeSkills(skills) {
  if (!skills || !skills.length) return [];
  const aiKeywords = ['claude', 'gpt', 'openai', 'anthropic', 'langchain', 'autogpt', 'n8n', 'make', 'huggingface', 'llm', 'rag', 'prompt', 'ai', 'ml', 'tensorflow', 'pytorch', 'crewai', 'copilot'];
  const webKeywords = ['react', 'vue', 'angular', 'html', 'css', 'javascript', 'typescript', 'node', 'express', 'next', 'svelte', 'tailwind', 'bootstrap'];
  const dataKeywords = ['python', 'sql', 'pandas', 'numpy', 'excel', 'tableau', 'power bi', 'r ', 'spark', 'kafka', 'dbt', 'airflow'];
  const devopsKeywords = ['docker', 'kubernetes', 'aws', 'azure', 'gcp', 'ci/cd', 'git', 'linux', 'nginx', 'terraform', 'ansible'];
  const aiGroup = [], webGroup = [], dataGroup = [], devopsGroup = [], otherGroup = [];
  for (const sk of skills) {
    const name = (typeof sk === 'string' ? sk : sk.name).toLowerCase();
    if (aiKeywords.some(k => name.includes(k))) aiGroup.push(sk);
    else if (dataKeywords.some(k => name.includes(k))) dataGroup.push(sk);
    else if (webKeywords.some(k => name.includes(k))) webGroup.push(sk);
    else if (devopsKeywords.some(k => name.includes(k))) devopsGroup.push(sk);
    else otherGroup.push(sk);
  }
  const result = [];
  if (aiGroup.length) result.push({ category: 'AI & Automation', skills: aiGroup });
  if (webGroup.length) result.push({ category: 'Web & Frontend', skills: webGroup });
  if (dataGroup.length) result.push({ category: 'Data & Programming', skills: dataGroup });
  if (devopsGroup.length) result.push({ category: 'DevOps & Cloud', skills: devopsGroup });
  if (otherGroup.length) result.push({ category: 'Other', skills: otherGroup });
  return result;
}

function renderLangDots(level) {
  const lvlMap = { native: 5, fluent: 5, intermediate: 3, conversational: 3, basic: 2, elementary: 1 };
  const filled = lvlMap[(level || '').toLowerCase()] || 2;
  return Array.from({ length: 5 }, (_, i) =>
    `<span style="display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:2px;background:${i < filled ? '#8B7355' : '#d1d5db'};"></span>`
  ).join('');
}

function renderCV(sections, profile) {
  const BROWN = '#8B7355';
  const SIDEBAR_BG = '#f5ede0';

  const name = esc_html(profile?.name || 'Candidate');
  const titleText = esc_html(profile?.title || '');
  const photo = profile?.photo || null;
  const initials = (profile?.name || 'CV').split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase();
  const languages = profile?.languages || [];

  const sidebarKeywords = ['about', 'o mnie', 'podsumow', 'summary', 'profile',
    'education', 'wykształcen', 'language', 'język', 'additional skill', 'dodatkow', 'umiej'];
  const certKeywords = ['certif', 'certyfikat', 'course', 'kurs', 'szkoleni'];
  const expKeywords = ['experience', 'doświadcz'];
  const projKeywords = ['project', 'projekt'];

  const sidebarSections = [];
  const certSections = [];
  const expSections = [];
  const projSections = [];
  const mainOtherSections = [];

  for (const s of sections) {
    const tl = (s.title || '').toLowerCase();
    if (s.title && sidebarKeywords.some(k => tl.includes(k))) {
      sidebarSections.push(s);
    } else if (s.title && certKeywords.some(k => tl.includes(k))) {
      certSections.push(s);
    } else if (s.title && expKeywords.some(k => tl.includes(k))) {
      expSections.push(s);
    } else if (s.title && projKeywords.some(k => tl.includes(k))) {
      projSections.push(s);
    } else {
      mainOtherSections.push(s);
    }
  }

  const expSection = expSections[0] || null;
  const projSection = projSections[0] || null;
  const summarySection = sidebarSections.find(s => /about|o mnie|podsumow|summary|profile/i.test(s.title || ''));
  const eduSections = sidebarSections.filter(s => /education|wykształcen/i.test(s.title || ''));
  const langSections = sidebarSections.filter(s => /language|język/i.test(s.title || ''));
  const addSkillSections = sidebarSections.filter(s => /additional|dodatkow|umiej/i.test(s.title || ''));

  const expEntries = expSection ? parseExperienceEntries(expSection.items) : [];
  const projEntries = projSection ? parseProjectEntries(projSection.items) : (profile?.projects || []).map(p => ({
    name: typeof p === 'string' ? p : (p.name || p.title || ''),
    techStack: typeof p === 'object' ? (p.tech || p.stack || '') : '',
    bullets: typeof p === 'object' && p.description ? [p.description] : [],
  }));

  const pill = (text) => '<div class="sec-pill">' + esc_html(text) + '</div>';

  const expHtml = expEntries.map(e =>
    '<div class="exp-entry">' +
    '<div class="exp-company">' + esc_html(e.company) + '</div>' +
    '<div class="exp-role">' + esc_html(e.title) + '</div>' +
    '<div class="exp-dates">' + esc_html(e.dates) + '</div>' +
    (e.bullets.length ? '<ul>' + e.bullets.map(b => '<li>' + esc_html(b) + '</li>').join('') + '</ul>' : '') +
    '</div>'
  ).join('');

  // Prominent project cards — up to 6 in a 3-column grid
  const projHtml = projEntries.length
    ? pill(projSection ? projSection.title : 'Selected Projects') +
      '<div class="proj-grid">' +
      projEntries.slice(0, 6).map(p =>
        '<div class="proj-card">' +
        '<div class="proj-name">' + esc_html(p.name) + '</div>' +
        (p.techStack ? '<div class="proj-tech">' + esc_html(p.techStack) + '</div>' : '') +
        (p.bullets.length ? '<div class="proj-desc">' + esc_html(p.bullets[0]) + '</div>' : '') +
        '</div>'
      ).join('') +
      '</div>'
    : '';

  const certHtml = certSections.map(s => {
    const items = s.items.map(i => '<div class="cert-item">' + esc_html(i.text) + '</div>').join('');
    return pill(s.title) + '<div class="cert-grid">' + items + '</div>';
  }).join('');

  const mainOtherHtml = mainOtherSections.map(s => {
    if (!s.title) return renderSectionItems(s.items);
    return pill(s.title) + renderSectionItems(s.items);
  }).join('');

  const summaryHtml = summarySection
    ? pill(summarySection.title) + '<p class="sb-summary">' +
      summarySection.items.filter(i => i.type === 'text').map(i => esc_html(i.text)).join(' ') + '</p>'
    : '';

  const contactHtml = pill('Kontakt') +
    '<div class="sb-contact">' +
    (profile && profile.phone ? '<div>&#9742; ' + esc_html(profile.phone) + '</div>' : '') +
    (profile && profile.email ? '<div>&#9993; ' + esc_html(profile.email) + '</div>' : '') +
    '<div>&#128205; ' + esc_html((profile && profile.location) || 'Warsaw, Poland') + '</div>' +
    '</div>';

  const eduHtml = eduSections.map(s =>
    pill(s.title) + s.items.map(i =>
      i.type === 'bullet'
        ? '<p class="sb-bullet">&#8226; ' + esc_html(i.text) + '</p>'
        : '<p class="sb-text">' + esc_html(i.text) + '</p>'
    ).join('')
  ).join('');

  const langHtml = languages.length
    ? pill('Języki') + '<ul class="sb-list">' + languages.map(l =>
        '<li>' + esc_html(l.language) + (l.level ? ' – ' + esc_html(l.level) : '') + '</li>'
      ).join('') + '</ul>'
    : langSections.map(s =>
        pill(s.title) + s.items.map(i => '<p class="sb-text">' + esc_html(i.text) + '</p>').join('')
      ).join('');

  const addSkillHtml = addSkillSections.map(s =>
    pill(s.title) + s.items.map(i =>
      i.type === 'bullet'
        ? '<p class="sb-bullet">&#8226; ' + esc_html(i.text) + '</p>'
        : '<p class="sb-text">' + esc_html(i.text) + '</p>'
    ).join('')
  ).join('');

  const photoEl = photo
    ? '<img class="sb-photo" src="' + photo + '" alt="">'
    : '<div class="sb-photo-ph"><span class="sb-initials">' + esc_html(initials) + '</span></div>';

  return `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { height: 100%; }
  body { font-family: 'Segoe UI', 'Helvetica Neue', Arial, sans-serif; font-size: 9.5pt;
         line-height: 1.45; color: #2a1f0e; display: flex; flex-direction: column; height: 100%; }
  .layout { display: flex; flex: 1; }
  .sidebar { width: 35%; background: ${SIDEBAR_BG}; padding: 18px 14px 14px; display: flex; flex-direction: column; }
  .sb-photo-wrap { display: flex; justify-content: center; margin-bottom: 14px; }
  .sb-photo { width: 120px; height: 120px; border-radius: 50%; object-fit: cover; border: 3px solid ${BROWN}; }
  .sb-photo-ph { width: 120px; height: 120px; border-radius: 50%; background: ${BROWN};
                 display: flex; align-items: center; justify-content: center; }
  .sb-initials { color: #fff; font-size: 28pt; font-weight: 700; letter-spacing: 1px; }
  .sb-summary { font-size: 8.5pt; color: #3a2a10; line-height: 1.55; margin: 4px 0 8px; }
  .sb-contact { font-size: 8pt; color: #3a2a10; line-height: 2; margin: 4px 0 8px; }
  .sb-text { font-size: 8pt; color: #3a2a10; margin: 1px 0; }
  .sb-bullet { font-size: 8pt; color: #3a2a10; margin: 1px 0; }
  .sb-list { list-style: none; padding: 0; margin: 4px 0 8px; }
  .sb-list li { font-size: 8pt; color: #3a2a10; padding: 1px 0; }
  .sb-list li::before { content: '\u2022 '; color: ${BROWN}; }
  .main { flex: 1; background: #fff; padding: 18px 18px 14px; min-width: 0; }
  .main-name { font-size: 22pt; font-weight: 900; color: ${BROWN}; text-transform: uppercase;
               letter-spacing: 1px; line-height: 1.05; margin-bottom: 2px; }
  .main-title { font-size: 9.5pt; color: #6b5030; letter-spacing: 0.8px; margin-bottom: 12px; }
  .exp-entry { margin-bottom: 8px; padding-bottom: 8px; border-bottom: 1px solid #e8ddd0; page-break-inside: avoid; }
  .exp-entry:last-child { border-bottom: none; }
  .exp-company { font-size: 9.5pt; font-weight: 700; color: #2a1f0e; }
  .exp-role { font-size: 9pt; color: #6b5030; font-style: italic; margin-top: 1px; }
  .exp-dates { font-size: 8pt; color: #999; margin-top: 1px; margin-bottom: 3px; }
  ul { margin: 2px 0; padding-left: 14px; }
  li { margin: 1px 0; font-size: 8.5pt; }
  li::marker { color: ${BROWN}; }
  p { margin: 1px 0; font-size: 9pt; }
  .proj-grid { display: flex; flex-wrap: wrap; gap: 6px; margin: 5px 0 10px; }
  .proj-card { flex: 1 1 calc(33.3% - 4px); min-width: 110px; background: ${SIDEBAR_BG};
               border: 1px solid #d4c0a0; border-left: 3px solid ${BROWN};
               border-radius: 3px; padding: 7px 9px; }
  .proj-name { font-size: 8.5pt; font-weight: 700; color: #2a1f0e; margin-bottom: 2px; }
  .proj-tech { font-size: 7pt; color: ${BROWN}; font-style: italic; margin-bottom: 2px; }
  .proj-desc { font-size: 7.5pt; color: #555; line-height: 1.4; }
  .cert-grid { display: flex; flex-wrap: wrap; gap: 3px 10px; margin: 4px 0 8px; }
  .cert-item { font-size: 8pt; color: #3a2a10; flex: 1 1 calc(50% - 5px); min-width: 120px; }
  .cert-item::before { content: '\u2022 '; color: ${BROWN}; }
  .sec-pill { display: inline-block; background: ${BROWN}; color: #fff; font-size: 7.5pt;
              font-weight: 700; letter-spacing: 0.8px; text-transform: uppercase;
              padding: 3px 14px; border-radius: 20px; margin: 8px 0 5px; }
</style></head><body>
  <div class="layout">
    <div class="sidebar">
      <div class="sb-photo-wrap">${photoEl}</div>
      ${summaryHtml}
      ${contactHtml}
      ${eduHtml}
      ${langHtml}
      ${addSkillHtml}
    </div>
    <div class="main">
      <div class="main-name">${name}</div>
      ${titleText ? '<div class="main-title">' + titleText + '</div>' : ''}
      ${expEntries.length ? pill(expSection.title || 'Experience') + expHtml : ''}
      ${projHtml}
      ${certHtml}
      ${mainOtherHtml}
    </div>
  </div>
</body></html>`;
}

export function cvTextToHtml(cvText, profile, _template) {
  const sections = parseCVText(cvText, profile?.name);
  return renderCV(sections, profile);
}
