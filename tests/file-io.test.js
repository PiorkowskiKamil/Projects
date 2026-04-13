import { atomicWriteSync, atomicWriteJsonSync } from '../lib/atomic-write.js';
import { lockedWriteJson } from '../lib/file-lock.js';
import { readFileSync, existsSync, unlinkSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const TMP_DIR = join(__dirname, '..', 'data', 'test-tmp');

beforeAll(() => {
  mkdirSync(TMP_DIR, { recursive: true });
});

afterAll(() => {
  try {
    for (const f of ['atomic-test.json', 'lock-test.json', 'concurrent-1.json', 'concurrent-2.json']) {
      const p = join(TMP_DIR, f);
      if (existsSync(p)) unlinkSync(p);
    }
  } catch {}
});

// ── atomicWriteSync ──────────────────────────────────────────────────────────

describe('atomicWriteSync', () => {
  const filePath = join(TMP_DIR, 'atomic-test.json');

  afterEach(() => {
    if (existsSync(filePath)) unlinkSync(filePath);
    const tmp = filePath + '.tmp';
    if (existsSync(tmp)) unlinkSync(tmp);
  });

  test('writes file atomically', () => {
    atomicWriteSync(filePath, '{"hello":"world"}');
    expect(existsSync(filePath)).toBe(true);
    expect(JSON.parse(readFileSync(filePath, 'utf-8'))).toEqual({ hello: 'world' });
  });

  test('does not leave .tmp file on success', () => {
    atomicWriteSync(filePath, '{"clean":true}');
    expect(existsSync(filePath + '.tmp')).toBe(false);
  });

  test('overwrites existing file', () => {
    atomicWriteSync(filePath, '{"v":1}');
    atomicWriteSync(filePath, '{"v":2}');
    expect(JSON.parse(readFileSync(filePath, 'utf-8'))).toEqual({ v: 2 });
  });
});

// ── atomicWriteJsonSync ──────────────────────────────────────────────────────

describe('atomicWriteJsonSync', () => {
  const filePath = join(TMP_DIR, 'atomic-test.json');

  afterEach(() => {
    if (existsSync(filePath)) unlinkSync(filePath);
  });

  test('writes JSON with pretty formatting', () => {
    atomicWriteJsonSync(filePath, { key: 'value' });
    const raw = readFileSync(filePath, 'utf-8');
    expect(raw).toContain('\n'); // pretty-printed
    expect(JSON.parse(raw)).toEqual({ key: 'value' });
  });
});

// ── lockedWriteJson ──────────────────────────────────────────────────────────

describe('lockedWriteJson', () => {
  const filePath = join(TMP_DIR, 'lock-test.json');

  afterEach(() => {
    if (existsSync(filePath)) unlinkSync(filePath);
  });

  test('creates file from null when it does not exist', async () => {
    await lockedWriteJson(filePath, (current) => {
      expect(current).toBeNull();
      return { created: true };
    });
    expect(JSON.parse(readFileSync(filePath, 'utf-8'))).toEqual({ created: true });
  });

  test('reads existing data and applies transform', async () => {
    atomicWriteJsonSync(filePath, { count: 0 });
    await lockedWriteJson(filePath, (data) => {
      data.count += 1;
      return data;
    });
    expect(JSON.parse(readFileSync(filePath, 'utf-8'))).toEqual({ count: 1 });
  });

  test('concurrent writes are serialized correctly', async () => {
    atomicWriteJsonSync(filePath, { count: 0 });

    // Fire 10 concurrent increments
    const promises = Array.from({ length: 10 }, () =>
      lockedWriteJson(filePath, (data) => {
        data.count += 1;
        return data;
      })
    );
    await Promise.all(promises);

    const final = JSON.parse(readFileSync(filePath, 'utf-8'));
    expect(final.count).toBe(10);
  });

  test('concurrent writes to different files do not interfere', async () => {
    const path1 = join(TMP_DIR, 'concurrent-1.json');
    const path2 = join(TMP_DIR, 'concurrent-2.json');
    atomicWriteJsonSync(path1, { val: 'a' });
    atomicWriteJsonSync(path2, { val: 'x' });

    await Promise.all([
      lockedWriteJson(path1, (d) => ({ val: d.val + 'b' })),
      lockedWriteJson(path2, (d) => ({ val: d.val + 'y' })),
    ]);

    expect(JSON.parse(readFileSync(path1, 'utf-8'))).toEqual({ val: 'ab' });
    expect(JSON.parse(readFileSync(path2, 'utf-8'))).toEqual({ val: 'xy' });

    unlinkSync(path1);
    unlinkSync(path2);
  });
});
