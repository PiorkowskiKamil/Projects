// agents/generator-agent.js
// Note: parseCVOutput is inlined here to keep this module self-contained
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

export async function runGenerator({ anthropic, profileContext, jobContext, systemPrompt, model }) {
  const userContent = `<candidate>\n${profileContext}\n</candidate>\n\n<job>\n${jobContext}\n</job>`;
  const message = await anthropic.messages.create({
    model,
    max_tokens: 4000,
    system: systemPrompt,
    messages: [{ role: 'user', content: userContent }]
  });
  const rawText = message.content.find(b => b.type === 'text')?.text ?? '';
  return parseCVOutput(rawText);
}
