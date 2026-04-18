#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const SOURCES = [
  'data/jobs.json',
  'data/runs.json',
  'data/company-ratings.json',
  'data/classification-cache.json',
  'data/apply-queue.json',
  'data/profile.json',
  'data/credentials.enc',
  'data/description-cache.json',
];

const BACKUPS_DIR = 'backups';
const RETENTION = 14;

const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const destDir = path.join(BACKUPS_DIR, stamp);
fs.mkdirSync(destDir, { recursive: true });

let copied = 0;
for (const src of SOURCES) {
  if (!fs.existsSync(src)) {
    console.warn(`[backup] skip (missing): ${src}`);
    continue;
  }
  const dest = path.join(destDir, path.basename(src));
  fs.copyFileSync(src, dest);
  console.log(`[backup] copied: ${src} -> ${dest}`);
  copied++;
}
console.log(`[backup] wrote ${copied} file(s) to ${destDir}`);

const entries = fs.readdirSync(BACKUPS_DIR, { withFileTypes: true })
  .filter(e => e.isDirectory())
  .map(e => e.name)
  .sort();

const toPrune = entries.slice(0, Math.max(0, entries.length - RETENTION));
for (const name of toPrune) {
  const full = path.join(BACKUPS_DIR, name);
  fs.rmSync(full, { recursive: true, force: true });
  console.log(`[backup] pruned: ${full}`);
}
console.log(`[backup] retention: kept ${Math.min(entries.length, RETENTION)}/${entries.length}, pruned ${toPrune.length}`);
