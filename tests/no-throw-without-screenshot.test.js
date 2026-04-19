// T4.1c — Enforce CLAUDE.md Debugging Discipline rule:
// Every `throw new ApplyError(...)` in appliers/*.js must have a `screenshot:` field
// (or an explicit `screenshotOnError(...)` / `captureError(...)` call in the surrounding
// block) so every failure leaves a visual artifact.
//
// Fails the suite when a NEW non-compliant throw is added. Legacy sites that
// predate the rule (2026-04-19) are enumerated in LEGACY_EXEMPTIONS and grandfathered;
// removing entries from that set (i.e. fixing legacy throws) is always safe.

import { readdirSync, readFileSync } from 'fs';
import { join, resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const APPLIERS_DIR = resolve(__dirname, '..', 'appliers');

// Baseline snapshot of known non-compliant throws as of 2026-04-19.
// Each key is `<filename>:<lineNumber>` referring to the line containing
// `throw new ApplyError`. New sites MUST be compliant; touching these lines
// should also make them compliant (and then be removed from the set below).
const LEGACY_EXEMPTIONS = new Set([
  'base.js:222',
  'base.js:291',
  'bulldogjob.js:18',
  'bulldogjob.js:31',
  'bulldogjob.js:50',
  'bulldogjob.js:108',
  'indeed.js:24',
  'indeed.js:37',
  'indeed.js:71',
  'indeed.js:170',
  'justjoin.js:19',
  'justjoin.js:37',
  'justjoin.js:46',
  'justjoin.js:63',
  'justjoin.js:72',
  'justjoin.js:170',
  'linkedin.js:27',
  'linkedin.js:42',
  'linkedin.js:49',
  'linkedin.js:169',
  'linkedin.js:479',
  'linkedin.js:511',
  'nofluffjobs.js:19',
  'nofluffjobs.js:32',
  'nofluffjobs.js:51',
  'nofluffjobs.js:162',
  'pracuj.js:94',
  'pracuj.js:116',
  'pracuj.js:136',
  'pracuj.js:176',
  'pracuj.js:180',
  'pracuj.js:198',
  // Note: pracuj.js step-2 throws (formerly "Could not find Submit button"
  // and "Pracuj.pl error: ...") were retrofitted with captureStep2Evidence
  // on 2026-04-19 — they now carry screenshot + htmlSnapshot and are dropped
  // from this list.
  'rocketjobs.js:19',
  'rocketjobs.js:31',
  'rocketjobs.js:49',
  'rocketjobs.js:147'
]);

function findNonCompliant() {
  const files = readdirSync(APPLIERS_DIR).filter(f => f.endsWith('.js'));
  const offenders = [];
  for (const file of files) {
    const lines = readFileSync(join(APPLIERS_DIR, file), 'utf8').split('\n');
    for (let i = 0; i < lines.length; i++) {
      if (!lines[i].includes('throw new ApplyError')) continue;
      // Inspect 8 lines after + 1 line before (constructor can span multi-line)
      const window = lines.slice(Math.max(0, i - 1), Math.min(lines.length, i + 10)).join('\n');
      const compliant = window.includes('screenshot:')
        || window.includes('screenshotOnError')
        || window.includes('captureError');
      if (!compliant) offenders.push(`${file}:${i + 1}`);
    }
  }
  return offenders;
}

describe('CLAUDE.md Debugging Discipline', () => {
  test('every throw new ApplyError has a screenshot artifact (new code)', () => {
    const offenders = findNonCompliant();
    const fresh = offenders.filter(key => !LEGACY_EXEMPTIONS.has(key));
    if (fresh.length > 0) {
      const msg = [
        'New throw new ApplyError sites without screenshot artifact:',
        ...fresh.map(o => `  - ${o}`),
        '',
        'Per CLAUDE.md Debugging Discipline: every throw must populate `screenshot:` via',
        'this.screenshotOnError(page, "<stage>") before throwing. If this is a legacy',
        'site, add it to LEGACY_EXEMPTIONS — but prefer fixing it.'
      ].join('\n');
      throw new Error(msg);
    }
  });

  test('LEGACY_EXEMPTIONS stays accurate (no stale entries)', () => {
    const offenders = new Set(findNonCompliant());
    const stale = [...LEGACY_EXEMPTIONS].filter(key => !offenders.has(key));
    if (stale.length > 0) {
      throw new Error(
        'These entries in LEGACY_EXEMPTIONS are no longer needed (throws are now compliant or gone):\n'
        + stale.map(e => `  - ${e}`).join('\n')
        + '\nRemove them from LEGACY_EXEMPTIONS.'
      );
    }
  });
});
