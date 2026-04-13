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

function deriveKey(password, salt) {
  return crypto.pbkdf2Sync(password, salt, 100000, 32, 'sha256');
}

export function encryptCredentials(data, password) {
  const salt = crypto.randomBytes(16);
  const key = deriveKey(password, salt);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = JSON.stringify(data);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    version: 1,
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    ciphertext: encrypted.toString('base64')
  };
}

export function decryptCredentials(password) {
  if (!existsSync(CREDENTIALS_PATH)) return {};
  try {
    const stored = JSON.parse(readFileSync(CREDENTIALS_PATH, 'utf-8'));
    const salt = Buffer.from(stored.salt, 'base64');
    const iv = Buffer.from(stored.iv, 'base64');
    const tag = Buffer.from(stored.tag, 'base64');
    const ciphertext = Buffer.from(stored.ciphertext, 'base64');
    const key = deriveKey(password, salt);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return JSON.parse(decrypted.toString('utf8'));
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
