import { esc, highlight } from './highlight-logic.js';

// ── esc — XSS escaping ────────────────────────────────────────────────────────

describe('esc', () => {
  test('escapes & to &amp;', () => {
    expect(esc('AT&T')).toBe('AT&amp;T');
  });

  test('escapes " to &quot;', () => {
    expect(esc('"quoted"')).toBe('&quot;quoted&quot;');
  });

  test("escapes ' to &#39;", () => {
    expect(esc("it's")).toBe('it&#39;s');
  });

  test('escapes < to &lt;', () => {
    expect(esc('<script>')).toBe('&lt;script&gt;');
  });

  test('escapes > to &gt;', () => {
    expect(esc('a > b')).toBe('a &gt; b');
  });

  test('escapes all five characters in one string', () => {
    expect(esc('<a href="test" data-x=\'1\'>AT&T</a>')).toBe(
      '&lt;a href=&quot;test&quot; data-x=&#39;1&#39;&gt;AT&amp;T&lt;/a&gt;'
    );
  });

  test('returns empty string for null', () => {
    expect(esc(null)).toBe('');
  });

  test('returns empty string for undefined', () => {
    expect(esc(undefined)).toBe('');
  });

  test('returns empty string for empty string', () => {
    expect(esc('')).toBe('');
  });

  test('returns clean string unchanged when no special chars', () => {
    expect(esc('ML Engineer')).toBe('ML Engineer');
  });
});

// ── highlight — null/empty guards ────────────────────────────────────────────

describe('highlight — null/empty guards', () => {
  test('returns esc(text) when query is empty string', () => {
    expect(highlight('ML Engineer', '')).toBe('ML Engineer');
  });

  test('returns esc(text) when query is null', () => {
    expect(highlight('ML Engineer', null)).toBe('ML Engineer');
  });

  test('returns esc(text) when query is undefined', () => {
    expect(highlight('ML Engineer', undefined)).toBe('ML Engineer');
  });

  test('returns empty string when text is null', () => {
    expect(highlight(null, 'python')).toBe('');
  });

  test('returns empty string when text is empty string', () => {
    expect(highlight('', 'python')).toBe('');
  });

  test('returns empty string when both text and query are null', () => {
    expect(highlight(null, null)).toBe('');
  });
});

// ── highlight — basic matching ────────────────────────────────────────────────

describe('highlight — basic matching', () => {
  test('wraps match in <mark class="search-highlight">', () => {
    expect(highlight('ML Engineer', 'ml')).toBe(
      '<mark class="search-highlight">ML</mark> Engineer'
    );
  });

  test('is case-insensitive', () => {
    expect(highlight('Python Developer', 'python')).toBe(
      '<mark class="search-highlight">Python</mark> Developer'
    );
    expect(highlight('python developer', 'Python')).toBe(
      '<mark class="search-highlight">python</mark> developer'
    );
  });

  test('highlights all occurrences in the string', () => {
    const result = highlight('Python and python and PYTHON', 'python');
    const matches = result.match(/<mark/g) || [];
    expect(matches).toHaveLength(3);
  });

  test('highlights match in the middle of the string', () => {
    const result = highlight('Senior ML Engineer', 'ml');
    expect(result).toContain('<mark class="search-highlight">ML</mark>');
  });

  test('highlights match at start of string', () => {
    const result = highlight('Python Developer', 'Python');
    expect(result).toMatch(/^<mark/);
  });

  test('highlights match at end of string', () => {
    const result = highlight('Senior Python', 'Python');
    expect(result).toMatch(/<\/mark>$/);
  });

  test('preserves non-matching surrounding text', () => {
    const result = highlight('I love Python', 'love');
    expect(result).toContain('I ');
    expect(result).toContain(' Python');
  });
});

// ── highlight — XSS safety ────────────────────────────────────────────────────

describe('highlight — XSS safety (esc applied before injection)', () => {
  test('HTML in text is escaped before highlighting', () => {
    // "<script>" in title must not produce actual tags
    const result = highlight('<script>alert(1)</script>', 'script');
    expect(result).not.toContain('<script>');
    expect(result).toContain('&lt;');
    expect(result).toContain('&gt;');
  });

  test('& in text is escaped to &amp; before highlighting', () => {
    const result = highlight('AT&T Engineer', 'engineer');
    expect(result).toContain('AT&amp;T');
    expect(result).not.toContain('AT&T');
  });

  test('quotes in text are escaped before highlighting', () => {
    const result = highlight('"Senior" Python Developer', 'python');
    expect(result).toContain('&quot;Senior&quot;');
  });

  test('query with regex special chars is treated literally', () => {
    // "c++" contains "+" which is a regex quantifier — must be escaped
    const result = highlight('C++ Developer', 'c++');
    expect(result).toContain('<mark class="search-highlight">C++</mark>');
  });

  test('query with dot is treated literally (not as regex wildcard)', () => {
    // "node.js" — "." should not match "nodexjs"
    const result = highlight('nodexjs developer', 'node.js');
    expect(result).not.toContain('<mark');
  });

  test('query with brackets is treated literally', () => {
    const result = highlight('React [v18]', '[v18]');
    expect(result).toContain('<mark class="search-highlight">[v18]</mark>');
  });

  test('query with parentheses is treated literally', () => {
    const result = highlight('React (hooks)', '(hooks)');
    expect(result).toContain('<mark class="search-highlight">(hooks)</mark>');
  });
});

// ── highlight — multi-word query ──────────────────────────────────────────────

describe('highlight — multi-word query', () => {
  test('highlights the full phrase when it appears verbatim', () => {
    const result = highlight('Senior Machine Learning Engineer', 'Machine Learning');
    expect(result).toContain('<mark class="search-highlight">Machine Learning</mark>');
  });

  test('does not highlight partial phrase split across words differently', () => {
    // "Machine Learning" as query should only match the exact phrase, not each word
    const result = highlight('Machine is not Learning today', 'Machine Learning');
    expect(result).not.toContain('<mark');
  });
});
