import { classifyQuestionType, inferProfileSection } from './question-classify-logic.js';

// ── _classifyQuestionType ─────────────────────────────────────────────────────

describe('classifyQuestionType — field.type mapping', () => {
  test('select → "select"', () => {
    expect(classifyQuestionType({ type: 'select' })).toBe('select');
  });

  test('radio → "radio"', () => {
    expect(classifyQuestionType({ type: 'radio' })).toBe('radio');
  });

  test('checkbox → "checkbox"', () => {
    expect(classifyQuestionType({ type: 'checkbox' })).toBe('checkbox');
  });

  test('date → "date"', () => {
    expect(classifyQuestionType({ type: 'date' })).toBe('date');
  });

  test('number → "numeric"', () => {
    expect(classifyQuestionType({ type: 'number' })).toBe('numeric');
  });

  test('tel → "numeric"', () => {
    expect(classifyQuestionType({ type: 'tel' })).toBe('numeric');
  });

  test('textarea (no type) → "text" by default', () => {
    expect(classifyQuestionType({ type: 'textarea' })).toBe('text');
  });

  test('no type at all → "text"', () => {
    expect(classifyQuestionType({})).toBe('text');
  });
});

describe('classifyQuestionType — label overrides for numeric', () => {
  test('"salary" label → "numeric"', () => {
    expect(classifyQuestionType({ label: 'Expected salary' })).toBe('numeric');
  });

  test('"wynagrodzeni" label → "numeric" (Polish)', () => {
    expect(classifyQuestionType({ label: 'Oczekiwane wynagrodzenie' })).toBe('numeric');
  });

  test('"rate" label → "numeric"', () => {
    expect(classifyQuestionType({ label: 'Hourly rate' })).toBe('numeric');
  });

  test('"stawka" label → "numeric" (Polish)', () => {
    expect(classifyQuestionType({ label: 'Stawka godzinowa' })).toBe('numeric');
  });

  test('unrelated label → "text"', () => {
    expect(classifyQuestionType({ label: 'Tell us about yourself' })).toBe('text');
  });

  test('type takes precedence over label (type=text + salary label → "numeric")', () => {
    // The implementation checks type=text last (falls through to label check)
    // text is not in the explicit type checks, so label wins → numeric
    expect(classifyQuestionType({ type: 'text', label: 'Salary expectation' })).toBe('numeric');
  });

  test('type=select takes precedence over salary label', () => {
    expect(classifyQuestionType({ type: 'select', label: 'Salary range' })).toBe('select');
  });
});

// ── _inferProfileSection ──────────────────────────────────────────────────────

describe('inferProfileSection — personal info', () => {
  test('"name" label → personal_info', () => {
    expect(inferProfileSection({ label: 'Full name' })).toBe('personal_info');
  });

  test('"email" label → personal_info', () => {
    expect(inferProfileSection({ label: 'Email address' })).toBe('personal_info');
  });

  test('"phone" label → personal_info', () => {
    expect(inferProfileSection({ label: 'Phone number' })).toBe('personal_info');
  });

  test('"city" label → personal_info', () => {
    expect(inferProfileSection({ label: 'City' })).toBe('personal_info');
  });

  test('"address" label → personal_info', () => {
    expect(inferProfileSection({ label: 'Home address' })).toBe('personal_info');
  });
});

describe('inferProfileSection — salary', () => {
  test('"salary" label → salary', () => {
    expect(inferProfileSection({ label: 'Expected salary' })).toBe('salary');
  });

  test('"wynagrodzeni" label → salary (Polish)', () => {
    expect(inferProfileSection({ label: 'Oczekiwane wynagrodzenie' })).toBe('salary');
  });

  test('"rate" label → salary', () => {
    expect(inferProfileSection({ label: 'Desired rate' })).toBe('salary');
  });
});

describe('inferProfileSection — languages', () => {
  test('"language" label → languages', () => {
    expect(inferProfileSection({ label: 'Language proficiency' })).toBe('languages');
  });

  test('"język" label → languages (Polish)', () => {
    expect(inferProfileSection({ label: 'Znajomość języków' })).toBe('languages');
  });
});

describe('inferProfileSection — education', () => {
  test('"education" label → education', () => {
    expect(inferProfileSection({ label: 'Education background' })).toBe('education');
  });

  test('"degree" label → education', () => {
    expect(inferProfileSection({ label: 'Highest degree' })).toBe('education');
  });

  test('"school" label → education', () => {
    expect(inferProfileSection({ label: 'School attended' })).toBe('education');
  });
});

describe('inferProfileSection — experience', () => {
  test('"experience" label → experience', () => {
    expect(inferProfileSection({ label: 'Years of experience' })).toBe('experience');
  });

  test('"seniority" label → experience', () => {
    expect(inferProfileSection({ label: 'Seniority level' })).toBe('experience');
  });
});

describe('inferProfileSection — other sections', () => {
  test('"certif" label → certifications', () => {
    expect(inferProfileSection({ label: 'Certifications held' })).toBe('certifications');
  });

  test('"project" label → projects', () => {
    expect(inferProfileSection({ label: 'Notable projects' })).toBe('projects');
  });

  test('"skill" label → skills', () => {
    expect(inferProfileSection({ label: 'Technical skills' })).toBe('skills');
  });

  test('"available" label → availability', () => {
    expect(inferProfileSection({ label: 'When are you available?' })).toBe('availability');
  });

  test('"visa" label → legal', () => {
    expect(inferProfileSection({ label: 'Visa status' })).toBe('legal');
  });
});

describe('inferProfileSection — unknown label', () => {
  test('unrecognized label → null', () => {
    expect(inferProfileSection({ label: 'How did you hear about us?' })).toBeNull();
  });

  test('empty label → null', () => {
    expect(inferProfileSection({ label: '' })).toBeNull();
  });

  test('no label field → null', () => {
    expect(inferProfileSection({})).toBeNull();
  });
});
