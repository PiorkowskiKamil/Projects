// agents/validator.js

export const FORBIDDEN_PHRASES = [
  'production-grade', 'production-quality', 'production-ready',
  'architected', 'founding engineer', 'end-to-end ownership',
  'agentic', 'cloud-deployed', 'cloud-hosted'
];

export function validateCV(cvText) {
  if (!cvText || typeof cvText !== 'string') {
    return {
      passed: false,
      violations: [{
        rule: 'invalid_input',
        location: 'top',
        detail: 'CV text is missing or not a string',
        fix: 'Pass a non-empty string to validateCV().'
      }]
    };
  }

  const violations = [];
  const lines = cvText.split('\n');

  // Track sections
  let inSummary = false;
  let summaryLines = 0;
  let currentRole = null;
  let roleBulletCount = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // Detect PROFESSIONAL SUMMARY section
    if (/^(PROFESSIONAL SUMMARY|PODSUMOWANIE)/.test(trimmed)) {
      inSummary = true;
      summaryLines = 0;
      continue;
    }

    // Count summary lines (non-empty, until next ALL-CAPS section)
    if (inSummary) {
      if (trimmed === '') continue;
      if (/^[A-Z][A-Z\s\/\-|]+$/.test(trimmed)) {
        // End of summary — check line count
        if (summaryLines !== 2) {
          violations.push({
            rule: 'summary_line_count',
            location: 'PROFESSIONAL SUMMARY',
            detail: `Found ${summaryLines} lines, expected exactly 2`,
            fix: 'Rewrite the summary to exactly 2 concise lines.'
          });
        }
        inSummary = false;
      } else {
        summaryLines++;
        continue;
      }
    }

    // Detect role headers (ALL-CAPS line with | or — separators, or all-caps words)
    if (/^[A-Z][A-Z\s\/\-]+(\s*\||\s*—|\s*at\s)/.test(trimmed)) {
      // Close previous role
      if (currentRole && roleBulletCount < 3) {
        violations.push({
          rule: 'bullets_per_role',
          location: currentRole,
          detail: `Found ${roleBulletCount} bullets, min is 3`,
          fix: 'Add more bullets — each role must have at least 3 distinct achievements.'
        });
      }
      currentRole = trimmed;
      roleBulletCount = 0;
      continue;
    }

    // Count bullets in current role
    if (trimmed.startsWith('- ') && currentRole) {
      roleBulletCount++;
      const words = trimmed.replace(/^-\s*/, '').split(/\s+/).filter(Boolean);
      if (words.length > 15) {
        violations.push({
          rule: 'bullet_word_count',
          location: `Line ${i + 1}: "${trimmed.slice(0, 60)}..."`,
          detail: `${words.length} words (max 15)`,
          fix: 'Shorten to ≤15 words by cutting filler and keeping only outcome + method.'
        });
      }
    }

    // Forbidden inflation phrases (case-insensitive)
    const lowerLine = trimmed.toLowerCase();
    for (const phrase of FORBIDDEN_PHRASES) {
      if (lowerLine.includes(phrase)) {
        violations.push({
          rule: 'forbidden_phrase',
          location: `Line ${i + 1}`,
          detail: `Contains forbidden phrase: "${phrase}"`,
          fix: `Remove or replace "${phrase}" with a specific, evidence-backed description.`
        });
      }
    }

    // Solo-developer collaboration inflation (internal team language only)
    if (/(collaborated|worked) with (the\s+)?(team|teams|backend|frontend|engineers|developers|colleagues|peers)\b/i.test(trimmed)) {
      violations.push({
        rule: 'collaboration_inflation',
        location: `Line ${i + 1}: "${trimmed.slice(0, 60)}"`,
        detail: 'Claims team collaboration — verify candidate was not a solo developer',
        fix: 'Replace with solo-accurate phrasing: "Built [feature] as sole developer" or remove claim.'
      });
    }

    // Markdown leak
    if (/\*\*|__|#{2,}|\*[^*]/.test(trimmed)) {
      violations.push({
        rule: 'markdown_leak',
        location: `Line ${i + 1}: "${trimmed.slice(0, 60)}"`,
        detail: 'Markdown formatting detected in plain-text CV',
        fix: 'Remove all markdown symbols. Use plain text only.'
      });
    }
  }

  // Close last role if needed
  if (currentRole && roleBulletCount < 3) {
    violations.push({
      rule: 'bullets_per_role',
      location: currentRole,
      detail: `Found ${roleBulletCount} bullets, min is 3`,
      fix: 'Add more bullets — each role must have at least 3 distinct achievements.'
    });
  }

  return { passed: violations.length === 0, violations };
}
