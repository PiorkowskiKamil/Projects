// Credential Vault — AES-256-GCM encryption/decryption for portal credentials.
// Master password is sourced from the macOS Keychain (preferred) or the
// MASTER_PASSWORD env var (fallback for CI / non-macOS dev). See
// docs/plans/2026-05-05-credential-vault-design.md Section 1.
import { readFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';
import { atomicWriteJsonSync } from './atomic-write.js';
import { log } from './logger.js';
import {
  getKeychainPassword, setKeychainPassword,
  KEYCHAIN_SERVICE, KEYCHAIN_ACCOUNT
} from './keychain.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CREDENTIALS_PATH = join(__dirname, '..', 'data', 'credentials.enc');

// PBKDF2 iteration counts per vault format version.
// v1 = 100,000 (legacy; decrypt-only for backward compat).
// v2 = 600,000 (OWASP 2026 recommendation; all new writes).
const ITERATIONS_V1 = 100000;
const ITERATIONS_V2 = 600000;
const CURRENT_VERSION = 2;

let credentialCache = null;
// Active master password held in memory after a successful unlock. Used by
// writer paths (saveCredentialsToDisk) so callers don't have to know whether
// the password came from Keychain or env. Null until init succeeds.
let activeMasterPassword = null;

function iterationsForVersion(version) {
  if (version === 2) return ITERATIONS_V2;
  return ITERATIONS_V1;
}

function deriveKey(password, salt, iterations) {
  return crypto.pbkdf2Sync(password, salt, iterations, 32, 'sha256');
}

export function encryptCredentials(data, password) {
  const salt = crypto.randomBytes(16);
  const key = deriveKey(password, salt, ITERATIONS_V2);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = JSON.stringify(data);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    version: CURRENT_VERSION,
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    ciphertext: encrypted.toString('base64')
  };
}

// Decrypt an already-parsed payload. Picks iteration count based on `stored.version`
// (defaults to v1 when absent). Exported so tests / other readers can verify
// both legacy v1 and current v2 payloads without going through the disk path.
export function decryptPayload(stored, password) {
  const salt = Buffer.from(stored.salt, 'base64');
  const iv = Buffer.from(stored.iv, 'base64');
  const tag = Buffer.from(stored.tag, 'base64');
  const ciphertext = Buffer.from(stored.ciphertext, 'base64');
  const iterations = iterationsForVersion(stored.version || 1);
  const key = deriveKey(password, salt, iterations);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return JSON.parse(decrypted.toString('utf8'));
}

export function decryptCredentials(password) {
  if (!existsSync(CREDENTIALS_PATH)) return {};
  try {
    const stored = JSON.parse(readFileSync(CREDENTIALS_PATH, 'utf-8'));
    return decryptPayload(stored, password);
  } catch (err) {
    log.error('[vault] Failed to decrypt credentials:', err.message);
    return null;
  }
}

export function saveCredentialsToDisk(data, password) {
  mkdirSync(dirname(CREDENTIALS_PATH), { recursive: true });
  const encrypted = encryptCredentials(data, password);
  atomicWriteJsonSync(CREDENTIALS_PATH, encrypted);
}

// Resolve the master password — Keychain first, env var fallback.
// Returns { password, source } or { password: null, source: null } if neither.
async function resolveMasterPassword() {
  try {
    const fromKeychain = await getKeychainPassword(KEYCHAIN_SERVICE, KEYCHAIN_ACCOUNT);
    if (fromKeychain) return { password: fromKeychain, source: 'keychain' };
  } catch (err) {
    log.warn('[vault] Keychain read failed, falling back to env var:', err.message);
  }
  if (process.env.MASTER_PASSWORD) {
    return { password: process.env.MASTER_PASSWORD, source: 'env' };
  }
  return { password: null, source: null };
}

export async function initCredentialCache() {
  const { password, source } = await resolveMasterPassword();

  if (!password) {
    log.warn('[vault] No master password available (Keychain empty, MASTER_PASSWORD unset) — auto-apply disabled. Set vault password to enable.');
    credentialCache = {};
    activeMasterPassword = null;
    return;
  }

  const decrypted = decryptCredentials(password);
  if (decrypted === null) {
    log.error(`[vault] Could not decrypt credentials with master password from ${source} — auto-apply disabled`);
    credentialCache = {};
    activeMasterPassword = null;
    return;
  }

  credentialCache = decrypted;
  activeMasterPassword = password;
  const portals = Object.keys(credentialCache);
  log.info(`[vault] Credentials loaded from ${source} for: ${portals.length ? portals.join(', ') : '(none)'}`);

  // If we unlocked via env var, optionally persist to Keychain so future runs
  // are unattended. Gated behind an explicit flag — never silently leak a
  // test/CI password into the user's real Keychain.
  if (source === 'env' && process.env.VAULT_PERSIST_TO_KEYCHAIN === '1') {
    try {
      await setKeychainPassword(KEYCHAIN_SERVICE, KEYCHAIN_ACCOUNT, password);
      log.info('[vault] Master password persisted to Keychain (VAULT_PERSIST_TO_KEYCHAIN=1)');
    } catch (err) {
      log.warn('[vault] Failed to persist master password to Keychain:', err.message);
    }
  }
}

// Re-key the vault: encrypt the existing cache with `newPassword`, write to
// disk, store the new password in Keychain, refresh in-memory state. This is
// the entry point for the future "Set vault password" UI prompt.
export async function setMasterPassword(newPassword) {
  if (typeof newPassword !== 'string' || newPassword.length === 0) {
    throw new Error('setMasterPassword: password must be a non-empty string');
  }
  const data = credentialCache || {};
  saveCredentialsToDisk(data, newPassword);
  await setKeychainPassword(KEYCHAIN_SERVICE, KEYCHAIN_ACCOUNT, newPassword);
  activeMasterPassword = newPassword;
  credentialCache = data;
  log.info('[vault] Master password updated and stored in Keychain');
}

export function getCredentials(portal) {
  if (!credentialCache) return null;
  return credentialCache[portal] || null;
}

export function getCredentialCache() {
  return credentialCache;
}

export function setCredentialCache(cache) {
  credentialCache = cache;
}

// Active master password — null when vault is locked (no Keychain entry,
// no env var, or decrypt failed). Callers that need to re-encrypt should
// guard on this rather than reading process.env directly.
export function getMasterPassword() {
  return activeMasterPassword;
}

// Test-only hook: reset module state between tests. Not part of the public API.
export function __resetForTests() {
  credentialCache = null;
  activeMasterPassword = null;
}

export { CREDENTIALS_PATH };
