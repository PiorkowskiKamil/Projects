# DevOps Guardian Sweep — 2026-04-17

Scope: .env*, package.json, .gitignore, data/ sizes, logging, health endpoint, backup script, dependency health.

## .gitignore missing .DS_Store rule
- Severity: medium
- Evidence: `grep -E "DS_Store" .gitignore` → no match. `find . -name .DS_Store` shows `./.DS_Store` and `./js/.DS_Store` present on disk (see `git status` untracked `.DS_Store` and `js/.DS_Store`).
- Fix: Add `.DS_Store` (and `**/.DS_Store`) to `.gitignore`, then `git rm --cached` any accidentally tracked ones.
- Effort: S

## .env.example leaks real MASTER_PASSWORD value
- Severity: high
- Evidence: `.env.example:6` → `# MASTER_PASSWORD=getajob` is identical to `.env:4` `MASTER_PASSWORD=getajob`. The committed template is supposed to carry a placeholder, not the real credential vault password.
- Fix: Replace with `# MASTER_PASSWORD=change-me` in `.env.example`; rotate the real password in `.env` since it has been effectively published.
- Effort: S

## npm audit: 6 vulnerabilities (2 high, 4 moderate)
- Severity: high
- Evidence: `npm audit` reports: `basic-ftp` (high, CRLF injection / DoS, transitive via puppeteer), `path-to-regexp` (high, ReDoS, transitive via express 4.x), `@anthropic-ai/sdk` 0.80.0 (moderate, sandbox-escape GHSA-5474-4w2j-mq4c), `axios` via `@mendable/firecrawl-js` (moderate, SSRF), `follow-redirects` (moderate).
- Fix: Run `npm audit fix` for transitive fixes; bump `@anthropic-ai/sdk` to ^0.88.0 (semver-major, review changelog); bump express to 4.21.2+ to clear path-to-regexp.
- Effort: M

## Generated CV/CL output dirs not gitignored
- Severity: medium
- Evidence: `git status` lists untracked `data/cv-preview/` (824K) and `data/cover-letters/`. Neither appears in `.gitignore` (only `data/cvs/` is listed).
- Fix: Add `data/cv-preview/` and `data/cover-letters/` to `.gitignore` alongside `data/cvs/`.
- Effort: S

## Backup script silently skips missing files (no classification-cache)
- Severity: low
- Evidence: `npm run backup` output on disk: "backed up jobs.json / runs.json / company-ratings.json" — no line for `classification-cache.json`. Script at `package.json:11` checks `existsSync` and silently drops the file; `data/classification-cache.json` does not exist but the script gives no warning.
- Fix: Warn via `console.warn` when an expected file is missing so a broken data dir is visible.
- Effort: S

## data/ directory approaching monitored threshold
- Severity: low
- Evidence: `du -sh data/` → 214M; `data/browser-profiles/` alone is 208M (gitignored, fine), but the responsibility note says "warn when > 50MB" — no warning mechanism exists. Also `data/mock-jobs.json` and `data/mock-jobs.js` are 1.4M each (tracked) and duplicate content.
- Fix: Implement size probe in `/api/health` or a pre-scrape hook; drop one of `mock-jobs.json`/`mock-jobs.js` since they duplicate the same mock corpus.
- Effort: M

## Backup script uses CommonJS `require` in an ESM package
- Severity: low
- Evidence: `package.json:2` declares `"type": "module"`; `package.json:11` backup script uses `const fs=require('fs')`. Works only because `node -e` is parsed as CJS by default — fragile if Node changes defaults or if the script is promoted to a file.
- Fix: Rewrite as `scripts/backup.mjs` using ESM imports; reference it from the npm script.
- Effort: S

## No hardcoded API keys in committed code (clean)
- Severity: low
- Evidence: `grep -rE "sk-ant-[a-zA-Z0-9_-]+|api[_-]?key['\"]?\s*[:=]\s*['\"][a-zA-Z0-9]{20,}"` across `*.js/*.json/*.md` (excluding node_modules/.git/backups/data) returned 0 matches.
- Fix: None — continue excluding secrets from code. Keep noting this in future sweeps.
- Effort: S
