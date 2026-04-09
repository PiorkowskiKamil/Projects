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

describe('Critic Agent', () => {
  let mockCreate;
  let runCritic;

  const RATING_JSON = JSON.stringify({
    overall: 6.5,
    scores: { relevanceOptimization: 7, contentQuality: 6, calibration: 6, atsCoverage: 7, ruleCompliance: 6 },
    rule_violations: [{ rule: '2-bullet max', location: 'ENGINEER role', current: '3 bullets', fix: 'Remove weakest bullet' }],
    inflation_flags: [],
    missed_keywords: [{ keyword: 'PyTorch', in_body: false, suggestion: 'Add to skills bullet' }],
    verdict: 'Solid but over-bulleted and missing key skill.'
  });

  beforeEach(async () => {
    mockCreate = jest.fn().mockResolvedValue({
      content: [{ type: 'text', text: RATING_JSON }],
      stop_reason: 'end_turn'
    });
    const mod = await import('../agents/critic-agent.js');
    runCritic = mod.runCritic;
  });

  test('returns structured rating with overall score and structuredFixes', async () => {
    const anthropic = { messages: { create: mockCreate } };
    const result = await runCritic({
      anthropic,
      cvText: 'CV TEXT HERE',
      jobContext: 'Title: ML Engineer',
      profileContext: 'Name: John',
      model: 'claude-sonnet-4-6'
    });
    expect(result.overall).toBe(6.5);
    expect(result.structuredFixes.rule_violations).toHaveLength(1);
    expect(result.structuredFixes.missed_keywords).toHaveLength(1);
  });

  test('falls back gracefully when response is not valid JSON', async () => {
    mockCreate.mockResolvedValueOnce({
      content: [{ type: 'text', text: 'Not JSON. The CV is decent but could be improved.' }],
      stop_reason: 'end_turn'
    });
    const anthropic = { messages: { create: mockCreate } };
    const result = await runCritic({
      anthropic, cvText: 'CV', jobContext: 'Job', profileContext: 'Profile',
      model: 'claude-sonnet-4-6'
    });
    expect(result.overall).toBe(5); // default fallback
    expect(result.structuredFixes.rule_violations).toEqual([]);
    expect(result.verdict).toContain('decent');
  });
});

describe('Editor Agent', () => {
  let mockCreate;
  let runEditor;

  beforeEach(async () => {
    mockCreate = jest.fn().mockResolvedValue({
      content: [{ type: 'text', text: `## A. Role-targeted CV\nFIXED CV TEXT\n\n## B. Tailoring notes\nNotes.\n\n## C. Filename suggestion\nFile.md` }],
      stop_reason: 'end_turn'
    });
    const mod = await import('../agents/editor-agent.js');
    runEditor = mod.runEditor;
  });

  test('builds user content with previous_cv and fixes blocks', async () => {
    const anthropic = { messages: { create: mockCreate } };
    await runEditor({
      anthropic,
      previousCvText: 'OLD CV',
      profileContext: 'Profile',
      jobContext: 'Job',
      structuredFixes: { rule_violations: [{ rule: 'test', fix: 'Do X' }], inflation_flags: [], missed_keywords: [] },
      prose: '',
      model: 'claude-sonnet-4-6'
    });
    const call = mockCreate.mock.calls[0][0];
    expect(call.messages[0].content).toContain('<previous_cv>');
    expect(call.messages[0].content).toContain('<fixes>');
  });

  test('uses improvements block when structuredFixes is empty', async () => {
    const anthropic = { messages: { create: mockCreate } };
    await runEditor({
      anthropic,
      previousCvText: 'OLD CV',
      profileContext: 'Profile',
      jobContext: 'Job',
      structuredFixes: { rule_violations: [], inflation_flags: [], missed_keywords: [] },
      prose: 'The summary could be stronger.',
      model: 'claude-sonnet-4-6'
    });
    const call = mockCreate.mock.calls[0][0];
    expect(call.messages[0].content).toContain('<improvements>');
  });

  test('returns parsed cvText', async () => {
    const anthropic = { messages: { create: mockCreate } };
    const result = await runEditor({
      anthropic,
      previousCvText: 'OLD CV',
      profileContext: 'Profile',
      jobContext: 'Job',
      structuredFixes: { rule_violations: [], inflation_flags: [], missed_keywords: [] },
      prose: '',
      model: 'claude-sonnet-4-6'
    });
    expect(result.cvText).toBe('FIXED CV TEXT');
  });
});
