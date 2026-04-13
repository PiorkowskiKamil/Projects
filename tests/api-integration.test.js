import { app } from '../server.js';
import { readFileSync, writeFileSync, existsSync, mkdirSync, unlinkSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, '..', 'data');
const JOBS_PATH = join(DATA_DIR, 'jobs.json');
const PROFILE_PATH = join(DATA_DIR, 'profile.json');

let server;
let baseUrl;

// Back up and restore data files around the entire suite
let jobsBackup = null;
let profileBackup = null;

beforeAll(async () => {
  // Back up existing data
  if (existsSync(JOBS_PATH)) jobsBackup = readFileSync(JOBS_PATH, 'utf-8');
  if (existsSync(PROFILE_PATH)) profileBackup = readFileSync(PROFILE_PATH, 'utf-8');

  // Seed a minimal jobs.json for tests
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(JOBS_PATH, JSON.stringify({
    jobs: [
      { id: 'test-job-1', title: 'ML Engineer', company: 'TestCorp', status: 'new', url: 'https://example.com/1' },
      { id: 'test-job-2', title: 'Data Scientist', company: 'AICo', status: 'interested', url: 'https://example.com/2' },
    ],
    runs: []
  }, null, 2));

  // Start on a random port
  await new Promise((resolve, reject) => {
    server = app.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
    server.on('error', reject);
  });
});

afterAll(async () => {
  // Restore backed-up data
  if (jobsBackup !== null) writeFileSync(JOBS_PATH, jobsBackup);
  if (profileBackup !== null) writeFileSync(PROFILE_PATH, profileBackup);
  else if (existsSync(PROFILE_PATH)) unlinkSync(PROFILE_PATH);

  if (server) await new Promise(resolve => server.close(resolve));
});

// ── GET /api/jobs ────────────────────────────────────────────────────────────

describe('GET /api/jobs', () => {
  test('returns 200 with jobs array', async () => {
    const res = await fetch(`${baseUrl}/api/jobs`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(Array.isArray(data.jobs)).toBe(true);
    expect(data.jobs.length).toBeGreaterThanOrEqual(2);
  });

  test('response contains expected job shape', async () => {
    const res = await fetch(`${baseUrl}/api/jobs`);
    const data = await res.json();
    const job = data.jobs.find(j => j.id === 'test-job-1');
    expect(job).toBeDefined();
    expect(job).toMatchObject({
      id: 'test-job-1',
      title: 'ML Engineer',
      company: 'TestCorp',
    });
  });
});

// ── PATCH /api/jobs/:jobId ───────────────────────────────────────────────────

describe('PATCH /api/jobs/:jobId', () => {
  test('updates allowed field and returns updated job', async () => {
    const res = await fetch(`${baseUrl}/api/jobs/test-job-1`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'applied' }),
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.updated).toBe(true);
    expect(data.job.status).toBe('applied');
  });

  test('persists the update to disk', async () => {
    const raw = JSON.parse(readFileSync(JOBS_PATH, 'utf-8'));
    const job = raw.jobs.find(j => j.id === 'test-job-1');
    expect(job.status).toBe('applied');
  });

  test('rejects disallowed fields silently', async () => {
    const res = await fetch(`${baseUrl}/api/jobs/test-job-2`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Hacked', status: 'hidden' }),
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.job.title).toBe('Data Scientist'); // title not changed
    expect(data.job.status).toBe('hidden');         // status changed
  });

  test('returns 404 for unknown job id', async () => {
    const res = await fetch(`${baseUrl}/api/jobs/nonexistent-id`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'applied' }),
    });
    expect(res.status).toBe(404);
    const data = await res.json();
    expect(data.code).toBe('NOT_FOUND');
  });
});

// ── GET /api/profile + PUT /api/profile (round-trip) ─────────────────────────

describe('GET/PUT /api/profile round-trip', () => {
  const testProfile = {
    name: 'Test User',
    skills: ['Python', 'ML'],
    languages: [{ language: 'English', level: 'C1' }],
  };

  test('PUT /api/profile saves profile', async () => {
    const res = await fetch(`${baseUrl}/api/profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(testProfile),
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.ok).toBe(true);
  });

  test('GET /api/profile returns saved profile', async () => {
    const res = await fetch(`${baseUrl}/api/profile`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.name).toBe('Test User');
    expect(data.skills).toEqual(['Python', 'ML']);
  });

  test('PUT /api/profile rejects invalid body', async () => {
    const res = await fetch(`${baseUrl}/api/profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(null),
    });
    expect(res.status).toBe(400);
  });
});

// ── GET /api/jobs/expiry-alerts ──────────────────────────────────────────────

describe('GET /api/jobs/expiry-alerts', () => {
  test('returns alerts array', async () => {
    const res = await fetch(`${baseUrl}/api/jobs/expiry-alerts`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(Array.isArray(data.alerts)).toBe(true);
  });
});

// ── GET /api/status ──────────────────────────────────────────────────────────

describe('GET /api/status', () => {
  test('returns status info', async () => {
    const res = await fetch(`${baseUrl}/api/status`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data).toHaveProperty('jobCount');
  });
});
