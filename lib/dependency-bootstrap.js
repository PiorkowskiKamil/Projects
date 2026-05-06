// Dependency bootstrap — auto-starts Firecrawl (and the Colima/Docker stack
// underneath it) when /api/scrape is invoked and the stack is offline.
//
// Reasoning: scrapers depend on a self-hosted Firecrawl on localhost:3002 for
// pracuj.pl, bulldogjob, and indeed. Firecrawl runs inside Docker, which on
// macOS runs inside Colima. If any layer is down the user previously had to
// run a 3-line shell incantation; this module collapses that into one call.
//
// Public surface:
//   ensureFirecrawl({ onProgress }) -> { status, alreadyRunning }
//     Idempotent: returns immediately if Firecrawl already responds.
//     Otherwise: starts Colima if Docker is unreachable, then runs
//     `docker compose up -d` against FIRECRAWL_COMPOSE_DIR, then polls
//     Firecrawl health until ready (or DEPS_BOOTSTRAP_TIMEOUT_MS).
//
// Env knobs (defaults match a fresh macOS dev box):
//   FIRECRAWL_URL              http://localhost:3002
//   FIRECRAWL_COMPOSE_DIR      ~/firecrawl
//   DEPS_BOOTSTRAP_TIMEOUT_MS  180000
import { spawn } from 'child_process';
import { existsSync } from 'fs';
import { homedir } from 'os';
import { join } from 'path';
import { log } from './logger.js';

const FIRECRAWL_URL = process.env.FIRECRAWL_URL || 'http://localhost:3002';
const COMPOSE_DIR = process.env.FIRECRAWL_COMPOSE_DIR || join(homedir(), 'firecrawl');
const BOOTSTRAP_TIMEOUT_MS = Number(process.env.DEPS_BOOTSTRAP_TIMEOUT_MS) || 180_000;
const COLIMA_BOOT_TIMEOUT_MS = 90_000;

// Test seam: tests inject a fake fetch + spawn so we don't need a real Docker.
let _fetch = globalThis.fetch;
let _spawn = spawn;

export function __setHooksForTests({ fetch, spawn: spawnFn } = {}) {
  if (fetch) _fetch = fetch;
  if (spawnFn) _spawn = spawnFn;
}
export function __resetHooksForTests() {
  _fetch = globalThis.fetch;
  _spawn = spawn;
}

async function pingFirecrawl(timeoutMs = 2000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await _fetch(FIRECRAWL_URL, { signal: ctrl.signal });
    // Firecrawl serves 200 at root when up; any non-error response means alive.
    return res.ok || res.status < 500;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

function runCmd(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    let child;
    try {
      child = _spawn(cmd, args, { stdio: 'pipe', ...opts });
    } catch (err) {
      return reject(err);
    }
    let stdout = '', stderr = '';
    child.stdout?.on('data', d => { stdout += d.toString(); });
    child.stderr?.on('data', d => { stderr += d.toString(); });
    child.on('error', reject);
    child.on('exit', code => {
      if (code === 0) resolve({ stdout, stderr });
      else reject(new Error(`${cmd} ${args.join(' ')} exited ${code}: ${stderr.slice(0, 500)}`));
    });
  });
}

async function isDockerReady() {
  try {
    await runCmd('docker', ['info']);
    return true;
  } catch {
    return false;
  }
}

async function waitFor(predicate, timeoutMs, intervalMs = 2000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await predicate()) return true;
    await new Promise(r => setTimeout(r, intervalMs));
  }
  return false;
}

export async function ensureFirecrawl({ onProgress = () => {} } = {}) {
  onProgress({ stage: 'check_firecrawl' });
  if (await pingFirecrawl()) {
    return { status: 'ready', alreadyRunning: true };
  }

  if (!existsSync(COMPOSE_DIR)) {
    throw new Error(
      `Firecrawl compose dir not found at ${COMPOSE_DIR}. ` +
      `Set FIRECRAWL_COMPOSE_DIR or clone the firecrawl repo there.`
    );
  }

  if (!(await isDockerReady())) {
    onProgress({ stage: 'starting_colima' });
    log.info('[deps] Starting Colima — Docker is offline');
    try {
      await runCmd('colima', ['start']);
    } catch (err) {
      throw new Error(`colima start failed: ${err.message}`);
    }
    const dockerUp = await waitFor(isDockerReady, COLIMA_BOOT_TIMEOUT_MS);
    if (!dockerUp) {
      throw new Error(`Colima started but Docker did not respond within ${COLIMA_BOOT_TIMEOUT_MS}ms`);
    }
  }

  onProgress({ stage: 'starting_firecrawl' });
  log.info(`[deps] Bringing up Firecrawl via docker compose at ${COMPOSE_DIR}`);
  try {
    await runCmd('docker', ['compose', 'up', '-d'], { cwd: COMPOSE_DIR });
  } catch (err) {
    throw new Error(`docker compose up failed: ${err.message}`);
  }

  onProgress({ stage: 'waiting_firecrawl_health' });
  const ready = await waitFor(pingFirecrawl, BOOTSTRAP_TIMEOUT_MS);
  if (!ready) {
    throw new Error(`Firecrawl did not respond at ${FIRECRAWL_URL} within ${BOOTSTRAP_TIMEOUT_MS}ms`);
  }
  onProgress({ stage: 'ready' });
  return { status: 'ready', alreadyRunning: false };
}
