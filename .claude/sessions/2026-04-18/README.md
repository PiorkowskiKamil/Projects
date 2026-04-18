# Session log — 2026-04-18

Persistence scaffold for this conversation so work can be resumed if the CLI crashes (known bug: #49865, teammate permission prompts crash the team leader).

## Layout

```
tasks/           One file per task: <NN>-<slug>.md (brief, scope, status, outcome)
dispatches/      One file per agent dispatch: <NN>-<agent>-<slug>.md (prompt sent + full response)
notes.md         Running notes — decisions, blockers, things to follow up
STATE.md         Current state — what's in flight, what's next, last-known-good
```

## Rules

- Before dispatching any agent, write the prompt to `dispatches/<NN>-<agent>-<slug>.md` first.
- After every agent returns, append its full response to the same file.
- Update `STATE.md` whenever a task starts, completes, or changes direction.
- If a crash happens, the next session reads `STATE.md` + latest `dispatches/` + `notes.md` to resume.
