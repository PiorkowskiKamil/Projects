# Research: macOS Keychain via `security` CLI as Vault Unlock Mechanism

**Date:** 2026-05-05
**Author:** ops-researcher
**Project:** ai-job-hunter — credential vault rebuild (Section 1 of `docs/plans/2026-05-05-credential-vault-design.md`)
**Status:** Research complete. Recommendations at bottom.

---

## Scope

**In scope:**
- `security(1)` CLI flags for `add-generic-password` and `find-generic-password` relevant to unattended-startup vault unlock.
- Headless / SSH behavior, error codes, recovery paths.
- Cross-platform fallback API names (Linux libsecret, Windows DPAPI/cmdkey) — names only, no implementation.
- Native-module alternatives (`keytar`, `@napi-rs/keyring`) — confirm or challenge the "CLI shells out, no native deps" choice.
- FileVault locked-at-boot recovery flow.

**Out of scope:**
- Implementation of cross-platform paths.
- iCloud Keychain sync configuration (default = local only, per design doc).
- Touch ID / biometric integration (no third-party Swift binary; macOS `security` does not natively gate on Touch ID).
- Bypass of macOS GUI auth via private Security framework APIs.

---

## Sources

All accessed 2026-05-05.

1. SS64 — `security` command reference: https://ss64.com/mac/security.html
2. SS64 — `add-generic-password` flag table: https://ss64.com/mac/security-password.html
3. Scripting OS X — *Get Password from Keychain in Shell Scripts* (Armin Briegel, 2021-04): https://scriptingosx.com/2021/04/get-password-from-keychain-in-shell-scripts/
4. Apple Developer Forums — "Unlock keychain on headless system…": https://developer.apple.com/forums/thread/690665
5. Apple Developer Forums — "Using special character as password for keychain via security": https://developer.apple.com/forums/thread/765269
6. Apple Developer Forums — "Keychain error -25308": https://developer.apple.com/forums/thread/97091
7. oldeucryptoboi (Substack) — *Using Claude Code CLI Over SSH: Fixing the macOS Keychain Problem*: https://oldeucryptoboi.substack.com/p/using-claude-code-cli-over-ssh-fixing
8. anthropics/claude-code issue #44028 — "OAuth login flow unusable over SSH on macOS — Keychain inaccessible": https://github.com/anthropics/claude-code/issues/44028
9. dev.to — *macOS Tahoe Broke Keychain CLI Reads*: https://dev.to/euda1mon1a/macos-tahoe-broke-keychain-cli-reads-novel-findings-from-an-ai-agent-deployment-2p3o
10. Brooooooklyn/keyring-node (`@napi-rs/keyring`): https://github.com/Brooooooklyn/keyring-node
11. atom/node-keytar (archived 2026-03-25): https://github.com/atom/node-keytar
12. Joplin issue #8829 — *Find alternative to keytar package*: https://github.com/laurent22/joplin/issues/8829
13. Ubuntu manpage — `secret-tool(1)`: https://manpages.ubuntu.com/manpages/focal/man1/secret-tool.1.html
14. ManKier — `secret-tool` reference: https://www.mankier.com/1/secret-tool
15. Microsoft Learn — `cmdkey` command: https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/cmdkey
16. Jeff Geerling — *Manage Macs with FileVault remotely in Tahoe* (2025): https://www.jeffgeerling.com/blog/2025/you-can-finally-manage-macs-filevault-remotely-tahoe/
17. Jan-Piet Mens — *Storing generic passwords in macOS' keychain* (2021-04): https://jpmens.net/2021/04/18/storing-passwords-in-macos-keychain/

---

## Findings

### 1. `add-generic-password` — minimum non-interactive write, `-A` vs `-T`

**Minimum non-interactive write:**

```
security add-generic-password \
  -s ai-job-hunter \
  -a vault-master \
  -w "$PASSWORD" \
  -U
```

- `-s` service, `-a` account, `-w` password value (UTF-8). `-U` updates if entry already exists (idempotent — without it, second call errors).
- The password lives in argv, which is visible in `ps` for the duration of the call. For higher-paranoia setups read from a tempfile or pipe and use `security -i` interactive mode. For our use case (one-time setup prompt) the argv exposure window is sub-second and acceptable.

**`-A` vs `-T` — the access-control flags:**

| Flag | Effect | Prompt on read? |
|---|---|---|
| (neither) | Only the creating process gets default ACL access. Any other process triggers the GUI "claude is trying to access" prompt. | Yes, every read by a different process. |
| `-A` | "Allow any application to access this item without warning." Marked **insecure, not recommended** in the man page. | No prompt, ever. |
| `-T <path>` | Whitelist a specific binary. Repeatable. `-T ""` (empty) removes default-creator access. | No prompt for whitelisted binaries; prompt for others. |

**Recommendation for our use case:** `-T /usr/bin/security` is the right choice.

- Avoids the "claude is trying to access" prompt loop on every server boot — the binary doing the read (`/usr/bin/security`) is the binary on the trusted list. Our Node process spawns `security` via `child_process.spawn`, so the trusted-binary check resolves to `security` itself.
- Strictly better than `-A` (which lets any process on the system read it).
- Matches the design doc's spec — Section "Risks", line "Use `-A` flag (always allow for our binary)" — but `-T /usr/bin/security` is more correct and less footgun-prone than blanket `-A`. **Recommend amending the design doc to specify `-T /usr/bin/security` instead of `-A`.**

**Concrete one-time setup invocation:**

```
security add-generic-password \
  -s ai-job-hunter \
  -a vault-master \
  -w "$PASSWORD" \
  -T /usr/bin/security \
  -U \
  -j "AI Job Hunter vault master password" \
  -l "ai-job-hunter vault-master"
```

`-j` adds a comment, `-l` sets the label visible in Keychain Access.app — both are quality-of-life only.

---

### 2. `find-generic-password -w` — read behavior, prompts, Touch ID

**Invocation for our use:**

```
security find-generic-password -s ai-job-hunter -a vault-master -w
```

**Prompt behavior (default, no `-A`/`-T` set):**
- First read by any process other than the creator: macOS shows a SecurityAgent dialog: *"security wants to use the 'login' keychain. Please enter the keychain password."*
- Three buttons: **Deny**, **Allow** (one-shot — re-prompts next call), **Always Allow** (persists ACL — silent thereafter for that binary).
- **Touch ID is NOT a default option** for the `security` CLI. The native dialog only accepts the user's macOS account password. Touch ID for keychain reads requires either Keychain Access.app GUI usage or a third-party Swift binary (e.g. `keymaster`, `keychain-fingerprint`) calling `LAContext` against the Security framework. Out of scope for us.

**Prompt behavior with `-T /usr/bin/security` set at write time:**
- No prompt for any read invoked through `/usr/bin/security`. Silent return of password to stdout.
- This is what we want for unattended boot.

**Per-call vs persistent:** the ACL is persistent — set once at write time, applies to every future read by the trusted binary. No 24h re-prompt.

**Risk:** if the user runs Keychain Access.app and manually edits ACLs, or reinstalls macOS / migrates, the ACL may reset and prompts return. The design doc's "first-run setup prompt" path handles this — re-running the setup is idempotent with `-U`.

---

### 3. Headless / SSH session behavior — error codes, recovery

**Two distinct failure scenarios — must not be confused:**

| Scenario | What's happening | `security` exit | Recovery |
|---|---|---|---|
| **(a)** Keychain locked (e.g. `security lock-keychain` was called, or settings auto-lock enabled). | Login keychain is encrypted-at-rest, no master available. | Exit 36, error `-25308 errSecInteractionNotAllowed` ("User interaction is not allowed"). | `security unlock-keychain -p '<user-password>' login.keychain-db` then retry. |
| **(b)** SSH session, no GUI (no SecurityAgent), keychain technically unlocked but ACL prompt would be required. | No window server to display the dialog. | Same exit 36 / `-25308`. | Either (i) pre-grant ACL via `-T /usr/bin/security` at write time so no prompt ever fires (our path), or (ii) fall back to file-based secret. |

**For our case:** if we use `-T /usr/bin/security` correctly at one-time-setup, then SSH reads work silently — confirmed by the Scripting OS X article and the SS64 docs. The Anthropic Claude Code SSH bug (issue #44028, source 8) is a separate problem: their app stores tokens with default ACL (no `-T`), so SSH reads always prompt and always fail. We avoid this by setting `-T` correctly.

**Caveat — macOS Tahoe regression (source 9, dev.to article, late 2025/early 2026):** there are reports of `security find-generic-password -w` failing under Tahoe even with proper ACLs in some agent/automation contexts. Status of the bug as of 2026-05-05 is unclear from public sources. We should verify on the actual deploy host before declaring victory.

**Boot-before-login (FileVault):** see Finding 7.

**Failure mode in our code:** spawn `security` via `child_process.execFile` (NOT `exec`, no shell — also matches our project's `execFileNoThrow` discipline) with a 5s timeout, parse exit code, log stderr verbatim. On non-zero, fall back to the `MASTER_PASSWORD` env var path. This matches the design doc's "Do NOT brick the server" rule.

```
// pseudocode (Node)
// import { execFile } from 'node:child_process';
// execFile('/usr/bin/security',
//   ['find-generic-password', '-s', 'ai-job-hunter', '-a', 'vault-master', '-w'],
//   { timeout: 5000 }, (err, stdout, stderr) => { ... });
//
// On err: err.code is the process exit code.
//   44 = errSecItemNotFound
//   36 = errSecInteractionNotAllowed (most common SSH/locked-keychain failure)
//   45 = keychain not found
//   51 = authorization denied
// Fallback order: keychain -> MASTER_PASSWORD env var -> show "Set vault password" UI.
```

Exit-code reference is stable across macOS 10.14 → 26 (Tahoe) — confirmed in source 4.

---

### 4. Password storage format — binary, special chars, newlines

**Encoding:** `security` UTF-8-encodes string passwords supplied via `-w`. Storage is opaque binary blob; retrieval via `-w` returns the exact bytes printed to stdout (per source 5).

**The footgun:** for purely ASCII passwords (which any AES-256 master password we type will be), `-w` round-trips cleanly.

**For non-ASCII / multi-byte / binary content:** retrieval returns hex-encoded output. The fix is the documented `xxd -p -r` pipeline. **Not relevant for our use case** — the master password is user-typed text, ASCII expected.

**Newlines:** `-w` accepts newlines if quoted, but they're a footgun. The trailing newline added by some shells (`echo "$pw"` not `echo -n "$pw"`) gets stored and breaks downstream comparison. Mitigation: `printf '%s' "$pw"` not `echo "$pw"`, and `.trim()` the read result in Node.

**Argv exposure:** `-w "$PASSWORD"` puts the secret on the command line, briefly visible to other users via `ps`. Acceptable for one-time setup; for ongoing automation, prefer `security -i` interactive mode reading from stdin.

**Special chars to test before shipping:** `'`, `"`, `$`, `\`, backtick, newline. Recommend a smoke test that round-trips a password containing all of these, asserting equality.

---

### 5. Linux + Windows fallback — names only

**Linux — libsecret / GNOME Keyring (sources 13, 14):**

```
# Store
secret-tool store --label="ai-job-hunter vault master" \
  service ai-job-hunter account vault-master

# Retrieve
secret-tool lookup service ai-job-hunter account vault-master
```

- Daemon: `gnome-keyring-daemon` or `kwalletd` (KDE).
- Headless servers without DBus session typically don't have it running — same FileVault-style problem on a different OS. Common workaround: `pass` (gpg-based) instead.
- Package: `libsecret-tools` on Debian/Ubuntu.

**Windows — Credential Manager (source 15):**

```
REM Store
cmdkey /generic:ai-job-hunter /user:vault-master /pass:<password>
```

- `cmdkey` is **write-only** via CLI. Reading requires PowerShell + `[Windows.Security.Credentials.PasswordVault]` (WinRT) or P/Invoke to `advapi32!CredRead`.
- Underlying API: **DPAPI** (Data Protection API), per-user encryption.

**Implementation note for design doc:** if we ever go cross-platform, the cleanest approach is **not** to maintain three CLI shellouts. It's to drop the shellout-only constraint and use `@napi-rs/keyring` (see Finding 6) which abstracts all three. Until then, document `secret-tool` and `cmdkey` as the names and stop there.

---

### 6. Prior art in Node — keytar status, `@napi-rs/keyring`, our CLI choice

**keytar (atom/node-keytar):** Archived by Atom team **2026-03-25**. Officially deprecated. No new releases. Was the dominant Node keychain wrapper for ~8 years (used by VS Code, Slack, Discord, Joplin, Element, etc).

**Why keytar died:**
- Native bindings (node-gyp + Objective-C/C++) — break on every Node major bump.
- Painful Apple Silicon transition (rosetta vs native arm64 prebuilds).
- Atom EOL'd → maintainer interest gone.

**Successor — `@napi-rs/keyring` (Brooooooklyn/keyring-node, source 10):**
- Rust core (`keyring-rs`), Node bindings via `napi-rs`. Prebuilt binaries for darwin-x64/arm64, linux-x64/arm64-gnu/musl, win32-x64/arm64.
- "100% compatible node-keytar alternative" — same `setPassword/getPassword/deletePassword/findCredentials` API.
- No `node-gyp` invocation in normal install path (prebuilt binary download).
- Active in 2026, used by ElectronVue ecosystem and Joplin's migration target (issue #8829).

**Our choice — `security` CLI shellout — confirm or challenge:**

| Criterion | CLI shellout (current plan) | `@napi-rs/keyring` |
|---|---|---|
| Native deps in npm install | Zero | Prebuilt binary (no compile, but a binary blob) |
| macOS compatibility | Native — same as Apple's tool | Calls Security framework directly via Rust FFI |
| Linux/Windows support | Manual per-OS shellout (`secret-tool`, `cmdkey`) | Free — same API |
| `ps`-visible argv leakage | Yes (mitigatable with `-i` stdin) | No |
| Error handling | Parse exit codes + stderr strings (brittle) | Typed Rust errors → JS exceptions |
| Touch ID gate | Not supported by `security` | Not natively, but `keyring-rs` has experimental support |
| Failure mode on macOS update | Stable — `security` is part of OS | Could break on prebuilt-binary mismatch |
| Audit surface | One file calling `child_process.execFile` | One npm dep + its transitive Rust crate graph |

**Verdict:** the CLI choice is **defensible but not obviously superior**. Wins on minimal-deps + audit-surface; loses on argv-leakage + cross-platform path. For a single-user, macOS-only tool with seven portal credentials, CLI shellout is the right call. **If we ever go multi-user or cross-platform, switch to `@napi-rs/keyring` — it's the heir to keytar and is solid.**

Stay with the design doc's plan. No code change.

---

### 7. FileVault locked at boot — recovery flow

**The problem:**
- FileVault keeps `/Users/<me>/` encrypted until the user logs in at the console (or via SSH on Tahoe+).
- The login keychain (`~/Library/Keychains/login.keychain-db`) lives inside that encrypted volume.
- Therefore: **if the Mac reboots without user login, our vault is unreadable until the user physically logs in.**
- Our server (running via `node server.js`, `npm run dev`, or a `launchd` job) cannot start successfully in that window.

**Concrete failure mode for our setup:**
1. Mac reboots overnight (auto-update, power blip, kernel panic).
2. `launchd` (or our auto-start script) fires `node server.js`.
3. `security find-generic-password` returns exit 36 (`errSecInteractionNotAllowed`) or exit 45 (keychain not found) — login keychain is locked because user hasn't logged in.
4. `MASTER_PASSWORD` env var is not set (we removed it).
5. Server starts in degraded mode: vault disabled, auto-apply silently skipped — same broken state as today.

**Recovery flow we should design:**

1. **Don't auto-start the server before user login.** Configure the launch mechanism (launchd `LaunchAgent`, not `LaunchDaemon` — LaunchAgent runs in the user session, fires after login). This is the most robust fix.
2. **Health check + retry loop.** If the vault unlock fails, log clearly and re-poll Keychain every 60s. Once user logs in and keychain unlocks, the next poll succeeds and the server self-recovers without restart.
3. **macOS Tahoe (26) remote-unlock path** (source 16, Jeff Geerling 2025): SSH-based pre-login FileVault unlock now works — user can SSH in, type their account password, machine unlocks fully. Means a remote auto-recovery script (e.g. user iPhone Shortcuts → SSH unlock command on schedule) is now feasible. **Defer to user — this is opt-in convenience, not core path.**
4. **Document the failure mode in CLAUDE.md.** Currently undocumented — users will hit it once and panic.

**Recommended path for the rebuild:**
- Ship the server as a `LaunchAgent` (per-user, post-login), not a `LaunchDaemon`. This sidesteps the FileVault issue entirely for normal-operation reboots.
- Add a `health.vault: ok | locked | absent | error` status to `/api/health` so we can see the state without reading logs.
- Retry loop on the server side — don't crash, don't proceed without vault, do poll silently every 60s.

**Rejected alternative:** Storing the vault on a non-FileVault-encrypted boot partition. That defeats the entire reason for using Keychain in the first place — anyone with disk access reads it.

---

## Open Questions

1. **macOS Tahoe `security` CLI regression** (source 9): does it affect our `find-generic-password -w` reads under launchd? Need to test on the actual deploy host before declaring done. Add to the validator's smoke test list.
2. **iCloud Keychain sync** — design doc says default = local-only. Confirm: `security add-generic-password` writes to `login.keychain-db`, which by default is **not** synced to iCloud unless user explicitly enables Keychain sync in System Settings. Default is local-only without extra flags. Good — matches design doc's intent.
3. **Should we offer Touch ID** as an opt-in for the one-time vault setup on user request? Would require shipping a small Swift binary or switching to `@napi-rs/keyring`. Punt unless asked.
4. **What's the exact stderr string for "user denied" vs "interaction not allowed"?** Need to write the smoke test to confirm we can distinguish them. Both are exit 36; differ in stderr text.

---

## Devil's Advocate — Counter-arguments

### DA #1: "Just chmod-600 a plaintext file. 5 lines of code, zero macOS lock-in, no FileVault gotcha."

**The argument:** `~/.config/ai-job-hunter/master.txt` with mode 600. Server reads it on boot. No Keychain, no `security` CLI, no SSH issues, no FileVault timing problem. Linux fallback is free (same code).

**Counter to the counter (why we still do Keychain):**
- Anybody running as the user (browser extension running shell, malicious npm postinstall, leaked dev shell) can `cat` the file. Keychain ACL via `-T /usr/bin/security` blocks all of those — only the `security` binary can read.
- **However:** the threat model is weak. Our project is single-user, single-machine, the user already runs random npm packages (60+ direct deps) and Puppeteer-controlled Chromium on the same machine. A malicious npm package owns the box anyway.
- **Verdict:** Keychain is **better, not necessary**. The design doc's argument (lines 67–71 of the design doc) holds, but the gap is smaller than implied. Acceptable to proceed with Keychain. If we ever hit operational pain (FileVault recovery loop, Tahoe regression), the chmod-600 fallback is a 30-minute pivot.

### DA #2: "Use `@napi-rs/keyring` instead of shelling to `security`. Cross-platform free, no argv leakage, typed errors."

**The argument:** drop-in keytar replacement, prebuilt binaries (no compile), gives Linux + Windows for free, fixes the `ps`-visible argv issue, returns proper error objects instead of exit-code parsing.

**Counter (why we stay with CLI):**
- Adds a npm dep with a Rust+napi binary blob. Audit surface widens — if `keyring-rs` has a CVE, we ship it.
- Project is macOS-single-user. Cross-platform support is an unused feature today, and our user (per `.claude/agents/ops-researcher.md`) gates dep additions on "is this really needed?".
- `security` CLI is a stable Apple-shipped binary. `@napi-rs/keyring`'s prebuilt binary could break on Node 24 / macOS 27 in ways we don't control.
- The argv-leakage concern is mitigatable via `security -i` stdin mode.

**Verdict:** stay with CLI for v1. Document `@napi-rs/keyring` as the migration path for cross-platform v2 if/when needed.

### DA #3 (bonus): "Just use `MASTER_PASSWORD` env var with a `.envrc` + direnv. Same UX as Keychain, zero new code."

**The argument:** direnv auto-loads `.envrc` on `cd` into project dir. User sets master password in `.envrc` (chmod 600), it auto-loads. Server reads `process.env.MASTER_PASSWORD`. No vault rebuild needed.

**Counter:**
- `.envrc` is a plaintext file — same threat model as DA #1, no Keychain ACL gating.
- Doesn't help auto-start (launchd doesn't `cd` into a directory).
- Doesn't address the audit's complaint: "MASTER_PASSWORD prompt = friction every restart; in practice often skipped → vault disabled silently." direnv solves the prompt but not the silent-skip problem on launchd.

**Verdict:** rejected. direnv is a developer-shell convenience, not a server-boot mechanism.

---

## Recommendations (3 bullets)

1. **Use `-T /usr/bin/security` (NOT `-A`) at one-time setup.** Trusted-binary ACL is strictly better than blanket allow. Amend design doc Risks-table line "Use `-A` flag" → "Use `-T /usr/bin/security` flag".
2. **Ship as a LaunchAgent (post-login), not a LaunchDaemon.** Sidesteps FileVault-locked-at-boot entirely. Add a 60s vault-unlock retry loop + `/api/health.vault` status field for graceful degradation when keychain is briefly unavailable.
3. **Stay with `security` CLI shellout for v1; document `@napi-rs/keyring` as the v2 migration path** if cross-platform support is ever requested. Smoke-test the special-chars round-trip (`'`, `"`, `$`, `\`, backtick, newline) and the macOS Tahoe regression before declaring complete.
