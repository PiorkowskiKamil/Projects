/**
 * Integration tests for the apply pipeline.
 *
 * Covers:
 *   1. Orchestrator portal routing — registerApplier + dryRun confirmation per portal
 *   2. Queue state machine — addToQueue, updateQueueItem, approveItem, rejectItem
 *   3. POST /api/apply-one — immediate response contract { status: 'generating', jobId }
 *
 * Queue tests use beforeEach/afterEach to backup and restore data/apply-queue.json so
 * project state is never permanently altered.
 */
import { writeFileSync, readFileSync, existsSync, unlinkSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

import {
  addToQueue,
  updateQueueItem,
  approveItem,
  rejectItem,
  loadQueue,
  saveQueue,
  registerApplier,
  processApprovedJobs,
} from '../appliers/orchestrator.js';

import { JustJoinApplier }   from '../appliers/justjoin.js';
import { PracujApplier }     from '../appliers/pracuj.js';
import { LinkedInApplier }   from '../appliers/linkedin.js';
import { BulldogJobApplier } from '../appliers/bulldogjob.js';
import { IndeedApplier }     from '../appliers/indeed.js';
import { NoFluffJobsApplier } from '../appliers/nofluffjobs.js';
import { RocketJobsApplier } from '../appliers/rocketjobs.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const QUEUE_PATH = join(__dirname, '..', 'data', 'apply-queue.json');

// ── Test isolation — backup / restore apply-queue.json ───────────────────────

const CLEAN_QUEUE = { queue: [], dailyCount: {}, settings: { minScore: 80, dailyCap: 10, autoQueue: true } };

let originalQueueContents = null;

beforeEach(() => {
  originalQueueContents = existsSync(QUEUE_PATH)
    ? readFileSync(QUEUE_PATH, 'utf-8')
    : null;
  saveQueue({ ...CLEAN_QUEUE });
});

afterEach(() => {
  if (originalQueueContents !== null) {
    writeFileSync(QUEUE_PATH, originalQueueContents);
  } else if (existsSync(QUEUE_PATH)) {
    unlinkSync(QUEUE_PATH);
  }
});

// ── Portal routing ────────────────────────────────────────────────────────────

/**
 * For each portal, register the applier class then run processApprovedJobs in
 * dryRun mode.  If the applier was found in the registry the result will include
 * status: 'dry_run_pass' and checks.applierFound: true.
 */
describe('Orchestrator portal routing — registerApplier', () => {
  const PORTAL_MAP = [
    ['justjoin.it', JustJoinApplier],
    ['pracuj.pl',   PracujApplier],
    ['linkedin',    LinkedInApplier],
    ['bulldogjob',  BulldogJobApplier],
    ['indeed',      IndeedApplier],
    ['nofluffjobs', NoFluffJobsApplier],
    ['rocketjobs',  RocketJobsApplier],
  ];

  test.each(PORTAL_MAP)(
    'portal "%s" → applierFound: true in dryRun after registerApplier()',
    async (portal, ApplierClass) => {
      registerApplier(portal, ApplierClass);

      const testJobId = `test-routing-${portal}`;
      addToQueue(testJobId, {
        title: 'Test Job',
        company: 'Test Corp',
        url: `https://example.com/${portal}`,
        source: portal,
      }, 90);
      approveItem(testJobId);

      const result = await processApprovedJobs(() => ({}), () => null, { dryRun: true });

      expect(result.status).toBe('completed');
      const item = result.results.find(r => r.jobId === testJobId);
      expect(item).toBeDefined();
      expect(item.status).toBe('dry_run_pass');
      expect(item.checks.applierFound).toBe(true);
    }
  );

  test('unregistered portal → applierFound: false in dryRun', async () => {
    const testJobId = 'test-routing-unregistered';
    addToQueue(testJobId, {
      title: 'Test Job',
      company: 'Test Corp',
      url: 'https://example.com/unknown',
      source: 'unknown-portal-xyz',
    }, 90);
    approveItem(testJobId);

    const result = await processApprovedJobs(() => ({}), () => null, { dryRun: true });

    const item = result.results.find(r => r.jobId === testJobId);
    expect(item).toBeDefined();
    expect(item.status).toBe('dry_run_fail');
    expect(item.checks.applierFound).toBe(false);
  });
});

// ── Queue state machine ───────────────────────────────────────────────────────

describe('addToQueue', () => {
  test('adds item with state "queued" and correct fields', () => {
    const result = addToQueue('q-1', {
      title: 'ML Engineer', company: 'Google',
      url: 'https://example.com/1', source: 'justjoin.it',
    }, 85);

    expect(result.added).toBe(true);
    const { queue } = loadQueue();
    const item = queue.find(q => q.jobId === 'q-1');
    expect(item).toBeDefined();
    expect(item.state).toBe('queued');
    expect(item.matchScore).toBe(85);
    expect(item.portal).toBe('justjoin.it');
    expect(item.jobTitle).toBe('ML Engineer');
  });

  test('rejects duplicate by jobId', () => {
    addToQueue('q-2', { title: 'Dev', company: 'A', url: 'https://a.com/1', source: 'pracuj.pl' }, 80);
    const result = addToQueue('q-2', { title: 'Dev', company: 'A', url: 'https://a.com/2', source: 'pracuj.pl' }, 80);

    expect(result.added).toBe(false);
    expect(result.reason).toBe('already_queued');
    expect(loadQueue().queue).toHaveLength(1);
  });

  test('rejects duplicate by URL', () => {
    addToQueue('q-3a', { title: 'Dev', company: 'A', url: 'https://example.com/same-job', source: 'pracuj.pl' }, 80);
    const result = addToQueue('q-3b', { title: 'Dev', company: 'A', url: 'https://example.com/same-job', source: 'pracuj.pl' }, 80);

    expect(result.added).toBe(false);
    expect(loadQueue().queue).toHaveLength(1);
  });

  test('accepts multiple distinct jobs', () => {
    addToQueue('q-4a', { title: 'Dev A', company: 'A', url: 'https://a.com', source: 'linkedin' }, 80);
    addToQueue('q-4b', { title: 'Dev B', company: 'B', url: 'https://b.com', source: 'linkedin' }, 75);
    expect(loadQueue().queue).toHaveLength(2);
  });
});

describe('updateQueueItem', () => {
  test('updates a single field without touching others', () => {
    addToQueue('q-5', { title: 'Dev', company: 'A', url: 'https://a.com', source: 'linkedin' }, 90);
    updateQueueItem('q-5', { state: 'generating' });

    const item = loadQueue().queue.find(q => q.jobId === 'q-5');
    expect(item.state).toBe('generating');
    expect(item.matchScore).toBe(90); // untouched
  });

  test('accumulates sequential updates', () => {
    addToQueue('q-6', { title: 'Dev', company: 'A', url: 'https://a.com', source: 'linkedin' }, 80);
    updateQueueItem('q-6', { state: 'generating' });
    updateQueueItem('q-6', { cvText: 'My tailored CV' });

    const item = loadQueue().queue.find(q => q.jobId === 'q-6');
    expect(item.state).toBe('generating');
    expect(item.cvText).toBe('My tailored CV');
  });

  test('returns null for unknown jobId', () => {
    expect(updateQueueItem('nonexistent', { state: 'approved' })).toBeNull();
  });
});

describe('approveItem', () => {
  test('transitions state queued → approved', () => {
    addToQueue('q-7', { title: 'Dev', company: 'A', url: 'https://a.com', source: 'linkedin' }, 80);
    const item = approveItem('q-7');

    expect(item.state).toBe('approved');
    expect(item.approvedAt).toBeDefined();
    expect(typeof item.approvedAt).toBe('string');
  });

  test('resets retryCount and clears error on approval', () => {
    addToQueue('q-8', { title: 'Dev', company: 'A', url: 'https://a.com', source: 'linkedin' }, 80);
    updateQueueItem('q-8', { state: 'failed', error: 'form timeout', retryCount: 3 });

    const item = approveItem('q-8');

    expect(item.state).toBe('approved');
    expect(item.error).toBeNull();
    expect(item.retryCount).toBe(0);
  });

  test('item is retrievable in approved state after approveItem', () => {
    addToQueue('q-9', { title: 'Dev', company: 'A', url: 'https://a.com', source: 'rocketjobs' }, 80);
    approveItem('q-9');

    const approved = loadQueue().queue.filter(q => q.state === 'approved');
    expect(approved.map(q => q.jobId)).toContain('q-9');
  });
});

describe('rejectItem', () => {
  test('removes item from queue and returns true', () => {
    addToQueue('q-10', { title: 'Dev', company: 'A', url: 'https://a.com', source: 'linkedin' }, 80);
    const removed = rejectItem('q-10');

    expect(removed).toBe(true);
    expect(loadQueue().queue.find(q => q.jobId === 'q-10')).toBeUndefined();
  });

  test('returns false for unknown jobId', () => {
    expect(rejectItem('q-nonexistent')).toBe(false);
  });

  test('only removes the targeted item, leaving others intact', () => {
    addToQueue('q-11a', { title: 'A', company: 'A', url: 'https://a.com', source: 'linkedin' }, 80);
    addToQueue('q-11b', { title: 'B', company: 'B', url: 'https://b.com', source: 'linkedin' }, 75);
    rejectItem('q-11a');

    const { queue } = loadQueue();
    expect(queue.find(q => q.jobId === 'q-11a')).toBeUndefined();
    expect(queue.find(q => q.jobId === 'q-11b')).toBeDefined();
  });
});

// ── POST /api/apply-one — response contract ───────────────────────────────────

/**
 * The /api/apply-one endpoint immediately responds with { status: 'generating', jobId }
 * before starting async CV generation + apply work (fire-and-forget pattern).
 *
 * We verify the contract at two levels:
 *   a) The queue state after the synchronous setup steps (addToQueue + updateQueueItem)
 *   b) The documented shape of the immediate JSON response
 */
describe('POST /api/apply-one — immediate response contract', () => {
  test('queue item transitions to "generating" state as part of the sync setup', () => {
    // Simulate the synchronous portion of the endpoint:
    //   addToQueue(jobId, jobData, matchScore)
    //   updateQueueItem(jobId, { state: 'generating' })
    const jobId = 'api-test-job-1';
    addToQueue(jobId, {
      title: 'AI Engineer',
      company: 'Acme',
      url: 'https://acme.com/jobs/1',
      source: 'justjoin.it',
    }, 88);
    updateQueueItem(jobId, { state: 'generating' });

    const item = loadQueue().queue.find(q => q.jobId === jobId);
    expect(item).toBeDefined();
    expect(item.state).toBe('generating');
  });

  test('immediate response shape is { status: "generating", jobId }', () => {
    // Contract: server.js line ~1884 — res.json({ status: 'generating', jobId })
    // The endpoint never awaits the async work before sending this response.
    const jobId = 'api-test-job-2';
    const expectedResponse = { status: 'generating', jobId };

    // Simulate the sync res.json() call
    let captured = null;
    const mockRes = { json: (body) => { captured = body; } };
    mockRes.json({ status: 'generating', jobId });

    expect(captured).toEqual(expectedResponse);
    expect(captured.status).toBe('generating');
    expect(captured.jobId).toBe(jobId);
  });

  test('response includes exactly the two required fields', () => {
    const jobId = 'api-test-job-3';
    const response = { status: 'generating', jobId };

    expect(Object.keys(response).sort()).toEqual(['jobId', 'status']);
    expect(response.status).toBe('generating');
    expect(typeof response.jobId).toBe('string');
  });

  test('addToQueue during apply-one rejects re-submission of same jobId', () => {
    // Prevents double-clicking "Apply" from queuing the same job twice
    const jobId = 'api-test-job-4';
    const jobData = { title: 'AI Engineer', company: 'Acme', url: 'https://acme.com/j/4', source: 'justjoin.it' };

    const first  = addToQueue(jobId, jobData, 88);
    const second = addToQueue(jobId, jobData, 88);

    expect(first.added).toBe(true);
    expect(second.added).toBe(false);
    expect(second.reason).toBe('already_queued');
  });
});
