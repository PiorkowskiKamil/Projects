# AI Job Hunter — Permanent Team

This is the project's standing agent team for **reactive QA, bug hunting, and feature delivery**. It is always spawned the same way and always contains the same 3 teammates. When the user references "the team" in this repo, this is what they mean.

**Team name:** `ai-job-hunter`
**Orchestrator:** main Claude session (me)
**Activation mode:** reactive — the orchestrator dispatches tasks to teammates when issues arise. Teammates work, validator signs off, orchestrator reports to user.

## Roster

| Pane | Name | Colour | Agent definition | Mandate |
|---|---|---|---|---|
| 0 | `orchestrator` | white | *(main session)* | Dispatches tasks, reviews reports, talks to user |
| 1 | `engineer` | cyan | `.claude/agents/engineer.md` | All source code: `js/`, `server.js`, `scrapers/`, `appliers/`, `editors/`, `agents/`, `cv-template/`, `tests/` |
| 2 | `validator` | green | `.claude/agents/validator.md` | Audits every engineer & ops-researcher change — functional tests + code review + AI slop catch |
| 3 | `ops-researcher` | magenta | `.claude/agents/ops-researcher.md` | Config, deps, security, data governance, docs, and web research for the team |

Every teammate has `WebFetch` + `WebSearch`.

## Tmux layout (2 columns)

```
┌──────────────────┬──────────────────┐
│                  │   engineer       │
│                  │                  │
│                  ├──────────────────┤
│   orchestrator   │   validator      │
│     (~40%)       │                  │
│                  ├──────────────────┤
│                  │   ops-researcher │
│                  │                  │
└──────────────────┴──────────────────┘
```

- Orchestrator pane: ~40% of window width, full height.
- Teammate column: ~60% width, split into 3 equal-height panes.
- Each pane title is the teammate name; pane border colour is per the roster.
- Each teammate runs its own `claude --dangerously-skip-permissions` instance with its role definition loaded.

## Spawn procedure (orchestrator runs this)

1. Confirm we are in tmux: `tmux display-message -p '#{session_name}:#{window_index}'`
2. Call `TeamCreate({team_name: "ai-job-hunter", ...})` — creates `~/.claude/teams/ai-job-hunter/config.json`.
3. Split current window horizontally 40/60, then split the right column into 3 equal rows.
4. Apply pane titles and border colours per the roster.
5. In each teammate pane, launch `claude --dangerously-skip-permissions "<role prompt>"`. The role prompt tells them to read `.claude/agents/<role>.md`, acknowledge `<role> ready.`, then idle.
6. Wait for each teammate's "ready" signal before dispatching any task.

## Dispatch rules

- **Reactive only.** Dispatch when the user reports a bug, a sweep surfaces a regression, or a specific feature is requested. Do not run teammates on timers.
- **Single-teammate dispatch by default.** Avoid parallel dispatches to all three at once — API throughput under parallel heavy tool-use has caused timeouts in practice. If parallel dispatch is needed, max 2 at a time and keep scopes tight.
- **One file owner.** Each file has exactly one teammate owner per the roster. Cross-boundary changes happen via SendMessage, not by one teammate editing another's files.
- **Nothing is done without validator sign-off.** Engineer and ops-researcher SendMessage the validator after completing a change. Validator must pass before the task is marked complete.
- **Do not tear down.** Team stays alive across sessions per user's global tmux rules, unless explicitly told otherwise.

## How orchestrator communicates with teammates

Teammates run as separate `claude` processes in their tmux panes. Orchestrator uses `tmux send-keys -t <pane> "<prompt>"` (then a separate `Enter` because multi-line prompts require an explicit second submit) to dispatch. Orchestrator reads teammate output via `tmux capture-pane -t <pane>` or file drops into `/tmp/ai-job-hunter-*/` when a structured report is needed.

## Replacing / retiring members

Archived definitions live in `.claude/agents/_archived/`. Do not delete them — they are the audit trail. If a replacement is needed: write the new definition, archive the old one via `git mv`, update this file's roster, update `CLAUDE.md`.

## When *not* to use the team

- Single-file trivial edits the orchestrator can do in one pass
- Pure research questions (use the ops-researcher directly via `/ops-researcher`, not the full team)
- Planning conversations
- Anything where the overhead of teammate dispatch outweighs the benefit
