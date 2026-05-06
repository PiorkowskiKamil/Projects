// Session Manager — Section 3 of the credential vault rebuild.
// See docs/plans/2026-05-05-credential-vault-design.md.
//
// Public API:
//   getSession(portal) -> { page, browser, freshLogin }
//   releaseSession(portal)
//   getAuthStats() -> { <portal>: { logins: [iso, ...] } }
//   __resetForTests()
//
// Owns the answer to "is portal X logged in right now?" so that callers
// (appliers/orchestrator.js, editors/sync-orchestrator.js) don't reinvent
// auth plumbing per portal. Section 3 wires pracuj only; the legacy
// getCredentials/getBrowser callback path stays for the other 4 portals
// until their login modules ship.
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { existsSync, readFileSync } from 'fs';
import { atomicWriteJsonSync } from './atomic-write.js';
import { launchForLogin } from './browser.js';
import { loginToPortal, LoginError } from './portal-auth.js';
import { getCredentials } from './credential-vault.js';
import { log } from './logger.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const AUTH_STATS_PATH = join(__dirname, '..', 'data', 'auth-stats.json');
const PROFILES_DIR = join(__dirname, '..', 'data', 'browser-profiles');

const SESSION_VERIFY_TTL_MS = 5 * 60 * 1000;
const RATE_LIMIT_WINDOW_MS = 24 * 60 * 60 * 1000;
const MAX_LOGINS_PER_WINDOW = 3;

const sessions = new Map();
// Per-portal in-flight promise. Coalesces concurrent getSession() callers so
// only one Chromium instance is launched against a given userDataDir at a
// time — two browsers on the same profile dir corrupt the profile.
const inflight = new Map();

function profileDir(portal) {
  return join(PROFILES_DIR, portal);
}

function readAuthStats() {
  if (!existsSync(AUTH_STATS_PATH)) return {};
  try {
    return JSON.parse(readFileSync(AUTH_STATS_PATH, 'utf-8')) || {};
  } catch (err) {
    log.warn('[session-manager] auth-stats parse failed, treating as empty:', err.message);
    return {};
  }
}

function writeAuthStats(stats) {
  atomicWriteJsonSync(AUTH_STATS_PATH, stats);
}

function freshLoginCount(stats, portal) {
  const now = Date.now();
  const logins = stats[portal]?.logins || [];
  return logins.filter(iso => {
    const t = Date.parse(iso);
    return Number.isFinite(t) && now - t < RATE_LIMIT_WINDOW_MS;
  }).length;
}

function recordFreshLogin(portal) {
  const stats = readAuthStats();
  const now = Date.now();
  const existing = (stats[portal]?.logins || []).filter(iso => {
    const t = Date.parse(iso);
    return Number.isFinite(t) && now - t < RATE_LIMIT_WINDOW_MS;
  });
  existing.push(new Date(now).toISOString());
  stats[portal] = { logins: existing };
  writeAuthStats(stats);
}

async function ensureBrowser(portal) {
  const cached = sessions.get(portal);
  if (cached?.browser?.isConnected?.() && cached?.page) {
    return { browser: cached.browser, page: cached.page };
  }
  const { browser, page } = await launchForLogin(profileDir(portal));
  // If the user closes the visible window, evict the cache so the next
  // getSession() relaunches instead of handing back a dead browser.
  try {
    browser.on?.('disconnected', () => { sessions.delete(portal); });
  } catch {}
  return { browser, page };
}

export async function getSession(portal) {
  const cached = sessions.get(portal);
  if (cached && Date.now() - cached.lastVerifiedAt < SESSION_VERIFY_TTL_MS) {
    return { page: cached.page, browser: cached.browser, freshLogin: false };
  }

  const pending = inflight.get(portal);
  if (pending) return pending;

  const promise = (async () => {
    const stats = readAuthStats();
    if (freshLoginCount(stats, portal) >= MAX_LOGINS_PER_WINDOW) {
      const err = new Error(`auth_rate_limited: ${portal} hit ${MAX_LOGINS_PER_WINDOW} fresh logins in 24h`);
      err.code = 'auth_rate_limited';
      err.portal = portal;
      throw err;
    }

    const creds = getCredentials(portal);
    const { browser, page } = await ensureBrowser(portal);

    let result;
    try {
      result = await loginToPortal(page, portal, creds);
    } catch (err) {
      if (err instanceof LoginError) throw err;
      log.error(`[session-manager] login attempt for ${portal} threw:`, err.message);
      throw err;
    }

    const freshLogin = result.status === 'ok';
    if (freshLogin) {
      recordFreshLogin(portal);
    }

    sessions.set(portal, {
      browser,
      page,
      lastVerifiedAt: Date.now(),
      portal
    });

    return { page, browser, freshLogin };
  })();

  inflight.set(portal, promise);
  try {
    return await promise;
  } finally {
    inflight.delete(portal);
  }
}

// Release the session-manager's tracking for `portal` without closing the
// browser. Browsers are persistent (userDataDir) and shared across the
// process — closing one would invalidate any concurrent caller. The next
// getSession() call rebuilds the cache entry on demand.
export async function releaseSession(portal) {
  sessions.delete(portal);
  inflight.delete(portal);
}

export function getAuthStats() {
  return readAuthStats();
}

// Test-only hook. Not part of the public API.
export function __resetForTests() {
  sessions.clear();
  inflight.clear();
}
