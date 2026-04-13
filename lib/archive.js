// Archive expired/old jobs to monthly archive files to keep jobs.json bounded
import { readFileSync, existsSync, readdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { atomicWriteJsonSync } from './atomic-write.js';
import { log } from './logger.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, '..', 'data');
const JOBS_PATH = join(DATA_DIR, 'jobs.json');

const ARCHIVE_AGE_DAYS = 60;
const MAX_ACTIVE_JOBS = 2000;
const USER_STATUSES = new Set(['interested', 'applied', 'interview']);

function shouldArchive(job, now) {
  // Never archive user-tracked jobs
  if (USER_STATUSES.has(job.status)) return false;

  // Archive rejected or expired jobs
  if (job.status === 'rejected' || job.status === 'expired') return true;

  // Archive jobs older than 60 days
  const posted = job.postedDate || job.scrapedAt;
  if (posted) {
    const age = (now - new Date(posted).getTime()) / (1000 * 60 * 60 * 24);
    if (age > ARCHIVE_AGE_DAYS) return true;
  }

  return false;
}

function archiveKey(job) {
  const d = new Date(job.postedDate || job.scrapedAt || job.lastSeenAt || new Date().toISOString());
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function archiveExpiredJobs() {
  if (!existsSync(JOBS_PATH)) return { archived: 0, remaining: 0 };

  let data;
  try {
    data = JSON.parse(readFileSync(JOBS_PATH, 'utf-8'));
  } catch { return { archived: 0, remaining: 0 }; }

  const jobs = data.jobs || [];
  const now = Date.now();

  const toArchive = [];
  const toKeep = [];

  for (const job of jobs) {
    if (shouldArchive(job, now)) {
      toArchive.push(job);
    } else {
      toKeep.push(job);
    }
  }

  // Cap active jobs at MAX_ACTIVE_JOBS — archive oldest beyond the cap
  if (toKeep.length > MAX_ACTIVE_JOBS) {
    // Sort by posted date descending, archive the overflow
    toKeep.sort((a, b) => {
      const da = new Date(b.postedDate || b.scrapedAt || 0).getTime();
      const db = new Date(a.postedDate || a.scrapedAt || 0).getTime();
      return da - db;
    });
    const overflow = toKeep.splice(MAX_ACTIVE_JOBS);
    // Don't archive user-tracked jobs from overflow
    for (const job of overflow) {
      if (USER_STATUSES.has(job.status)) {
        toKeep.push(job);
      } else {
        toArchive.push(job);
      }
    }
  }

  if (toArchive.length === 0) return { archived: 0, remaining: toKeep.length };

  // Group archived jobs by month
  const byMonth = {};
  for (const job of toArchive) {
    const key = archiveKey(job);
    if (!byMonth[key]) byMonth[key] = [];
    byMonth[key].push(job);
  }

  // Write to monthly archive files (merge with existing)
  for (const [month, monthJobs] of Object.entries(byMonth)) {
    const archivePath = join(DATA_DIR, `jobs-archive-${month}.json`);
    let existing = [];
    if (existsSync(archivePath)) {
      try {
        existing = JSON.parse(readFileSync(archivePath, 'utf-8'));
      } catch { existing = []; }
    }
    // Deduplicate by ID
    const existingIds = new Set(existing.map(j => j.id));
    const newJobs = monthJobs.filter(j => !existingIds.has(j.id));
    atomicWriteJsonSync(archivePath, [...existing, ...newJobs]);
  }

  // Save trimmed active jobs
  data.jobs = toKeep;
  atomicWriteJsonSync(JOBS_PATH, data);

  log.info(`[archive] Archived ${toArchive.length} jobs across ${Object.keys(byMonth).length} month file(s), ${toKeep.length} active remain`);
  return { archived: toArchive.length, remaining: toKeep.length };
}

export function listArchiveFiles() {
  if (!existsSync(DATA_DIR)) return [];
  return readdirSync(DATA_DIR)
    .filter(f => f.startsWith('jobs-archive-') && f.endsWith('.json'))
    .sort()
    .reverse();
}

export function readArchive(month) {
  const archivePath = join(DATA_DIR, `jobs-archive-${month}.json`);
  if (!existsSync(archivePath)) return [];
  try {
    return JSON.parse(readFileSync(archivePath, 'utf-8'));
  } catch { return []; }
}
