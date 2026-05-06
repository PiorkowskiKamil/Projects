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
// Section 2 scope is pracuj first, with linkedin/justjoin/rocketjobs/nofluffjobs
// joining once pracuj soaked. Real selector tuning happens at first soak per portal.
import { loginPracuj } from './portal-auth/pracuj.js';
import { loginLinkedin } from './portal-auth/linkedin.js';
import { loginJustjoin } from './portal-auth/justjoin.js';
import { loginRocketjobs } from './portal-auth/rocketjobs.js';
import { loginNofluffjobs } from './portal-auth/nofluffjobs.js';

export {
  LoginError,
  humanType,
  waitForMarker,
  captureLoginEvidence
} from './portal-auth/_helpers.js';

export const LOGIN_FNS = new Map();
// Register both the short key (basename of lib/portal-auth/<name>.js) and the
// canonical portal id used by the orchestrator + server.js (e.g. `pracuj.pl`).
LOGIN_FNS.set('pracuj', loginPracuj);
LOGIN_FNS.set('pracuj.pl', loginPracuj);
LOGIN_FNS.set('linkedin', loginLinkedin);
LOGIN_FNS.set('linkedin.com', loginLinkedin);
LOGIN_FNS.set('justjoin', loginJustjoin);
LOGIN_FNS.set('justjoin.it', loginJustjoin);
LOGIN_FNS.set('rocketjobs', loginRocketjobs);
LOGIN_FNS.set('rocketjobs.pl', loginRocketjobs);
LOGIN_FNS.set('nofluffjobs', loginNofluffjobs);
LOGIN_FNS.set('nofluffjobs.com', loginNofluffjobs);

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
