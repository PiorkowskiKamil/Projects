// tests/cv-team-orchestrator.test.js
// Uses jest.unstable_mockModule (top-level await) — required for ESM without babel transform
import { jest } from '@jest/globals';

// Script: generate → critic (score 8.0) → finish
const SCRIPTED_RESPONSES = [
  {
    stop_reason: 'tool_use',
    content: [
      { type: 'text', text: 'Starting with generation.' },
      { type: 'tool_use', id: 'tu1', name: 'call_generator', input: { reason: 'First step' } }
    ]
  },
  {
    stop_reason: 'tool_use',
    content: [
      { type: 'tool_use', id: 'tu2', name: 'call_critic', input: { reason: 'Rate the CV' } }
    ]
  },
  {
    stop_reason: 'tool_use',
    content: [
      { type: 'tool_use', id: 'tu3', name: 'finish', input: { reason: 'Score 8.0 >= 7.5' } }
    ]
  }
];

// Create stable mock fn references — reset in beforeEach, not recreated
const runGeneratorMock = jest.fn();
const runCriticMock = jest.fn();
const runEditorMock = jest.fn();

// Set up module mocks BEFORE importing the module under test
await jest.unstable_mockModule('../agents/generator-agent.js', () => ({ runGenerator: runGeneratorMock }));
await jest.unstable_mockModule('../agents/critic-agent.js', () => ({ runCritic: runCriticMock }));
await jest.unstable_mockModule('../agents/editor-agent.js', () => ({ runEditor: runEditorMock }));

// Now import cv-team.js — it will resolve its specialist imports from the mocks above
const { runCVTeam } = await import('../agents/cv-team.js');

describe('CV Team Orchestrator', () => {
  let mockCreate;

  beforeEach(() => {
    let callCount = 0;
    mockCreate = jest.fn().mockImplementation(() =>
      Promise.resolve(SCRIPTED_RESPONSES[callCount++])
    );

    runGeneratorMock.mockReset().mockResolvedValue({
      cvText: 'MOCK CV TEXT', tailoringNotes: 'Notes', filenameSuggestion: 'File.md'
    });
    runCriticMock.mockReset().mockResolvedValue({
      overall: 8.0,
      scores: { relevanceOptimization: 8, contentQuality: 8, calibration: 8, atsCoverage: 8, ruleCompliance: 8 },
      structuredFixes: { rule_violations: [], inflation_flags: [], missed_keywords: [] },
      verdict: 'Excellent CV.'
    });
    runEditorMock.mockReset();
  });

  test('calls onProgress with generating and rating phases', async () => {
    const events = [];
    const anthropic = { messages: { create: mockCreate } };
    await runCVTeam({
      anthropic,
      profile: { name: 'John', skills: [] },
      job: { title: 'ML Engineer', company: 'Corp' },
      language: 'en',
      maxIterations: 3,
      model: 'claude-sonnet-4-6',
      onProgress: (e) => events.push(e)
    });
    expect(events.some(e => e.phase === 'generating')).toBe(true);
    expect(events.some(e => e.phase === 'rating')).toBe(true);
    expect(events.some(e => e.type === 'rating')).toBe(true);
  });

  test('returns cvText, ratings, finalScore, and iterations', async () => {
    const anthropic = { messages: { create: mockCreate } };
    const result = await runCVTeam({
      anthropic,
      profile: { name: 'John', skills: [] },
      job: { title: 'ML Engineer' },
      language: 'en',
      maxIterations: 3,
      model: 'claude-sonnet-4-6',
      onProgress: () => {}
    });
    expect(result.cvText).toBe('MOCK CV TEXT');
    expect(result.ratings).toHaveLength(1);
    expect(result.finalScore).toBe(8.0);
    expect(result.iterations).toBe(1);
  });

  test('does not call editor when score >= 7.5', async () => {
    const anthropic = { messages: { create: mockCreate } };
    await runCVTeam({
      anthropic,
      profile: { name: 'John', skills: [] },
      job: { title: 'ML Engineer' },
      language: 'en',
      maxIterations: 3,
      model: 'claude-sonnet-4-6',
      onProgress: () => {}
    });
    expect(runEditorMock).not.toHaveBeenCalled();
  });
});
