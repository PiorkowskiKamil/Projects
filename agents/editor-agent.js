// agents/editor-agent.js
// CV_CORRECTION_PROMPT is self-contained here (copied from server.js)

const CV_CORRECTION_PROMPT = `You are a precise CV editor. You will receive a previous CV and a list of specific fixes. Your job is to apply ONLY those fixes and output the corrected CV.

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

function parseCVOutput(content) {
  const cvMatch = content.match(/##\s*A\..*?\n([\s\S]*?)(?=##\s*B\.|$)/i);
  const notesMatch = content.match(/##\s*B\..*?\n([\s\S]*?)(?=##\s*C\.|$)/i);
  const filenameMatch = content.match(/##\s*C\..*?\n([\s\S]*?)$/i);
  return {
    cvText: cvMatch ? cvMatch[1].trim() : content.trim(),
    tailoringNotes: notesMatch ? notesMatch[1].trim() : null,
    filenameSuggestion: filenameMatch ? filenameMatch[1].trim() : null
  };
}

function hasAnyFix(structuredFixes) {
  return (structuredFixes.rule_violations?.length ?? 0) +
         (structuredFixes.inflation_flags?.length ?? 0) +
         (structuredFixes.missed_keywords?.length ?? 0) > 0;
}

export async function runEditor({ anthropic, previousCvText, profileContext, jobContext, structuredFixes, prose, model }) {
  const fixBlock = hasAnyFix(structuredFixes)
    ? `<fixes>\n${JSON.stringify(structuredFixes, null, 2)}\n</fixes>`
    : `<improvements>\n${prose || 'No specific improvements identified.'}\n</improvements>`;

  const userContent = [
    `<candidate>\n${profileContext}\n</candidate>`,
    `<job>\n${jobContext}\n</job>`,
    `<previous_cv>\n${previousCvText}\n</previous_cv>`,
    fixBlock,
    'Apply ONLY these specific fixes. Do not regenerate from scratch. Do not change anything not flagged.'
  ].join('\n\n');

  const message = await anthropic.messages.create({
    model,
    max_tokens: 4000,
    system: CV_CORRECTION_PROMPT,
    messages: [{ role: 'user', content: userContent }]
  });
  const rawText = message.content.find(b => b.type === 'text')?.text ?? '';
  return parseCVOutput(rawText);
}
