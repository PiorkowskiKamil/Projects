// tests/dependency-bootstrap.test.js — scenarios for lib/dependency-bootstrap.js.
//
// We don't touch the real Docker/Colima stack. The SUT exposes
// __setHooksForTests so we can swap fetch + spawn with fakes that record
// calls and emit configurable exit codes / responses.
import { jest } from '@jest/globals';
import { EventEmitter } from 'events';

// Mock fs so the COMPOSE_DIR existence check is controllable per test.
let composeDirExists = true;
jest.unstable_mockModule('fs', () => ({
  existsSync: () => composeDirExists,
  // Other fs surface used by transitive imports — provide stubs.
  readFileSync: () => '',
  writeFileSync: () => {},
  mkdirSync: () => {},
  renameSync: () => {},
  unlinkSync: () => {}
}));

const { ensureFirecrawl, __setHooksForTests, __resetHooksForTests } =
  await import('../lib/dependency-bootstrap.js');

// ── Fake child_process.spawn ──────────────────────────────────────────────────
//
// Each spawn call is recorded. Test plans how each command should resolve.

let spawnCalls;
let spawnPlan;

function makeChild({ exitCode = 0, stdout = '', stderr = '' } = {}) {
  const child = new EventEmitter();
  child.stdout = new EventEmitter();
  child.stderr = new EventEmitter();
  // Emit data + exit asynchronously to mirror real spawn timing.
  setImmediate(() => {
    if (stdout) child.stdout.emit('data', stdout);
    if (stderr) child.stderr.emit('data', stderr);
    child.emit('exit', exitCode);
  });
  return child;
}

function fakeSpawn(cmd, args /* opts */) {
  spawnCalls.push({ cmd, args: [...args] });
  const key = `${cmd} ${args.join(' ')}`;
  for (const matcher of spawnPlan) {
    if (matcher.match(key)) return makeChild(matcher.result);
  }
  return makeChild({ exitCode: 0 });
}

// ── Fake fetch — controls Firecrawl reachability ──────────────────────────────

let fetchPlan; // ordered queue: each call shifts one entry

function fakeFetch() {
  if (!fetchPlan.length) {
    return Promise.reject(new Error('fetch called more times than planned'));
  }
  const next = fetchPlan.shift();
  if (next === 'reject') return Promise.reject(new Error('fetch network error'));
  return Promise.resolve({ ok: next.ok ?? true, status: next.status ?? 200 });
}

beforeEach(() => {
  spawnCalls = [];
  spawnPlan = [];
  fetchPlan = [];
  composeDirExists = true;
  __setHooksForTests({ fetch: fakeFetch, spawn: fakeSpawn });
});
afterEach(() => __resetHooksForTests());

// ── Scenarios ────────────────────────────────────────────────────────────────

describe('ensureFirecrawl — already running', () => {
  test('returns alreadyRunning:true and never spawns anything', async () => {
    fetchPlan = [{ ok: true, status: 200 }];
    const result = await ensureFirecrawl();
    expect(result).toEqual({ status: 'ready', alreadyRunning: true });
    expect(spawnCalls).toEqual([]);
  });
});

describe('ensureFirecrawl — Docker ready, only Firecrawl needs starting', () => {
  test('skips colima, runs docker compose up -d, polls health', async () => {
    fetchPlan = [
      // initial pingFirecrawl: down
      'reject',
      // post-compose health poll: up
      { ok: true, status: 200 }
    ];
    spawnPlan = [
      // docker info → exit 0 (Docker is ready)
      { match: k => k === 'docker info', result: { exitCode: 0 } },
      // docker compose up -d → exit 0
      { match: k => k.startsWith('docker compose up'), result: { exitCode: 0 } }
    ];

    const stages = [];
    const result = await ensureFirecrawl({ onProgress: e => stages.push(e.stage) });

    expect(result).toEqual({ status: 'ready', alreadyRunning: false });
    expect(spawnCalls.find(c => c.cmd === 'colima')).toBeUndefined();
    expect(spawnCalls.find(c => c.cmd === 'docker' && c.args[0] === 'compose')).toBeDefined();
    expect(stages).toEqual(expect.arrayContaining([
      'check_firecrawl', 'starting_firecrawl', 'waiting_firecrawl_health', 'ready'
    ]));
  });
});

describe('ensureFirecrawl — Colima offline, full cold boot', () => {
  test('runs colima start, waits for docker, then docker compose up', async () => {
    fetchPlan = [
      'reject',                       // initial firecrawl ping: down
      { ok: true, status: 200 }       // post-compose health: up
    ];
    let dockerInfoCalls = 0;
    spawnPlan = [
      // First docker info (pre-Colima): fails. Subsequent: succeed.
      { match: k => k === 'docker info', result: () => null /* placeholder */ },
      { match: k => k === 'colima start', result: { exitCode: 0 } },
      { match: k => k.startsWith('docker compose up'), result: { exitCode: 0 } }
    ];
    // Override docker-info matcher to flip after first call.
    spawnPlan[0].match = (k) => {
      if (k !== 'docker info') return false;
      dockerInfoCalls += 1;
      // Force first call to fail by returning a non-zero plan via side-channel:
      spawnPlan[0]._lastResult = dockerInfoCalls === 1
        ? { exitCode: 1, stderr: 'Cannot connect to docker daemon' }
        : { exitCode: 0 };
      return true;
    };
    // Replace the fakeSpawn lookup for this test to honour _lastResult.
    __setHooksForTests({
      fetch: fakeFetch,
      spawn: (cmd, args) => {
        spawnCalls.push({ cmd, args: [...args] });
        const key = `${cmd} ${args.join(' ')}`;
        for (const m of spawnPlan) {
          if (m.match(key)) {
            const result = m._lastResult ?? m.result;
            return makeChild(result);
          }
        }
        return makeChild({ exitCode: 0 });
      }
    });

    const result = await ensureFirecrawl();
    expect(result.alreadyRunning).toBe(false);

    const cmds = spawnCalls.map(c => `${c.cmd} ${c.args.join(' ')}`);
    expect(cmds).toContain('colima start');
    expect(cmds.some(c => c.startsWith('docker compose up'))).toBe(true);
  });
});

describe('ensureFirecrawl — compose dir missing', () => {
  test('throws a clear error pointing the user at the env knob', async () => {
    fetchPlan = ['reject'];
    composeDirExists = false;
    await expect(ensureFirecrawl()).rejects.toThrow(/FIRECRAWL_COMPOSE_DIR/);
    expect(spawnCalls).toEqual([]);
  });
});

describe('ensureFirecrawl — colima start fails', () => {
  test('surfaces colima failure verbatim', async () => {
    fetchPlan = ['reject'];
    spawnPlan = [
      { match: k => k === 'docker info', result: { exitCode: 1, stderr: 'no daemon' } },
      { match: k => k === 'colima start', result: { exitCode: 1, stderr: 'permission denied' } }
    ];
    await expect(ensureFirecrawl()).rejects.toThrow(/colima start failed/);
  });
});
