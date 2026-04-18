// Credential Vault — AES-256-GCM encryption/decryption for portal credentials
import { readFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';
import { atomicWriteJsonSync } from './atomic-write.js';
import { log } from './logger.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CREDENTIALS_PATH = join(__dirname, '..', 'data', 'credentials.enc');
const MASTER_PASSWORD = process.env.MASTER_PASSWORD || null;
let credentialCache = null;

// PBKDF2 iteration counts per vault format version.
// v1 = 100,000 (legacy; decrypt-only for backward compat).
// v2 = 600,000 (OWASP 2026 recommendation; all new writes).
const ITERATIONS_V1 = 100000;
const ITERATIONS_V2 = 600000;
const CURRENT_VERSION = 2;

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

export function initCredentialCache() {
  if (!MASTER_PASSWORD) return;
  credentialCache = decryptCredentials(MASTER_PASSWORD);
  if (credentialCache === null) {
    log.error('[vault] Could not decrypt credentials with MASTER_PASSWORD — auto-apply disabled');
    credentialCache = {};
  } else {
    const portals = Object.keys(credentialCache);
    log.info(`[vault] Credentials loaded for: ${portals.length ? portals.join(', ') : '(none)'}`);
  }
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

export { MASTER_PASSWORD, CREDENTIALS_PATH };
