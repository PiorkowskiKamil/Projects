// macOS Keychain wrapper — thin async API over the `security` CLI.
// Used by lib/credential-vault.js to fetch the vault master password without
// a per-launch env var. macOS-only; callers must handle null returns and
// fall back gracefully on other platforms.
//
// Trust scoping: writes use `-T /usr/bin/security` so silent reads are
// allowed only for the `security` binary itself (which is what this wrapper
// shells out to). Any other process attempting to read the entry triggers a
// Keychain auth prompt. Per docs/Research_macos_keychain_security_cli.md.
//
// TODO(v2 migration target): @napi-rs/keyring — cross-platform native
// bindings, no shellout. Defer until Linux/Windows support is needed.
import { execFile } from 'child_process';

// Exit code 44 = "specified item could not be found in the keychain".
// Documented in the security(1) man page under SecKeychainErrors. We treat it
// as the not-found signal and return null instead of throwing.
const KEYCHAIN_NOT_FOUND_EXIT = 44;

function execFileAsync(file, args, options = {}) {
  return new Promise((resolve, reject) => {
    execFile(file, args, options, (err, stdout, stderr) => {
      if (err) {
        err.stdout = stdout;
        err.stderr = stderr;
        return reject(err);
      }
      resolve({ stdout, stderr });
    });
  });
}

export async function getKeychainPassword(service, account) {
  if (!service || !account) {
    throw new Error('getKeychainPassword: service and account are required');
  }
  try {
    const { stdout } = await execFileAsync('security', [
      'find-generic-password',
      '-s', service,
      '-a', account,
      '-w'
    ]);
    // `-w` prints the password followed by a newline. Trim trailing newline only.
    return stdout.replace(/\n$/, '');
  } catch (err) {
    if (err.code === KEYCHAIN_NOT_FOUND_EXIT) return null;
    const detail = (err.stderr || err.message || '').trim();
    throw new Error(`security find-generic-password failed (exit ${err.code}): ${detail}`);
  }
}

export async function setKeychainPassword(service, account, password) {
  if (!service || !account) {
    throw new Error('setKeychainPassword: service and account are required');
  }
  if (typeof password !== 'string' || password.length === 0) {
    throw new Error('setKeychainPassword: password must be a non-empty string');
  }
  try {
    // -U updates the existing entry if present; -T /usr/bin/security scopes
    // silent reads to the `security` binary (what this wrapper invokes) so
    // other apps still trigger a Keychain prompt. Password is passed via -w as
    // an argument in the execFile arg-array (no shell) to avoid injection.
    await execFileAsync('security', [
      'add-generic-password',
      '-s', service,
      '-a', account,
      '-w', password,
      '-U',
      '-T', '/usr/bin/security'
    ]);
  } catch (err) {
    const detail = (err.stderr || err.message || '').trim();
    throw new Error(`security add-generic-password failed (exit ${err.code}): ${detail}`);
  }
}

export async function deleteKeychainPassword(service, account) {
  if (!service || !account) {
    throw new Error('deleteKeychainPassword: service and account are required');
  }
  try {
    await execFileAsync('security', [
      'delete-generic-password',
      '-s', service,
      '-a', account
    ]);
    return true;
  } catch (err) {
    if (err.code === KEYCHAIN_NOT_FOUND_EXIT) return false;
    const detail = (err.stderr || err.message || '').trim();
    throw new Error(`security delete-generic-password failed (exit ${err.code}): ${detail}`);
  }
}

export const KEYCHAIN_SERVICE = 'ai-job-hunter';
export const KEYCHAIN_ACCOUNT = 'vault-master';
