// agents/cv-team.js
// Orchestrator for the CV generation multi-agent team.
// Inlines buildJobContext/buildProfileContext to avoid circular import with server.js.

import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { runGenerator } from './generator-agent.js';
import { runCritic } from './critic-agent.js';
import { runEditor } from './editor-agent.js';
import { validateCV } from './validator.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

// ── Inlined helpers (mirror of server.js — kept in sync manually) ────────────

function buildJobContext(job) {
  const jobSkills = Array.isArray(job.skills) ? job.skills : [];
  return [
    `Title: ${job.title}`,
    `Company: ${job.company}`,
    job.location ? `Location: ${job.location}` : '',
    job.type ? `Work type: ${job.type}` : '',
    job.experience ? `Experience level: ${job.experience}` : '',
    jobSkills.length ? `Required skills: ${jobSkills.join(', ')}` : '',
    job.salaryMin && job.salaryMax ? `Salary: ${job.salaryMin}-${job.salaryMax} PLN/month` : '',
    job.description && job.description !== job.title ? `Description: ${job.description}` : ''
  ].filter(Boolean).join('\n');
}

function buildProfileContext(profile) {
  const skills = Array.isArray(profile.skills) ? profile.skills : [];
  const workHistory = Array.isArray(profile.workHistory) ? profile.workHistory : [];
  const education = Array.isArray(profile.education) ? profile.education : [];
  const projects = Array.isArray(profile.projects) ? profile.projects : [];
  const certifications = Array.isArray(profile.certifications) ? profile.certifications : [];
  const languages = Array.isArray(profile.languages) ? profile.languages : [];

  return [
    `Name: ${profile.name}`,
    profile.title ? `Current/target role: ${profile.title}` : '',
    skills.length ? `Skills: ${skills.map(s => typeof s === 'string' ? s : `${s.name} (${s.level})`).join(', ')}` : '',
    profile.experience ? `Experience level: ${profile.experience}` : '',
    profile.preferredType ? `Preferred work type: ${profile.preferredType}` : '',
    profile.summary ? `Professional summary: ${profile.summary}` : '',
    workHistory.length ? `Work history:\n${workHistory.map(w => `- ${w.title} at ${w.company} (${w.from}–${w.to})\n  ${w.description}`).join('\n')}` : '',
    education.length ? `Education:\n${education.map(e => `- ${e.degree} at ${e.institution} (${e.from}–${e.to})`).join('\n')}` : '',
    projects.length ? `Key projects:\n${projects.map(p => `- ${p.name} [${p.techStack}]: ${p.description}${p.link ? ' (' + p.link + ')' : ''}`).join('\n')}` : '',
    certifications.length ? `Certifications:\n${certifications.map(c => `- ${c.name} — ${c.issuer} (${c.date})`).join('\n')}` : '',
    languages.length ? `Languages: ${languages.map(l => `${l.language} (${l.level})`).join(', ')}` : ''
  ].filter(Boolean).join('\n');
}

function buildCVSystemPrompt(language = 'en') {
  const isPL = language === 'pl';
  const formatOverride = isPL
    ? '\n<format_override>\nWAŻNE — Wymagania formatowania wyjścia:\n- Sekcja A (CV): użyj czystego tekstu, NIE markdown. WIELKIE LITERY dla nagłówków sekcji. Myślniki (-) dla punktów. Brak pogrubień, kursywy, ani nagłówków markdown.\n- Pisz WYŁĄCZNIE po polsku.\n</format_override>'
    : '\n<format_override>\nIMPORTANT — Output formatting requirements:\n- Section A (CV): use plain text, NOT markdown. Use ALL CAPS for section headers (e.g., PROFESSIONAL SUMMARY, WORK EXPERIENCE). Use dashes (-) for bullet points. No bold, italic, or markdown headers.\n- Keep to 1-2 pages of text.\n</format_override>';

  try {
    const raw = readFileSync(join(__dirname, '..', 'CV_Generation.md'), 'utf-8');
    const prompt = raw.replace(/^#\s+CLAUDE\.md\s*[—–-].*\n/, '').trim();
    if (prompt) return prompt + formatOverride;
  } catch (_) {
    // Fall through to inline fallback
  }

  return (isPL
    ? 'Jesteś profesjonalnym autorem CV specjalizującym się w branży IT i AI na warszawskim rynku pracy. Pisz WYŁĄCZNIE po polsku.'
    : 'You are a professional CV writer specialising in tech and AI industry CVs for the Warsaw job market.')
    + '\n\nRules:\n- Plain text only — no markdown\n- CAPS for section headers\n- Dashes for bullet points\n- Max 1-2 pages\n- Emphasize matching skills first\n- Quantify achievements where possible\n- Do not fabricate experience'
    + formatOverride;
}

// ── Orchestrator ─────────────────────────────────────────────────────────────

const ORCHESTRATOR_SYSTEM = `You are a CV generation pipeline controller managing a specialist team.

Tools available:
- call_generator: Generate CV from scratch. Always call this first.
- call_critic: Rate the current CV and identify specific violations.
- call_editor: Apply surgical fixes from the last critic report.
- finish: Signal the CV is ready.

Pipeline rules:
1. Always start with call_generator.
2. Always call call_critic after every generator or editor call.
3. Call call_editor when score < 7.5 AND violations exist AND iterations remain.
4. Call finish when: score >= 7.5, OR no iterations remain, OR no violations found.
5. Never call the same specialist twice in a row.`;

const TOOLS = [
  {
    name: 'call_generator',
    description: 'Generate a tailored CV from scratch using the candidate profile and job description.',
    input_schema: { type: 'object', properties: { reason: { type: 'string', description: 'Why you are calling this tool' } }, required: [] }
  },
  {
    name: 'call_critic',
    description: 'Rate the current CV and identify specific rule violations and missed keywords.',
    input_schema: { type: 'object', properties: { reason: { type: 'string', description: 'Why you are calling this tool' } }, required: [] }
  },
  {
    name: 'call_editor',
    description: 'Apply surgical fixes from the last critic report to the current CV.',
    input_schema: { type: 'object', properties: { reason: { type: 'string', description: 'Why you are calling this tool' } }, required: [] }
  },
  {
    name: 'finish',
    description: 'Signal that the CV is ready to return. Call when score >= 7.5 or no iterations remain.',
    input_schema: { type: 'object', properties: { reason: { type: 'string', description: 'Why the CV is ready' } }, required: [] }
  }
];

export async function runCVTeam({ anthropic, profile, job, language = 'en', maxIterations = 2, model, onProgress }) {
  const jobContext = buildJobContext(job);
  const profileContext = buildProfileContext(profile);
  const systemPrompt = buildCVSystemPrompt(language);

  let currentCvText = null;
  let tailoringNotes = null;
  let filenameSuggestion = null;
  let lastRating = null;
  const ratings = [];
  let iterations = 0;

  async function dispatchTool(toolName) {
    console.log('[orchestrator] calling', toolName);

    if (toolName === 'call_generator') {
      onProgress({ type: 'progress', phase: 'generating', iteration: iterations + 1, total: maxIterations });
      const result = await runGenerator({ anthropic, profileContext, jobContext, systemPrompt, model });
      currentCvText = result.cvText;
      tailoringNotes = result.tailoringNotes;
      filenameSuggestion = result.filenameSuggestion;
      iterations++;
      const validation = validateCV(currentCvText);
      return { cvText: currentCvText, validationPassed: validation.passed, violations: validation.violations };
    }

    if (toolName === 'call_critic') {
      onProgress({ type: 'progress', phase: 'rating', iteration: iterations, total: maxIterations });
      const rating = await runCritic({ anthropic, cvText: currentCvText, jobContext, profileContext, model });
      lastRating = rating;
      ratings.push(rating);
      onProgress({ type: 'rating', iteration: iterations, overall: rating.overall, scores: rating.scores, verdict: rating.verdict });
      return { overall: rating.overall, structuredFixes: rating.structuredFixes, verdict: rating.verdict };
    }

    if (toolName === 'call_editor') {
      onProgress({ type: 'progress', phase: 'editing', iteration: iterations, total: maxIterations });
      const result = await runEditor({
        anthropic,
        previousCvText: currentCvText,
        profileContext,
        jobContext,
        structuredFixes: lastRating?.structuredFixes ?? { rule_violations: [], inflation_flags: [], missed_keywords: [] },
        prose: lastRating?.improvements ?? '',
        model
      });
      currentCvText = result.cvText;
      if (result.tailoringNotes) tailoringNotes = result.tailoringNotes;
      if (result.filenameSuggestion) filenameSuggestion = result.filenameSuggestion;
      iterations++;
      const validation = validateCV(currentCvText);
      return { cvText: currentCvText, validationPassed: validation.passed, violations: validation.violations };
    }

    if (toolName === 'finish') {
      return { done: true };
    }

    return { error: `Unknown tool: ${toolName}` };
  }

  const messages = [{
    role: 'user',
    content: `Generate a tailored CV for the following candidate and job.\nMax iterations: ${maxIterations}\n\n<candidate>\n${profileContext}\n</candidate>\n\n<job>\n${jobContext}\n</job>`
  }];

  let done = false;
  const maxLoops = maxIterations * 3 + 5;

  for (let loop = 0; loop < maxLoops && !done; loop++) {
    const response = await anthropic.messages.create({
      model,
      max_tokens: 1000,
      system: ORCHESTRATOR_SYSTEM,
      tools: TOOLS,
      messages
    });

    messages.push({ role: 'assistant', content: response.content });

    const toolUses = response.content.filter(b => b.type === 'tool_use');

    if (toolUses.length === 0 || response.stop_reason === 'end_turn') {
      done = true;
      break;
    }

    const toolResults = [];
    for (const tu of toolUses) {
      if (tu.name === 'finish') {
        done = true;
        toolResults.push({ type: 'tool_result', tool_use_id: tu.id, content: JSON.stringify({ done: true }) });
        break;
      }
      const result = await dispatchTool(tu.name);
      toolResults.push({ type: 'tool_result', tool_use_id: tu.id, content: JSON.stringify(result) });
    }

    if (toolResults.length > 0) {
      messages.push({ role: 'user', content: toolResults });
    }
  }

  return {
    cvText: currentCvText,
    tailoringNotes,
    filenameSuggestion,
    ratings,
    finalScore: lastRating?.overall ?? 0,
    iterations
  };
}
