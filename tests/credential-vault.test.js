// tests/credential-vault.test.js
import crypto from 'crypto';
import { encryptCredentials, decryptPayload } from '../lib/credential-vault.js';

// Hand-rolled v1 encryption (100k PBKDF2 iterations) — mirrors the legacy format
// that lives in production credentials.enc today. Used only by tests to verify
// the decrypt path still handles v1 ciphertext after the v2 bump.
function encryptAsV1(data, password) {
  const salt = crypto.randomBytes(16);
  const key = crypto.pbkdf2Sync(password, salt, 100000, 32, 'sha256');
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

const PASSWORD = 'test-master-password-x7Qp';
const SAMPLE = { linkedin: { email: 'a@b.com', password: 'secret123' } };

test('decrypts a v1 payload (100k iterations)', () => {
  const payload = encryptAsV1(SAMPLE, PASSWORD);
  expect(payload.version).toBe(1);
  const decrypted = decryptPayload(payload, PASSWORD);
  expect(decrypted).toEqual(SAMPLE);
});

test('encryptCredentials writes v2 and round-trips via decryptPayload', () => {
  const payload = encryptCredentials(SAMPLE, PASSWORD);
  expect(payload.version).toBe(2);
  const decrypted = decryptPayload(payload, PASSWORD);
  expect(decrypted).toEqual(SAMPLE);
});

test('v1 ciphertext remains decryptable after v2 is the current format', () => {
  // Freeze a v1 payload, then confirm the current decrypt path reads it cleanly
  // — the exact cross-version compat guarantee the version bump needed.
  const legacy = encryptAsV1({ indeed: { email: 'old@b.com', password: 'legacy' } }, PASSWORD);
  const fresh = encryptCredentials({ indeed: { email: 'new@b.com', password: 'shiny' } }, PASSWORD);
  expect(decryptPayload(legacy, PASSWORD)).toEqual({ indeed: { email: 'old@b.com', password: 'legacy' } });
  expect(decryptPayload(fresh, PASSWORD)).toEqual({ indeed: { email: 'new@b.com', password: 'shiny' } });
});

test('wrong password fails to decrypt (GCM auth tag check)', () => {
  const payload = encryptCredentials(SAMPLE, PASSWORD);
  expect(() => decryptPayload(payload, 'wrong-password')).toThrow();
});
