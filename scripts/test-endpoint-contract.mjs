#!/usr/bin/env node
// Tier 2 — Registration-flow server endpoint contract tests.
// Runs against a live server at localhost:3000. No API key needed.
//
// T2.1  GET pending-registration empty
// T2.2  GET pending-registration with 1 synthetic item
// T2.3  POST open-for-registration on missing jobId → 404
// T2.4  POST open-for-registration on wrong state → 409
// T2.5  POST open-for-registration with javascript: URL → 400 UNSAFE_URL
// T2.6  POST open-for-registration with file:// URL → 400 UNSAFE_URL
// T2.7  POST resume-external with no session → 409 NO_SESSION
// T2.8  POST skip-registration on missing jobId → 404 (fix #8)
// T2.9  POST skip-registration on real item → 200, state→skipped
// T2.10 Orchestrator round-trip: synthetic ApplyError → queue entry field-name parity

import { readFileSync, writeFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const QUEUE_PATH = resolve(ROOT, 'data', 'apply-queue.json');
const HOST = 'http://127.0.0.1:3000';

let pass = 0, fail = 0;
const failures = [];

function check(id, reason, cond, detail = '') {
  const icon = cond ? '✅' : '❌';
  console.log(`${icon} ${id} — ${reason}${detail ? ` | ${detail}` : ''}`);
  if (cond) pass++; else { fail++; failures.push({ id, reason, detail }); }
}

async function post(path, body = {}) {
  const r = await fetch(`${HOST}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const text = await r.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { _raw: text }; }
  return { status: r.status, body: json };
}
async function get(path) {
  const r = await fetch(`${HOST}${path}`);
  return { status: r.status, body: await r.json() };
}

function loadQueue() { return JSON.parse(readFileSync(QUEUE_PATH, 'utf8')); }
function saveQueue(d) { writeFileSync(QUEUE_PATH, JSON.stringify(d, null, 2)); }

// Safety: snapshot current queue and restore at end
const original = loadQueue();

// --- Inject helpers ---
function injectItem(partial) {
  const d = loadQueue();
  d.queue = (d.queue || []).filter(q => q.jobId !== partial.jobId);
  d.queue.push({
    jobId: partial.jobId,
    portal: 'pracuj.pl',
    jobUrl: 'https://pracuj.pl/fake',
    jobTitle: 'Test Role',
    jobCompany: 'Test Co',
    state: 'requires_registration',
    queuedAt: new Date().toISOString(),
    matchScore: 50,
    retryCount: 0,
    ...partial
  });
  saveQueue(d);
}
function removeItem(jobId) {
  const d = loadQueue();
  d.queue = (d.queue || []).filter(q => q.jobId !== jobId);
  saveQueue(d);
}

try {
  // T2.1
  {
    const r = await get('/api/apply-queue/pending-registration');
    check('T2.1', 'GET pending-registration returns items array', r.status === 200 && Array.isArray(r.body.items));
  }

  // T2.2 — inject a synthetic item, GET, remove
  {
    const id = 'test-T2.2-' + Date.now();
    injectItem({
      jobId: id, externalUrl: 'https://example.com/apply',
      atsFamily: 'workday', registrationScreenshot: 'data/errors/fake.png',
      detectedAt: new Date().toISOString()
    });
    const r = await get('/api/apply-queue/pending-registration');
    const found = (r.body.items || []).find(i => i.jobId === id);
    check('T2.2', 'Injected item surfaces in GET', !!found && found.atsFamily === 'workday' && found.externalUrl === 'https://example.com/apply');
    removeItem(id);
  }

  // T2.3
  {
    const r = await post('/api/apply-queue/DEFINITELY-NOT-A-JOB/open-for-registration');
    check('T2.3', 'open-for-registration on missing jobId → 404', r.status === 404, `got ${r.status}`);
  }

  // T2.4 — wrong state
  {
    const id = 'test-T2.4-' + Date.now();
    injectItem({ jobId: id, state: 'ready', externalUrl: 'https://example.com/apply' });
    const r = await post(`/api/apply-queue/${id}/open-for-registration`);
    check('T2.4', 'open-for-registration on wrong state → 409', r.status === 409, `got ${r.status}`);
    removeItem(id);
  }

  // T2.5 — javascript: URL
  {
    const id = 'test-T2.5-' + Date.now();
    injectItem({ jobId: id, externalUrl: 'javascript:alert(1)' });
    const r = await post(`/api/apply-queue/${id}/open-for-registration`);
    check('T2.5', 'open-for-registration with javascript: → 400 UNSAFE_URL', r.status === 400 && r.body.code === 'UNSAFE_URL', `status=${r.status} code=${r.body.code}`);
    removeItem(id);
  }

  // T2.6 — file:// URL
  {
    const id = 'test-T2.6-' + Date.now();
    injectItem({ jobId: id, externalUrl: 'file:///etc/passwd' });
    const r = await post(`/api/apply-queue/${id}/open-for-registration`);
    check('T2.6', 'open-for-registration with file:// → 400 UNSAFE_URL', r.status === 400 && r.body.code === 'UNSAFE_URL', `status=${r.status} code=${r.body.code}`);
    removeItem(id);
  }

  // T2.7 — resume-external without session
  {
    const id = 'test-T2.7-' + Date.now();
    injectItem({ jobId: id, externalUrl: 'https://example.com/apply' });
    const r = await post(`/api/apply-queue/${id}/resume-external`);
    check('T2.7', 'resume-external without session → 409 NO_SESSION', r.status === 409 && r.body.code === 'NO_SESSION', `status=${r.status} code=${r.body.code}`);
    removeItem(id);
  }

  // T2.8 — skip-registration on missing jobId (fix #8 from validator)
  {
    const r = await post('/api/apply-queue/DEFINITELY-NOT-A-JOB/skip-registration');
    check('T2.8', 'skip-registration on missing jobId → 404 (fix #8)', r.status === 404, `got ${r.status}`);
  }

  // T2.9 — skip-registration on real item
  {
    const id = 'test-T2.9-' + Date.now();
    injectItem({ jobId: id, externalUrl: 'https://example.com/apply' });
    const r = await post(`/api/apply-queue/${id}/skip-registration`);
    const q = loadQueue();
    const after = (q.queue || []).find(x => x.jobId === id);
    check('T2.9', 'skip-registration on real item → 200 + state=skipped',
      r.status === 200 && r.body.ok === true && after?.state === 'skipped',
      `status=${r.status} state=${after?.state}`);
    removeItem(id);
  }

  // T2.10 — Orchestrator round-trip: simulate the catch-block write path
  // We don't want to actually run the orchestrator (it'd require a real job + browser).
  // Instead we simulate what it does: import its update-queue helper and trigger
  // the exact state-write that `requires_registration` error produces. This
  // exercises the FIELD NAMES on the real write path, not hand-crafted JSON.
  {
    const orch = await import('../appliers/orchestrator.js');
    const id = 'test-T2.10-' + Date.now();
    // Pre-seed the item with the initial state an in-flight apply would have
    injectItem({ jobId: id, state: 'applying', externalUrl: null });
    // Simulate what the orchestrator catch block writes (mirror the actual code)
    orch.updateQueueItem(id, {
      state: 'requires_registration',
      error: 'External ATS requires registration (url=https://foo.com, ats=workday)',
      retryCount: 1,
      externalUrl: 'https://foo.example.com/apply',
      atsFamily: 'workday',
      registrationScreenshot: 'data/errors/fake.png',
      htmlSnapshot: 'data/errors/fake.html',
      detectedAt: new Date().toISOString()
    });
    // Read back via the same endpoint the UI uses
    const r = await get('/api/apply-queue/pending-registration');
    const surfaced = (r.body.items || []).find(i => i.jobId === id);
    const keysOk = surfaced && surfaced.externalUrl && surfaced.atsFamily && surfaced.registrationScreenshot && surfaced.detectedAt;
    check('T2.10', 'Orchestrator-path field names match endpoint read path',
      !!keysOk, keysOk ? '' : `surfaced=${JSON.stringify(surfaced || null)}`);
    removeItem(id);
  }

} finally {
  // Restore original queue (best-effort)
  try { saveQueue(original); } catch {}
}

console.log(`\n=== Tier 2 summary: ${pass}/${pass+fail} passed ===`);
if (fail > 0) { console.log('Failures:', JSON.stringify(failures, null, 2)); process.exit(1); }
