# Task 10 — Regenerate 7 CVs against updated bullet pool

## Request
User: "B" — after task 09 (Fixing_Descriptions team review) applied +5 bullet changes across the pool, regenerate the 7 existing CVs so the stronger bullets flow through.

## Pool changes since last generation
Bullet pool at `/Users/nagato98/code/PiorkowskiKamil/Rag Setup/vault/wiki/kamil-bullet-pool.json`:
- nordea-it-service-desk: 6 → 8 (+AD password resets, +security procedures, new tags: sla/mfa/vpn/licensing/l1/identity/security)
- databroker: 6 → 6 (replaced duplicate with Kibana log analysis, new tags: confluence/kibana/debugging/logs/technical)
- blockchain-automation: 14 → 16 (NFT investment research, early-licence distribution, tightened existing; new tags: solana/kpi/performance/rpc/discord/token-sale/nft/investment/licensing)
- memecoin-b2b: 6 → 8 (flagship commission bullet, sole-communicator, 5-person seat; rewrote with real offering: anti-bot/project-security/consulting; new tags: sales/anti-bot/consulting/commission/communication)
- trading-education: 4 → 3 (tightened gap role)
- o2-debt: unchanged (SHELVED — don't include in any config roles list)
- nhs-covid: 3 rewrites applied (Test-and-Trace now named)

## Scope
1. Regenerate all 7 `*-most-recent.json` PDFs via `node cv-template/generate.mjs --config <path> --lang en`.
2. Preflight gate (task 08) will auto-run per `generate.mjs` hook — confirm all 7 pass.
3. For each CV, verify the new bullets actually made it into the output (e.g., nordea CV should now show AD password resets or MFA somewhere; memecoin CV should show commission).
4. If any config references `o2-debt` in `roles`, flag and remove (per Fork B decision).
5. Report per-CV deltas.

## Out of scope
- Don't edit the pool.
- Don't rewrite configs beyond removing o2-debt if present.
- Don't change the preflight thresholds.
- Don't touch datafuze.json.

## Status
Dispatching cv-specialist.
