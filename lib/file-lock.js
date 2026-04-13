// Promise-based per-file mutex for safe concurrent JSON read-modify-write
import { readFileSync, existsSync } from 'fs';
import { atomicWriteJsonSync } from './atomic-write.js';

const locks = new Map();

/**
 * Acquire a per-file lock, read JSON, apply transform, write atomically, release.
 * @param {string} filePath - Path to JSON file
 * @param {function} transformFn - Receives current data, returns updated data
 * @returns {Promise<*>} Result of transformFn
 */
export async function lockedWriteJson(filePath, transformFn) {
  const prev = locks.get(filePath) || Promise.resolve();
  let release;
  const next = new Promise(resolve => { release = resolve; });
  locks.set(filePath, next);

  try {
    await prev;
    let current = null;
    try {
      if (existsSync(filePath)) {
        current = JSON.parse(readFileSync(filePath, 'utf-8'));
      }
    } catch {
      current = null;
    }
    const updated = await transformFn(current);
    atomicWriteJsonSync(filePath, updated);
    return updated;
  } finally {
    release();
  }
}

/**
 * Synchronous locked write — blocks concurrent async callers but not sync callers.
 * Use only where async is not possible.
 * @param {string} filePath
 * @param {function} transformFn - Receives current data, returns updated data
 * @returns {*} Result of transformFn
 */
export function lockedWriteJsonSync(filePath, transformFn) {
  let current = null;
  try {
    if (existsSync(filePath)) {
      current = JSON.parse(readFileSync(filePath, 'utf-8'));
    }
  } catch {
    current = null;
  }
  const updated = transformFn(current);
  atomicWriteJsonSync(filePath, updated);
  return updated;
}
