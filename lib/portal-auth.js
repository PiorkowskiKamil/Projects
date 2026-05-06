// Per-portal login module — Section 2 of the credential vault rebuild.
// See docs/plans/2026-05-05-credential-vault-design.md.
//
// Public surface:
//   LOGIN_FNS                 — Map<portal, async (page, creds) => Result>
//   class LoginError extends Error
//   loginToPortal(page, portal, creds)
//   humanType(page, selector, text)
//   waitForMarker(page, selector, timeout)
//   captureLoginEvidence(page, portal, stage)
//
// Section 2 scope is pracuj only; other portals queue after pracuj proves stable.
import { loginPracuj } from './portal-auth/pracuj.js';

export {
  LoginError,
  humanType,
  waitForMarker,
  captureLoginEvidence
} from './portal-auth/_helpers.js';

export const LOGIN_FNS = new Map();
// Register both the short key (used by lib/portal-auth/<name>.js basename) and
// the canonical portal id used by the orchestrator + server.js (`pracuj.pl`).
LOGIN_FNS.set('pracuj', loginPracuj);
LOGIN_FNS.set('pracuj.pl', loginPracuj);

// loginToPortal(page, portal, creds) — looks up the portal's login fn in
// LOGIN_FNS, throws if missing, otherwise calls and returns
// `{ status, evidence }`. The login fn may throw LoginError; we let it
// propagate (caller decides whether to surface for human review).
export async function loginToPortal(page, portal, creds) {
  const fn = LOGIN_FNS.get(portal);
  if (!fn) {
    throw new Error(`No login function registered for portal "${portal}"`);
  }
  return fn(page, creds);
}
