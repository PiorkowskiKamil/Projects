// Atomic file write — writes to a .tmp sibling then renames to avoid partial writes
import { writeFileSync, renameSync, unlinkSync, existsSync, mkdirSync } from 'fs';
import { dirname } from 'path';

export function atomicWriteSync(filePath, data) {
  mkdirSync(dirname(filePath), { recursive: true });
  const tmp = filePath + '.tmp';
  try {
    writeFileSync(tmp, data);
    renameSync(tmp, filePath);
  } catch (err) {
    try { if (existsSync(tmp)) unlinkSync(tmp); } catch {}
    throw err;
  }
}

export function atomicWriteJsonSync(filePath, obj) {
  atomicWriteSync(filePath, JSON.stringify(obj, null, 2));
}
