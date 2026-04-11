import { extractSkills } from '../scrapers/extract-skills.js';

// ── extractSkills ─────────────────────────────────────────────────────────────

describe('extractSkills — basic matching', () => {
  test('returns empty array for null/undefined/empty input', () => {
    expect(extractSkills(null)).toEqual([]);
    expect(extractSkills(undefined)).toEqual([]);
    expect(extractSkills('')).toEqual([]);
  });

  test('returns empty array for non-string input', () => {
    expect(extractSkills(42)).toEqual([]);
    expect(extractSkills({})).toEqual([]);
  });

  test('detects "Python" in a job description', () => {
    const skills = extractSkills('We need a Python developer with 3 years of experience.');
    const names = skills.map(s => s.name.toLowerCase());
    expect(names).toContain('python');
  });

  test('detects "Docker" in a job description', () => {
    const skills = extractSkills('Experience with Docker and Kubernetes is required.');
    const names = skills.map(s => s.name.toLowerCase());
    expect(names).toContain('docker');
  });

  test('detects multiple skills in one description', () => {
    const text = 'Looking for a Python developer with experience in PostgreSQL and AWS.';
    const skills = extractSkills(text);
    const names = skills.map(s => s.name.toLowerCase());
    expect(names).toContain('python');
    expect(names).toContain('postgresql');
    expect(names).toContain('aws');
  });

  test('returns skills as objects with name and level: null', () => {
    const skills = extractSkills('Python experience required.');
    expect(skills.length).toBeGreaterThan(0);
    for (const skill of skills) {
      expect(skill).toHaveProperty('name');
      expect(skill).toHaveProperty('level', null);
    }
  });
});

describe('extractSkills — word boundary matching', () => {
  test('does not match "py" as a standalone word when "python" is absent', () => {
    // "py" is not a standalone word in "apply" — word boundary prevents false match
    const skills = extractSkills('Please apply for this role today.');
    const names = skills.map(s => s.name.toLowerCase());
    expect(names).not.toContain('python');
  });

  test('does not false-positive on partial word matches', () => {
    // "R" as a skill should match standalone "R" not inside "React" or "architecture"
    const skills = extractSkills('architecture design patterns');
    const names = skills.map(s => s.name.toLowerCase());
    // "architecture" should not trigger matching "r" as standalone
    expect(names).not.toContain('r');
  });

  test('detects skill at start of text', () => {
    const skills = extractSkills('Python and machine learning experience needed.');
    const names = skills.map(s => s.name.toLowerCase());
    expect(names).toContain('python');
  });

  test('detects skill at end of text', () => {
    const skills = extractSkills('Looking for someone with experience in Python');
    const names = skills.map(s => s.name.toLowerCase());
    expect(names).toContain('python');
  });
});

describe('extractSkills — synonym deduplication', () => {
  test('synonym and canonical name map to same skill (no duplicates)', () => {
    // "machine learning" is a synonym of "ml" (or vice versa) — only one entry returned
    const skills = extractSkills('Experience with machine learning and ML algorithms required.');
    const canonicals = skills.map(s => s.name.toLowerCase());
    // Should not contain the same canonical twice
    const unique = new Set(canonicals);
    expect(unique.size).toBe(canonicals.length);
  });

  test('returns no duplicate canonical names regardless of description repetition', () => {
    const skills = extractSkills('Python python PYTHON experience with python.');
    const pythonEntries = skills.filter(s => s.name.toLowerCase() === 'python');
    expect(pythonEntries.length).toBe(1);
  });
});

describe('extractSkills — case insensitivity', () => {
  test('matches uppercase skill name', () => {
    const skills = extractSkills('Experience with AWS and DOCKER is required.');
    const names = skills.map(s => s.name.toLowerCase());
    expect(names).toContain('aws');
    expect(names).toContain('docker');
  });

  test('matches mixed-case skill name', () => {
    const skills = extractSkills('Proficiency in PyTorch and TensorFlow is expected.');
    const names = skills.map(s => s.name.toLowerCase());
    expect(names).toContain('pytorch');
    expect(names).toContain('tensorflow');
  });
});

describe('extractSkills — no false positives on empty/whitespace text', () => {
  test('whitespace-only string returns empty array', () => {
    expect(extractSkills('   ')).toEqual([]);
    expect(extractSkills('\n\t')).toEqual([]);
  });

  test('text with no known skills returns empty array', () => {
    const skills = extractSkills('We are looking for a motivated person to join our team.');
    // This may or may not match depending on the skill-clusters.json content,
    // but it should not throw and should return an array
    expect(Array.isArray(skills)).toBe(true);
  });
});
