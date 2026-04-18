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
  const lvlMap = { native: 5, 'native speaker': 5, fluent: 5, c2: 5, c1: 4, b2: 3, b1: 2, intermediate: 3, conversational: 3, a2: 2, basic: 2, a1: 1, elementary: 1 };
  const filled = lvlMap[(level || '').toLowerCase()] || 2;
  return Array.from({ length: 5 }, (_, i) =>
    `<span style="display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:2px;background:${i < filled ? '#4ecdc4' : '#3a3a5a'};"></span>`
  ).join('');
}

function renderCV(sections, profile) {
  const fullName = profile?.name || profile?.fullName || 'Candidate';
  const name = esc_html(fullName);
  const titleText = esc_html(profile?.title || '');
  const photo = profile?.photo || null;
  const initials = fullName.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase();
  const languages = profile?.languages || [];

  const sidebarKeywords = ['about', 'o mnie', 'podsumow', 'summary', 'profile',
    'education', 'edukacja', 'wykształcen', 'wyksztalcen', 'language', 'język', 'jezyk', 'additional skill', 'dodatkow'];
  const certKeywords = ['certif', 'certyfikat', 'course', 'kurs', 'szkoleni'];
  const expKeywords = ['experience', 'doświadcz', 'doswiadcz'];
  const projKeywords = ['project', 'projekt', 'wybrane'];

  const sidebarSections = [];
  const certSections = [];
  const expSections = [];
  const projSections = [];
  const mainOtherSections = [];

  const skillKeywords = ['skill', 'umiej', 'kompet'];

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
    } else if (s.title && skillKeywords.some(k => tl.includes(k))) {
      // Skills handled separately as tags — don't put in mainOther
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

  const secHeader = (text) => '<div class="sec-header">' + esc_html(text) + '</div>';
  const sbSecTitle = (text) => '<div class="sb-sec-title">' + esc_html(text) + '</div>';

  const expHtml = expEntries.map(e =>
    '<div class="exp-entry">' +
    '<div class="exp-header"><div class="exp-company">' + esc_html(e.company) + '</div>' +
    '<div class="exp-dates">' + esc_html(e.dates) + '</div></div>' +
    '<div class="exp-role">' + esc_html(e.title) + '</div>' +
    (e.bullets.length ? '<ul>' + e.bullets.map(b => '<li>' + esc_html(b) + '</li>').join('') + '</ul>' : '') +
    '</div>'
  ).join('');

  // Prominent project cards — up to 6 in a 3-column grid
  const projHtml = projEntries.length
    ? secHeader(projSection ? projSection.title : 'Selected Projects') +
      '<div class="proj-grid">' +
      projEntries.slice(0, 6).map(p =>
        '<div class="proj-card">' +
        '<div class="proj-name">' + esc_html(p.name) + '</div>' +
        (p.techStack ? '<div class="proj-tech">' + esc_html(p.techStack) + '</div>' : '') +
        (p.bullets.length ? p.bullets.map(b => '<div class="proj-desc">' + esc_html(b) + '</div>').join('') : '') +
        '</div>'
      ).join('') +
      '</div>'
    : '';

  const certHtml = certSections.map(s => {
    const items = s.items.map(i => '<div class="cert-item">' + esc_html(i.text) + '</div>').join('');
    return secHeader(s.title) + '<div class="cert-grid">' + items + '</div>';
  }).join('');

  const mainOtherHtml = mainOtherSections.map(s => {
    if (!s.title) return renderSectionItems(s.items);
    return secHeader(s.title) + renderSectionItems(s.items);
  }).join('');

  const summaryHtml = summarySection
    ? sbSecTitle(summarySection.title) + '<p class="sb-summary">' +
      summarySection.items.filter(i => i.type === 'text').map(i => esc_html(i.text)).join(' ') + '</p>'
    : '';

  const contactHtml = sbSecTitle('Contact') +
    '<div class="sb-contact">' +
    (profile && profile.phone ? '<div>&#9742; ' + esc_html(profile.phone) + '</div>' : '') +
    (profile && profile.email ? '<div>&#9993; ' + esc_html(profile.email) + '</div>' : '') +
    '<div>&#128205; ' + esc_html((profile && profile.location) || 'Warsaw, Poland') + '</div>' +
    '</div>';

  const eduHtml = eduSections.map(s =>
    sbSecTitle(s.title) + s.items.map(i =>
      i.type === 'bullet'
        ? '<p class="sb-bullet">&#8226; ' + esc_html(i.text) + '</p>'
        : '<p class="sb-text">' + esc_html(i.text) + '</p>'
    ).join('')
  ).join('');

  // Parse languages from profile OR from text sections (e.g. "English (C1), Polish (native)")
  let parsedLangs = languages.length ? languages : [];
  if (!parsedLangs.length && langSections.length) {
    const langText = langSections.flatMap(s => s.items.map(i => i.text)).join(', ');
    const langPattern = /([A-Za-zÀ-ž]+)\s*\(([^)]+)\)/g;
    let m;
    while ((m = langPattern.exec(langText)) !== null) {
      parsedLangs.push({ language: m[1], level: m[2] });
    }
  }

  const langHtml = parsedLangs.length
    ? sbSecTitle(langSections[0]?.title || 'Languages') + '<ul class="sb-list">' + parsedLangs.map(l =>
        '<li><span>' + esc_html(l.language) + '</span><span class="lang-dots">' + renderLangDots(l.level) + '</span></li>'
      ).join('') + '</ul>'
    : langSections.map(s =>
        sbSecTitle(s.title) + s.items.map(i => '<p class="sb-text">' + esc_html(i.text) + '</p>').join('')
      ).join('');

  const addSkillHtml = addSkillSections.map(s =>
    sbSecTitle(s.title) + s.items.map(i =>
      i.type === 'bullet'
        ? '<p class="sb-bullet">&#8226; ' + esc_html(i.text) + '</p>'
        : '<p class="sb-text">' + esc_html(i.text) + '</p>'
    ).join('')
  ).join('');

  const photoEl = photo
    ? '<img class="sb-photo" src="' + photo + '" alt="">'
    : '<div class="sb-photo-ph"><span class="sb-initials">' + esc_html(initials) + '</span></div>';

  // Skills as compact sidebar tags
  const skillsSection = sections.find(s => /skill|umiej|kompet/i.test(s.title || ''));
  const skillItems = skillsSection ? skillsSection.items.filter(i => i.type === 'text' || i.type === 'bullet') : [];
  const skillNames = skillItems.length
    ? skillItems.flatMap(i => i.text.split(/,\s*/)).map(s => s.trim()).filter(Boolean)
    : (profile?.skills || []).map(s => typeof s === 'string' ? s : s.name);

  // Group skills by category — detect "Category: skill1, skill2" pattern per line
  const skillLines = skillItems.map(i => i.text.trim()).filter(Boolean);
  let skillTagsHtml = '';
  if (skillLines.length) {
    skillTagsHtml = sbSecTitle(skillsSection?.title || 'Skills');
    for (const line of skillLines) {
      const colonIdx = line.indexOf(':');
      if (colonIdx > 0 && colonIdx < 40) {
        const catName = line.slice(0, colonIdx).trim();
        const rest = line.slice(colonIdx + 1).trim();
        const tags = rest.split(/,\s*/).map(s => s.trim()).filter(Boolean);
        skillTagsHtml += '<div class="sb-skill-cat">' + esc_html(catName) + '</div>';
        skillTagsHtml += '<div class="sb-skill-tags">' + tags.map(s => '<span class="sb-skill-tag">' + esc_html(s) + '</span>').join('') + '</div>';
      } else {
        const tags = line.split(/,\s*/).map(s => s.trim()).filter(Boolean);
        skillTagsHtml += '<div class="sb-skill-tags">' + tags.map(s => '<span class="sb-skill-tag">' + esc_html(s) + '</span>').join('') + '</div>';
      }
    }
  } else if (skillNames.length) {
    skillTagsHtml = sbSecTitle(skillsSection?.title || 'Skills') +
      '<div class="sb-skill-tags">' + skillNames.map(s => '<span class="sb-skill-tag">' + esc_html(s) + '</span>').join('') + '</div>';
  }

  return `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>
  @page { margin: 0; size: A4; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html { height: 100%; margin: 0; padding: 0; }
  body { font-family: 'Inter', 'Segoe UI', 'Helvetica Neue', Arial, sans-serif; font-size: 10pt;
         line-height: 1.55; color: #1a1a2e; margin: 0; padding: 0; min-height: 100vh; display: flex; flex-direction: column; }
  .accent-bar { height: 4px; background: linear-gradient(90deg, #4ecdc4 0%, #44b8b0 60%, #1a1a2e 100%); flex-shrink: 0; }
  .layout { display: flex; flex: 1; min-height: calc(100vh - 4px); }

  /* ── Sidebar ─────────────────────────────── */
  .sidebar { width: 28%; background: #1a1a2e; padding: 24px 16px 24px; display: flex; flex-direction: column;
             color: #e0e0e8; border-right: 3px solid #4ecdc4; }
  .sb-content { flex: 1; display: flex; flex-direction: column; }
  .sb-spacer { flex: 1; }
  .sb-identity { text-align: center; margin-bottom: 18px; padding-bottom: 16px; border-bottom: 1px solid #2d2d4a; }
  .sb-photo-wrap { display: flex; justify-content: center; margin-bottom: 12px; }
  .sb-photo { width: 80px; height: 80px; border-radius: 50%; object-fit: cover; border: 2.5px solid #4ecdc4; }
  .sb-photo-ph { width: 80px; height: 80px; border-radius: 50%; background: linear-gradient(135deg, #4ecdc4, #44b8b0);
                 display: flex; align-items: center; justify-content: center;
                 box-shadow: 0 2px 8px rgba(78,205,196,0.25); }
  .sb-initials { color: #1a1a2e; font-size: 20pt; font-weight: 700; letter-spacing: 1px; }
  .sb-name { font-size: 14pt; font-weight: 800; color: #fff; letter-spacing: 0.3px; line-height: 1.2; margin-bottom: 4px; }
  .sb-title { font-size: 8pt; color: #4ecdc4; font-weight: 600; letter-spacing: 0.8px; text-transform: uppercase; }
  .sb-sec-title { font-size: 7pt; font-weight: 700; letter-spacing: 2px; text-transform: uppercase;
                  color: #4ecdc4; margin: 18px 0 8px; padding-bottom: 4px; border-bottom: 1px solid #2d2d4a; }
  .sb-summary { font-size: 8pt; color: #b8b8cc; line-height: 1.7; margin: 6px 0 8px; }
  .sb-contact { font-size: 7.5pt; color: #b8b8cc; line-height: 1.5; margin: 6px 0 6px; }
  .sb-contact div { display: flex; align-items: center; gap: 7px; padding: 3px 0; }
  .sb-contact .icon { color: #4ecdc4; font-size: 9pt; width: 14px; text-align: center; flex-shrink: 0; }
  .sb-text { font-size: 8pt; color: #b8b8cc; margin: 4px 0; line-height: 1.6; }
  .sb-bullet { font-size: 8pt; color: #b8b8cc; margin: 3px 0; }
  .sb-list { list-style: none; padding: 0; margin: 6px 0 6px; }
  .sb-list li { font-size: 8pt; color: #b8b8cc; padding: 4px 0; display: flex; justify-content: space-between; align-items: center; }
  .lang-dots { display: flex; gap: 3px; }
  .sb-skill-cat { font-size: 7pt; font-weight: 700; color: #4ecdc4; text-transform: uppercase; letter-spacing: 0.5px; margin: 10px 0 4px; }
  .sb-skill-tags { display: flex; flex-wrap: wrap; gap: 5px; margin: 4px 0 8px; }
  .sb-skill-tag { display: inline-block; background: rgba(78,205,196,0.08); color: #c8c8d8; font-size: 7pt; font-weight: 500;
                  padding: 3px 9px; border-radius: 3px; border: 1px solid #3a3a5a; white-space: nowrap; }

  /* ── Main ─────────────────────────────── */
  .main { flex: 1; background: #fff; padding: 24px 28px 24px; min-width: 0;
          display: flex; flex-direction: column; }
  .main-content { flex: 1; display: flex; flex-direction: column; }
  .sec-header { font-size: 9pt; font-weight: 700; letter-spacing: 1.5px; text-transform: uppercase;
                color: #1a1a2e; margin: 20px 0 12px; padding-bottom: 5px; border-bottom: 2px solid #4ecdc4; }
  .sec-header:first-child { margin-top: 0; }

  /* Experience */
  .exp-entry { margin-bottom: 14px; padding-bottom: 12px; border-bottom: 1px solid #eee; page-break-inside: avoid; }
  .exp-entry:last-child { border-bottom: none; margin-bottom: 8px; }
  .exp-header { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 2px; }
  .exp-company { font-size: 10.5pt; font-weight: 700; color: #1a1a2e; }
  .exp-dates { font-size: 7.5pt; color: #999; font-weight: 500; white-space: nowrap; }
  .exp-role { font-size: 9pt; color: #4ecdc4; font-weight: 600; margin-top: 2px; margin-bottom: 4px; }
  ul { margin: 5px 0 4px; padding-left: 15px; }
  li { margin: 2.5px 0; font-size: 8.5pt; color: #444; line-height: 1.6; }
  li::marker { color: #4ecdc4; }
  p { margin: 2px 0; font-size: 8.5pt; }

  /* Projects */
  .proj-grid { display: flex; flex-wrap: wrap; gap: 10px; margin: 12px 0 14px; }
  .proj-card { flex: 1 1 calc(50% - 5px); min-width: 140px; background: #f8f9fb;
               border-left: 3px solid #4ecdc4; border-radius: 4px; padding: 12px 14px;
               box-shadow: 0 1px 3px rgba(0,0,0,0.04); }
  .proj-name { font-size: 9pt; font-weight: 700; color: #1a1a2e; margin-bottom: 3px; }
  .proj-tech { font-size: 7pt; color: #4ecdc4; font-weight: 600; letter-spacing: 0.3px; margin-bottom: 5px; }
  .proj-desc { font-size: 7.5pt; color: #666; line-height: 1.6; margin-bottom: 3px; }

  /* Certs */
  .cert-grid { display: flex; flex-wrap: wrap; gap: 4px 12px; margin: 6px 0 10px; }
  .cert-item { font-size: 8pt; color: #444; flex: 1 1 calc(50% - 6px); min-width: 120px; }
  .cert-item::before { content: '\\2022 '; color: #4ecdc4; }
</style></head><body>
  <div class="accent-bar"></div>
  <div class="layout">
    <div class="sidebar">
      <div class="sb-content">
        <div class="sb-identity">
          <div class="sb-photo-wrap">${photoEl}</div>
          <div class="sb-name">${name}</div>
          ${titleText ? '<div class="sb-title">' + titleText + '</div>' : ''}
        </div>
        ${summaryHtml}
        ${contactHtml}
        ${skillTagsHtml}
        <div class="sb-spacer"></div>
        ${eduHtml}
        ${langHtml}
        ${addSkillHtml}
      </div>
    </div>
    <div class="main">
      <div class="main-content">
        ${expEntries.length ? secHeader(expSection.title || 'Experience') + expHtml : ''}
        ${projHtml}
        ${certHtml}
        ${mainOtherHtml}
      </div>
    </div>
  </div>
</body></html>`;
}

export function cvTextToHtml(cvText, profile, _template) {
  const sections = parseCVText(cvText, profile?.name);
  return renderCV(sections, profile);
}

// ── Cover Letter HTML Renderer ─────────────────────────────────

/**
 * Render a plain-text cover letter into a branded HTML document matching the CV design.
 * @param {string} clText - Plain text cover letter (paragraphs separated by blank lines)
 * @param {object} profile - Candidate profile { name/fullName, email, phone, location, title }
 * @param {object} job - Job info { title, company }
 */
export function coverLetterToHtml(clText, profile = {}, job = {}) {
  const fullName = profile?.name || profile?.fullName || 'Candidate';
  const nameEsc = esc_html(fullName);
  const initials = fullName.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase();
  const email = esc_html(profile?.email || '');
  const phone = esc_html(profile?.phone || '');
  const location = esc_html(profile?.location || 'Warsaw, Poland');
  const titleText = esc_html(profile?.title || '');

  const jobTitle = esc_html(job?.title || '');
  const company = esc_html(job?.company || '');

  // Parse paragraphs from plain text — split on double newlines
  const rawText = (clText || '').trim();
  const lines = rawText.split(/\n/);

  // Detect greeting (first line if it starts with Dear/Szanown or is very short)
  let greeting = '';
  let signoff = '';
  let bodyLines = [...lines];

  // Extract greeting
  if (bodyLines.length && /^(dear|szanown|to whom|do kogo)/i.test(bodyLines[0].trim())) {
    greeting = bodyLines.shift().trim();
    // Remove blank line after greeting
    while (bodyLines.length && !bodyLines[0].trim()) bodyLines.shift();
  }

  // Extract sign-off (last few lines: "Best regards," / "Name")
  const signoffIdx = bodyLines.findIndex((l, i) =>
    i >= bodyLines.length - 4 && /^(best|kind|sincerely|regards|pozdrawiam|z poważaniem|with|yours|test)/i.test(l.trim())
  );
  if (signoffIdx !== -1) {
    // Only take the salutation line (e.g. "Best regards,"), skip the name — we render it separately
    signoff = bodyLines[signoffIdx].trim();
    bodyLines = bodyLines.slice(0, signoffIdx);
    while (bodyLines.length && !bodyLines[bodyLines.length - 1].trim()) bodyLines.pop();
  }

  // Group remaining lines into paragraphs (split on blank lines)
  const paragraphs = [];
  let currentPara = [];
  for (const line of bodyLines) {
    if (!line.trim()) {
      if (currentPara.length) {
        paragraphs.push(currentPara.join(' '));
        currentPara = [];
      }
    } else {
      currentPara.push(line.trim());
    }
  }
  if (currentPara.length) paragraphs.push(currentPara.join(' '));

  const bodyHtml = paragraphs.map(p => '<p>' + esc_html(p) + '</p>').join('');
  const today = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

  return `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>
  @page { margin: 0; size: A4; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html { height: 100%; }
  body { font-family: 'Inter', 'Segoe UI', 'Helvetica Neue', Arial, sans-serif;
         color: #1a1a2e; margin: 0; padding: 0; min-height: 100vh; display: flex; flex-direction: column; }

  /* ── Header ─────────────────────────────── */
  .cl-header { background: #1a1a2e; padding: 36px 52px 32px; display: flex; align-items: center; gap: 22px;
               border-bottom: 4px solid #4ecdc4; }
  .cl-avatar { width: 56px; height: 56px; border-radius: 50%; background: linear-gradient(135deg, #4ecdc4, #44b8b0);
               display: flex; align-items: center; justify-content: center; flex-shrink: 0;
               box-shadow: 0 2px 8px rgba(78,205,196,0.25); }
  .cl-avatar-text { color: #1a1a2e; font-size: 16pt; font-weight: 700; letter-spacing: 1px; }
  .cl-header-info { flex: 1; }
  .cl-name { font-size: 18pt; font-weight: 800; color: #fff; letter-spacing: 0.3px; line-height: 1.2; }
  .cl-title { font-size: 8.5pt; color: #4ecdc4; font-weight: 600; letter-spacing: 0.8px; text-transform: uppercase; margin-top: 3px; }
  .cl-contact { display: flex; gap: 20px; margin-top: 6px; }
  .cl-contact span { font-size: 7.5pt; color: #8888a8; }
  .cl-contact .ic { color: #4ecdc4; margin-right: 4px; }

  /* ── Body ─────────────────────────────── */
  .cl-body { flex: 1; padding: 44px 64px 48px; display: flex; flex-direction: column; }
  .cl-meta { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 36px; }
  .cl-date { font-size: 10pt; color: #777; }
  .cl-recipient { font-size: 10pt; color: #444; line-height: 1.6; text-align: right; }

  .cl-greeting { font-size: 12.5pt; font-weight: 700; color: #1a1a2e; margin-bottom: 28px;
                 padding-bottom: 10px; border-bottom: 1px solid #eaeaea; }
  .cl-content { flex: 1; }
  .cl-content p { font-size: 11.5pt; line-height: 1.85; color: #2a2a3a; margin-bottom: 22px; text-align: justify; }
  .cl-content p:last-child { margin-bottom: 0; }

  .cl-signoff { margin-top: auto; padding-top: 36px; }
  .cl-signoff-text { font-size: 11pt; color: #2a2a3a; line-height: 1.6; }
  .cl-signoff-name { font-size: 12pt; font-weight: 700; color: #1a1a2e; margin-top: 6px; }
  .cl-signoff-line { width: 80px; height: 2px; background: #4ecdc4; margin: 12px 0 8px; }

  /* ── Footer accent ─────────────────────────────── */
  .cl-footer { height: 4px; background: linear-gradient(90deg, #4ecdc4 0%, #44b8b0 60%, #1a1a2e 100%); flex-shrink: 0; }
</style></head><body>
  <div class="cl-header">
    <div class="cl-avatar"><span class="cl-avatar-text">${esc_html(initials)}</span></div>
    <div class="cl-header-info">
      <div class="cl-name">${nameEsc}</div>
      ${titleText ? '<div class="cl-title">' + titleText + '</div>' : ''}
      <div class="cl-contact">
        ${email ? '<span><span class="ic">&#9993;</span>' + email + '</span>' : ''}
        ${phone ? '<span><span class="ic">&#9742;</span>' + phone + '</span>' : ''}
        <span><span class="ic">&#128205;</span>${location}</span>
      </div>
    </div>
  </div>

  <div class="cl-body">
    <div class="cl-meta">
      <div class="cl-date">${today}</div>
      ${company ? '<div class="cl-recipient">' + (jobTitle ? esc_html('Re: ' + job.title) + '<br>' : '') + company + '</div>' : ''}
    </div>

    ${greeting ? '<div class="cl-greeting">' + esc_html(greeting) + '</div>' : ''}

    <div class="cl-content">
      ${bodyHtml}
    </div>

    <div class="cl-signoff">
      ${signoff ? '<div class="cl-signoff-text">' + signoff + '</div>' : '<div class="cl-signoff-text">Best regards,</div>'}
      <div class="cl-signoff-line"></div>
      <div class="cl-signoff-name">${nameEsc}</div>
    </div>
  </div>

  <div class="cl-footer"></div>
</body></html>`;
}
