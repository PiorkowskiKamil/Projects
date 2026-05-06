// tests/credential-vault-keychain.test.js — covers the Keychain-aware init
// path in lib/credential-vault.js. lib/keychain.js is mocked so we never
// touch the real macOS Keychain.
import { jest } from '@jest/globals';
import { existsSync, unlinkSync, readFileSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CREDENTIALS_PATH = join(__dirname, '..', 'data', 'credentials.enc');

// Per-test mock state for the Keychain wrapper.
let keychainStore = new Map();
const setCalls = [];

jest.unstable_mockModule('../lib/keychain.js', () => ({
  getKeychainPassword: jest.fn(async (service, account) => {
    const key = `${service}::${account}`;
    return keychainStore.has(key) ? keychainStore.get(key) : null;
  }),
  setKeychainPassword: jest.fn(async (service, account, password) => {
    const key = `${service}::${account}`;
    keychainStore.set(key, password);
    setCalls.push({ service, account, password });
  }),
  deleteKeychainPassword: jest.fn(async (service, account) => {
    const key = `${service}::${account}`;
    const had = keychainStore.has(key);
    keychainStore.delete(key);
    return had;
  }),
  KEYCHAIN_SERVICE: 'ai-job-hunter',
  KEYCHAIN_ACCOUNT: 'vault-master'
}));

const vault = await import('../lib/credential-vault.js');

const TEST_PASSWORD = 'kc-test-password-9F2x';
const SAMPLE_DATA = { linkedin: { email: 'a@b.com', password: 'xyz' } };

// Snapshot any pre-existing credentials.enc so we can restore it. The vault
// init path reads from the real file location; we write a controlled fixture
// during each test and restore afterwards.
let originalVaultBytes = null;

beforeAll(() => {
  if (existsSync(CREDENTIALS_PATH)) {
    originalVaultBytes = readFileSync(CREDENTIALS_PATH);
  }
});

afterAll(() => {
  if (originalVaultBytes !== null) {
    // Restore the user's real vault.
    writeFileSync(CREDENTIALS_PATH, originalVaultBytes);
  } else if (existsSync(CREDENTIALS_PATH)) {
    unlinkSync(CREDENTIALS_PATH);
  }
});

beforeEach(() => {
  keychainStore = new Map();
  setCalls.length = 0;
  vault.__resetForTests();
  delete process.env.MASTER_PASSWORD;
  delete process.env.VAULT_PERSIST_TO_KEYCHAIN;
  // Seed a v2-encrypted vault file with TEST_PASSWORD so decrypt paths work.
  vault.saveCredentialsToDisk(SAMPLE_DATA, TEST_PASSWORD);
});

afterEach(() => {
  if (existsSync(CREDENTIALS_PATH)) unlinkSync(CREDENTIALS_PATH);
});

describe('initCredentialCache — Keychain-first path', () => {
  test('decrypts using the password stored in Keychain when present', async () => {
    keychainStore.set('ai-job-hunter::vault-master', TEST_PASSWORD);

    await vault.initCredentialCache();

    expect(vault.getCredentialCache()).toEqual(SAMPLE_DATA);
    expect(vault.getMasterPassword()).toBe(TEST_PASSWORD);
  });

  test('falls back to MASTER_PASSWORD env var when Keychain is empty', async () => {
    process.env.MASTER_PASSWORD = TEST_PASSWORD;

    await vault.initCredentialCache();

    expect(vault.getCredentialCache()).toEqual(SAMPLE_DATA);
    expect(vault.getMasterPassword()).toBe(TEST_PASSWORD);
    // Without VAULT_PERSIST_TO_KEYCHAIN=1, the env-var password is NOT
    // silently leaked into the user's Keychain.
    expect(setCalls).toHaveLength(0);
  });

  test('persists env-var password into Keychain when VAULT_PERSIST_TO_KEYCHAIN=1', async () => {
    process.env.MASTER_PASSWORD = TEST_PASSWORD;
    process.env.VAULT_PERSIST_TO_KEYCHAIN = '1';

    await vault.initCredentialCache();

    expect(setCalls).toHaveLength(1);
    expect(setCalls[0]).toMatchObject({
      service: 'ai-job-hunter',
      account: 'vault-master',
      password: TEST_PASSWORD
    });
  });

  test('does not crash when both Keychain and env var are missing', async () => {
    // No keychain entry, no env var.
    await expect(vault.initCredentialCache()).resolves.toBeUndefined();

    // Cache is empty (not null) so getCredentials() returns null cleanly.
    expect(vault.getCredentialCache()).toEqual({});
    expect(vault.getMasterPassword()).toBeNull();
    expect(vault.getCredentials('linkedin')).toBeNull();
  });

  test('does not crash when Keychain has a wrong password', async () => {
    keychainStore.set('ai-job-hunter::vault-master', 'wrong-password');

    await expect(vault.initCredentialCache()).resolves.toBeUndefined();

    expect(vault.getCredentialCache()).toEqual({});
    expect(vault.getMasterPassword()).toBeNull();
  });
});

describe('setMasterPassword', () => {
  test('re-encrypts the vault, stores password in Keychain, and refreshes cache', async () => {
    // Start with the env-var path so we have a populated cache.
    process.env.MASTER_PASSWORD = TEST_PASSWORD;
    await vault.initCredentialCache();
    expect(vault.getCredentialCache()).toEqual(SAMPLE_DATA);

    const NEW_PW = 'rotated-password-Q9z';
    await vault.setMasterPassword(NEW_PW);

    expect(setCalls.find(c => c.password === NEW_PW)).toBeTruthy();
    expect(vault.getMasterPassword()).toBe(NEW_PW);

    // Vault on disk now decrypts with the new password.
    const stored = JSON.parse(readFileSync(CREDENTIALS_PATH, 'utf-8'));
    expect(vault.decryptPayload(stored, NEW_PW)).toEqual(SAMPLE_DATA);
  });

  test('rejects empty password', async () => {
    await expect(vault.setMasterPassword('')).rejects.toThrow(/non-empty/);
  });
});
