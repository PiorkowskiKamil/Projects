// tests/keychain.test.js — unit tests for lib/keychain.js.
// We never touch the real macOS Keychain — child_process.execFile is mocked
// via jest.unstable_mockModule. This is the supported ESM-mocking entry point
// under --experimental-vm-modules.
import { jest } from '@jest/globals';

const execFileCalls = [];
let execFileImpl = () => { throw new Error('execFile mock not configured'); };

jest.unstable_mockModule('child_process', () => ({
  execFile: (file, args, options, cb) => {
    execFileCalls.push({ file, args, options });
    const result = execFileImpl(file, args, options);
    if (result.error) {
      return cb(result.error, result.stdout || '', result.stderr || '');
    }
    return cb(null, result.stdout || '', result.stderr || '');
  }
}));

const { getKeychainPassword, setKeychainPassword, deleteKeychainPassword } =
  await import('../lib/keychain.js');

beforeEach(() => {
  execFileCalls.length = 0;
  execFileImpl = () => { throw new Error('execFile mock not configured'); };
});

function makeError({ code = 1, stderr = '' } = {}) {
  const err = new Error(`Command failed with exit ${code}`);
  err.code = code;
  return { error: err, stderr };
}

describe('getKeychainPassword', () => {
  test('returns the password from stdout, trimming the trailing newline', async () => {
    execFileImpl = () => ({ stdout: 'hunter2\n' });
    const result = await getKeychainPassword('svc', 'acct');
    expect(result).toBe('hunter2');
    expect(execFileCalls).toHaveLength(1);
    expect(execFileCalls[0].file).toBe('security');
    expect(execFileCalls[0].args).toEqual([
      'find-generic-password', '-s', 'svc', '-a', 'acct', '-w'
    ]);
  });

  test('returns null on exit code 44 (item not found)', async () => {
    execFileImpl = () => makeError({ code: 44, stderr: 'item not found' });
    const result = await getKeychainPassword('svc', 'acct');
    expect(result).toBeNull();
  });

  test('throws on other non-zero exit codes', async () => {
    execFileImpl = () => makeError({ code: 51, stderr: 'auth denied' });
    await expect(getKeychainPassword('svc', 'acct')).rejects.toThrow(/exit 51/);
  });

  test('rejects when service or account is missing', async () => {
    await expect(getKeychainPassword('', 'acct')).rejects.toThrow(/required/);
    await expect(getKeychainPassword('svc', '')).rejects.toThrow(/required/);
  });
});

describe('setKeychainPassword', () => {
  test('invokes add-generic-password with -U and -T /usr/bin/security flags', async () => {
    execFileImpl = () => ({ stdout: '' });
    await setKeychainPassword('svc', 'acct', 'pw1');
    expect(execFileCalls).toHaveLength(1);
    const { file, args } = execFileCalls[0];
    expect(file).toBe('security');
    expect(args[0]).toBe('add-generic-password');
    expect(args).toContain('-s'); expect(args).toContain('svc');
    expect(args).toContain('-a'); expect(args).toContain('acct');
    expect(args).toContain('-w'); expect(args).toContain('pw1');
    expect(args).toContain('-U');
    // Trust scoping: silent reads allowed only for /usr/bin/security itself.
    const tIdx = args.indexOf('-T');
    expect(tIdx).toBeGreaterThanOrEqual(0);
    expect(args[tIdx + 1]).toBe('/usr/bin/security');
    expect(args).not.toContain('-A');
  });

  test('round-trips: get returns what set wrote (in mock)', async () => {
    let stored = null;
    execFileImpl = (file, args) => {
      if (args[0] === 'add-generic-password') {
        const wIdx = args.indexOf('-w');
        stored = args[wIdx + 1];
        return { stdout: '' };
      }
      if (args[0] === 'find-generic-password') {
        if (stored == null) {
          const err = new Error('not found'); err.code = 44;
          return { error: err };
        }
        return { stdout: stored + '\n' };
      }
      throw new Error('unexpected security subcommand: ' + args[0]);
    };
    await setKeychainPassword('svc', 'acct', 'roundtrip-pw');
    const got = await getKeychainPassword('svc', 'acct');
    expect(got).toBe('roundtrip-pw');
  });

  test('throws on non-zero exit', async () => {
    execFileImpl = () => makeError({ code: 25, stderr: 'auth failed' });
    await expect(setKeychainPassword('svc', 'acct', 'pw')).rejects.toThrow(/exit 25/);
  });

  test('rejects empty password', async () => {
    await expect(setKeychainPassword('svc', 'acct', '')).rejects.toThrow(/non-empty/);
  });
});

describe('deleteKeychainPassword', () => {
  test('returns true on success', async () => {
    execFileImpl = () => ({ stdout: '' });
    const result = await deleteKeychainPassword('svc', 'acct');
    expect(result).toBe(true);
    expect(execFileCalls[0].args[0]).toBe('delete-generic-password');
  });

  test('returns false on exit 44 (not found)', async () => {
    execFileImpl = () => makeError({ code: 44 });
    const result = await deleteKeychainPassword('svc', 'acct');
    expect(result).toBe(false);
  });

  test('throws on other errors', async () => {
    execFileImpl = () => makeError({ code: 1, stderr: 'wat' });
    await expect(deleteKeychainPassword('svc', 'acct')).rejects.toThrow(/exit 1/);
  });
});
