// tests/cv-team-validator.test.js
import { validateCV } from '../agents/validator.js';

const CLEAN_CV = `PROFESSIONAL SUMMARY
Software engineer with 3 years of Python experience.
Focused on ML pipelines and data tooling.

WORK EXPERIENCE
MACHINE LEARNING ENGINEER | Acme Corp | 2022–2024
- Built a feature pipeline reducing latency by 40%.
- Trained classification models on 50k sample dataset.`;

test('passes a clean CV', () => {
  const r = validateCV(CLEAN_CV);
  expect(r.passed).toBe(true);
  expect(r.violations).toHaveLength(0);
});

test('detects bullet exceeding 25 words', () => {
  const cv = CLEAN_CV.replace('- Built a feature pipeline reducing latency by 40%.',
    '- Built a very complex distributed feature pipeline system architecture that significantly reduced end-to-end request processing latency by forty percent across all production infrastructure environments and services.');
  const r = validateCV(cv);
  expect(r.passed).toBe(false);
  expect(r.violations.some(v => v.rule === 'bullet_word_count')).toBe(true);
});

test('detects more than 2 bullets per role', () => {
  const cv = CLEAN_CV + '\n- Added a third bullet which violates the rule.';
  const r = validateCV(cv);
  expect(r.violations.some(v => v.rule === 'bullets_per_role')).toBe(true);
});

test('detects summary not exactly 2 lines', () => {
  const cv = CLEAN_CV.replace(
    'Focused on ML pipelines and data tooling.',
    'Focused on ML pipelines and data tooling.\nAlso experienced in frontend development.'
  );
  const r = validateCV(cv);
  expect(r.violations.some(v => v.rule === 'summary_line_count')).toBe(true);
});

test('detects forbidden inflation phrase', () => {
  const cv = CLEAN_CV.replace('Built a feature pipeline', 'Architected production-grade feature pipeline');
  const r = validateCV(cv);
  expect(r.violations.some(v => v.rule === 'forbidden_phrase')).toBe(true);
});

test('detects markdown leak', () => {
  const cv = CLEAN_CV.replace('Built a feature pipeline', '**Built** a feature pipeline');
  const r = validateCV(cv);
  expect(r.violations.some(v => v.rule === 'markdown_leak')).toBe(true);
});

test('returns all violations, not just first', () => {
  const cv = `PROFESSIONAL SUMMARY
Only one line.

WORK EXPERIENCE
ENGINEER | Corp | 2022
- **Bold** bullet with markdown leak that is also very very long exceeding the word count limit here.
- Second bullet fine.
- Third bullet violates bullets per role rule.`;
  const r = validateCV(cv);
  expect(r.violations.length).toBeGreaterThanOrEqual(3);
  expect(r.passed).toBe(false);
});
