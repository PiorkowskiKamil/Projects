# Credential Vault Rebuild — Design

Date: 2026-05-05
Sequence: 1 of 3 (vault → sync → appliers)
Status: **APPROVED 2026-05-05 — DA pass complete, 5 revisions applied inline**

## Constraint check

- **No Anthropic API spend.** This rebuild involves zero LLM calls. ✅
- **Do it right the first go.** No feature flags. ✅

## Goal

Replace the current MASTER_PASSWORD-per-launch credential vault with an unattended-startup vault that auto-logs-into portals on demand, so neither sync nor applier rebuilds need to invent login plumbing.

Three concrete outcomes (from audit doc line 44):

1. **No manual `MASTER_PASSWORD` per launch.** Server boots and auto-apply works without an interactive prompt or env var.
2. **Auto-login does not depend on cookies surviving.** Cookies are a cache, not a source of truth. If a portal session is missing, expired, or invalidated, the system logs in fresh from stored credentials.
3. **Re-auth happens automatically at session start or on cookie expiry**, transparent to the queue. No user-facing "Capture Session" flow needed for routine runs.

## Context

### Current state (`lib/credential-vault.js`, 105 lines)

- `data/credentials.enc` = AES-256-GCM payload, key derived via PBKDF2 (v2 = 600k iters) from `process.env.MASTER_PASSWORD`.
- `initCredentialCache()` runs once at server boot. If env var missing → `credentialCache` stays null → auto-apply silently disabled.
- `getCredentials(portal)` returns `{ username, password }` from in-memory cache.
- Orchestrators receive `getCredentials` as a callback (see `appliers/orchestrator.js:340`, `editors/sync-orchestrator.js:81`).

### Current login flow (`appliers/base.js:191`)

- Browser launches with persistent `userDataDir` per portal (`data/browser-profiles/<portal>/`).
- Pre-flight check: navigate, look for logged-in markers (e.g. profile menu).
- If logged in → proceed. If not → throw `requires_human_review` and surface a "Capture Session" UI flow.

### Why this is broken (per audit, "works like shit")

- MASTER_PASSWORD prompt = friction every restart; in practice often skipped → vault disabled silently.
- Cookies expire (pracuj ~2h, LinkedIn variable, others unknown) → applier fails → manual re-capture loop.
- No automated re-auth path. Every expiry stops the queue.
- No single owner for "is this portal logged in" — the check is duplicated across 6 appliers + 6 editors.

## Approach

Three changes, layered:

1. **Vault unlock without typed password** — store the encryption key in the macOS Keychain, fetched via `security` CLI on boot.
2. **Per-portal login module** — single `lib/portal-auth.js` with one `loginToPortal(page, portal, creds)` per supported portal. Not duplicated across appliers/editors.
3. **Session manager** — `lib/session-manager.js` owns "is this portal authenticated?" Pre-flight any browser action goes through it; if session is missing/stale, it triggers the login module before yielding the page.

---

## Section 1: Keychain-backed vault unlock

### Mechanism

- On first run only: prompt user once for a password, derive the AES key, encrypt as today, then **store the password (not the derived key) in macOS Keychain** under service `ai-job-hunter`, account `vault-master`.
- `initCredentialCache()` becomes async:
  1. Check Keychain via `security find-generic-password -s ai-job-hunter -a vault-master -w`.
  2. If found → decrypt vault, populate cache, done. No env var required.
  3. If not found → log warning + serve a one-time "Set vault password" UI prompt. Do NOT brick the server.
- `MASTER_PASSWORD` env var stays as a **fallback** only (CI / non-macOS dev). Removing it entirely now would break `npm test` runs that rely on it.

### Why Keychain (not OS-level disk encryption alone)

FileVault encrypts everything when the disk is locked, but plaintext-on-disk is exposed to any process running as the user. Keychain access is per-process and gated by entitlements/passcode; an arbitrary tool reading `~/.config/...` cannot grab the key. This matches how `keytar`-style libraries operate but uses the system `security` binary so we add zero npm dependencies.

### Cheaper alternative considered: chmod-600 file

A plain `~/.config/ai-job-hunter/master.txt` (mode 600) would also remove the env-var requirement and is 5 lines vs Keychain's wrapper module. **Rejected because:** any process running as the user can read it (browser extensions, leaked dev shells, malicious npm postinstall). Keychain gates per-process via macOS entitlements — meaningfully better for a credential cache that holds 7 portal logins. Net cost: one wrapper module + one-time setup prompt. Worth it.

### Migration

- First run after upgrade: vault won't decrypt (no Keychain entry, no env var) → server prompts user to enter the existing MASTER_PASSWORD once → store in Keychain → continue.
- Existing `data/credentials.enc` payload format unchanged. PBKDF2 v2 stays.

### Risks

- **Keychain access prompts on first read.** Acceptable one-time cost.
- **Cross-machine sync.** iCloud Keychain syncs the entry, which may be desirable or not — start with local-only (`security add-generic-password -A`).
- **macOS-only.** Document Linux fallback (libsecret via `secret-tool`) but do not implement until needed.

**Owner:** main session
**Files touched:** `lib/credential-vault.js`, new `lib/keychain.js` wrapper

---

## Section 2: Per-portal login module (`lib/portal-auth.js`)

### Scope

One async login function per portal, registered in a flat `LOGIN_FNS` map (no router abstraction — DA flagged the dispatcher as premature). **5 portals in scope:** `pracuj`, `linkedin`, `justjoin`, `rocketjobs`, `nofluffjobs`. **Excluded:** `bulldogjob` (credential-less per CLAUDE.md), `indeed` (read-only, no login), `gowork` (info-only per audit).

Each portal-specific function:

- Navigates to login URL.
- Detects + handles "already logged in" short-circuit (returns `{ status: 'already' }`).
- Fills credentials with human-like delays (50–150ms keystrokes — conform to `CLAUDE.md` rule).
- Submits, waits for post-login redirect/marker.
- Returns `{ status: 'ok' | 'captcha' | 'mfa' | 'failed', evidence: <screenshot path> }`.

### Captcha / MFA handling

Per `CLAUDE.md` debugging discipline rule #1: every failure path takes a screenshot. If captcha or MFA detected:

- Screenshot saved to `data/errors/<portal>-login-<ts>.png`.
- Throw `LoginError` with `requires_human_review: true`.
- Server surfaces the screenshot + a "Resolve in browser" button that opens the existing puppeteer window for the user to complete (then `loginToPortal` re-runs detection).

This is the **only** human-in-the-loop path. Routine logins are unattended.

### What this replaces

- `appliers/base.js:191`-style ad-hoc login attempts.
- The "Capture Session" UI for normal-case re-auth (kept only as the captcha/MFA escape hatch).
- Per-portal duplicated login logic in `editors/`.

**Owner:** main session, with engineer teammate executing per-portal implementations once design is approved.
**Files created:** `lib/portal-auth.js` (flat `LOGIN_FNS` map + shared helpers), `lib/portal-auth/<portal>.js` × 5

---

## Section 3: Session manager (`lib/session-manager.js`)

### Public API

```js
const session = await getSession(portal);  // returns { page, browser, freshLogin: bool }
await releaseSession(portal);
```

### Internals

- Tracks last-known-good session per portal: `Map<portal, { page, lastVerifiedAt, loginCount }>`.
- Pre-flight: when a caller asks for a session, navigate to a known logged-in URL (e.g. pracuj profile page) and run a logged-in marker check.
- Marker fails → call `loginToPortal(page, portal, getCredentials(portal))`.
- Login fails → throw, surface to caller (orchestrator decides: skip job, bail to human review, etc.).
- Cookie cache via persistent `userDataDir` stays — but is now treated as a cache, not authoritative state.

### Rate-limit guard

Repeated logins on a portal could trip account lockout (LinkedIn especially). Manager enforces:

- Max 3 fresh logins per portal per 24h. Beyond that → throw `auth_rate_limited`, force human review.
- Tracked in `data/auth-stats.json` (new file).

**Owner:** main session
**Files created:** `lib/session-manager.js`, `data/auth-stats.json`
**Files modified:** `appliers/orchestrator.js`, `editors/sync-orchestrator.js` — replace direct `getCredentials` + `getBrowser` calls with `getSession(portal)`.

---

## Migration Path

1. Build Section 1 (Keychain unlock) without touching login flow. Verify `npm test` passes + server boots without env var.
2. Build Section 2 (`portal-auth.js`) in isolation — unit-testable with mock pages, smoke-testable per portal.
3. Build Section 3 (session manager) — wire one applier (pracuj — most-used) end-to-end first.
4. Roll session manager out to remaining 5 appliers + 6 editors only after pracuj proves stable for 24h.
5. Remove `MASTER_PASSWORD` env reading from production paths once Keychain path is verified across all 7 portals (keep test-only path).

## Risks & Counter-arguments (preliminary — formal DA required before code)

| Risk | Mitigation |
|---|---|
| LinkedIn / Pracuj captchas on programmatic login | Captcha → human review escape hatch (Section 2) |
| Account lockout from frequent re-auth | 3-logins-per-24h rate limit (Section 3) |
| Keychain prompt UX on every reboot | Use `-A` flag (always allow for our binary) — set during one-time setup |
| Stored cookies still drift; session manager re-validates every action → slow | Validate at most once per N minutes per portal; cache verified state |
| Master password ends up in Keychain instead of typed — same secret either way | Threat model: physical attacker with unlocked Mac. Keychain doesn't help that case; FileVault does. Acceptable. |
| Devil's advocate: "just keep MASTER_PASSWORD, fix only the cookie problem" | Possible. But audit explicitly says no manual password per launch. Out of scope to revisit. |

**Open question for user:** is iCloud Keychain sync acceptable for the vault password, or should we lock to local-only? Default in this design = local-only.

## Success Criteria

1. Server boots clean with no `MASTER_PASSWORD` env var; vault decrypts via Keychain.
2. Cold-start auto-apply on a job with expired cookies: queue runs to "submitted" (or human-review) without user typing anything.
3. Manual force-expire of pracuj cookies → next queue run logs in transparently within one queue tick.
4. `npm test` passes (existing tests for `decryptPayload`, `encryptCredentials` remain green; new tests cover Keychain wrapper + session manager pre-flight).
5. No portal hits the 3-login-per-24h cap during a full day of normal use.
6. Every login failure leaves a screenshot + DOM dump in `data/errors/` per CLAUDE.md rule #2.
7. **Reauth rate < 1 fresh login per portal per day under normal use**, instrumented in `data/auth-stats.json`. If exceeded, design has failed — sessions are not being cached effectively.

## Out of Scope

- Cross-platform Keychain (Linux libsecret, Windows DPAPI). Document but defer.
- Removing `userDataDir` profile persistence — still useful as a session cache layer.
- Sync subsystem rebuild (next doc, separate sequence step).
- Applier rebuild (final sequence step).

## Files Created / Modified Summary

**New:**
- `lib/keychain.js` — `security` CLI wrapper
- `lib/portal-auth.js` — flat `LOGIN_FNS` map + shared helpers (no router)
- `lib/portal-auth/{pracuj,linkedin,justjoin,rocketjobs,nofluffjobs}.js`
- `lib/session-manager.js`
- `data/auth-stats.json` (runtime)
- `tests/keychain.test.js`, `tests/session-manager.test.js`, `tests/portal-auth-*.test.js`

**Modified:**
- `lib/credential-vault.js` — async init, Keychain-first
- `appliers/orchestrator.js` — `getSession()` instead of `getCredentials` + `getBrowser`
- `editors/sync-orchestrator.js` — same
- `server.js` — remove env-var-required gate; surface "Set vault password" prompt path
- `CLAUDE.md` — drop MASTER_PASSWORD-per-launch requirement note

**Deleted:**
- Nothing in this pass. (Capture Session UI deletion deferred to applier rebuild.)
