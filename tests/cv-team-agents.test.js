// tests/cv-team-agents.test.js
import { jest } from '@jest/globals';

const FIXTURE_RESPONSE = {
  content: [{
    type: 'text',
    text: `## A. Role-targeted CV
PROFESSIONAL SUMMARY
Software engineer with Python experience.
Focused on ML pipelines.

WORK EXPERIENCE
ML ENGINEER | Corp | 2022–2024
- Built pipelines reducing latency by 40%.
- Trained models on 50k samples.

## B. Tailoring notes
Positioned as ML engineer.

## C. Filename suggestion
John_Smith_ML_Engineer_Corp_CV.md`
  }],
  stop_reason: 'end_turn'
};

describe('Generator Agent', () => {
  let mockCreate;
  let runGenerator;

  beforeEach(async () => {
    mockCreate = jest.fn().mockResolvedValue(FIXTURE_RESPONSE);
    const mod = await import('../agents/generator-agent.js');
    runGenerator = mod.runGenerator;
  });

  test('calls anthropic.messages.create with candidate and job XML tags', async () => {
    const anthropic = { messages: { create: mockCreate } };
    await runGenerator({
      anthropic,
      profileContext: 'Name: John\nSkills: Python',
      jobContext: 'Title: ML Engineer',
      systemPrompt: 'You are a CV writer.',
      model: 'claude-sonnet-4-6'
    });
    const call = mockCreate.mock.calls[0][0];
    expect(call.messages[0].content).toContain('<candidate>');
    expect(call.messages[0].content).toContain('<job>');
  });

  test('returns parsed cvText, tailoringNotes, filenameSuggestion', async () => {
    const anthropic = { messages: { create: mockCreate } };
    const result = await runGenerator({
      anthropic,
      profileContext: 'Name: John',
      jobContext: 'Title: ML Engineer',
      systemPrompt: 'You are a CV writer.',
      model: 'claude-sonnet-4-6'
    });
    expect(result.cvText).toContain('PROFESSIONAL SUMMARY');
    expect(result.tailoringNotes).toContain('Positioned');
    expect(result.filenameSuggestion).toContain('CV.md');
  });

  test('falls back to raw text if output sections are missing', async () => {
    mockCreate.mockResolvedValueOnce({
      content: [{ type: 'text', text: 'Some raw CV text without sections' }],
      stop_reason: 'end_turn'
    });
    const anthropic = { messages: { create: mockCreate } };
    const result = await runGenerator({
      anthropic,
      profileContext: 'Name: John',
      jobContext: 'Title: ML Engineer',
      systemPrompt: 'You are a CV writer.',
      model: 'claude-sonnet-4-6'
    });
    expect(result.cvText).toBe('Some raw CV text without sections');
    expect(result.tailoringNotes).toBeNull();
  });
});
