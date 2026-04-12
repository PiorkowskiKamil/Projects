// Atomic file write — writes to a .tmp sibling then renames to avoid partial writes
import { writeFileSync, renameSync } from 'fs';

export function atomicWriteSync(filePath, data) {
  const tmp = filePath + '.tmp';
  writeFileSync(tmp, data);
  renameSync(tmp, filePath);
}

export function atomicWriteJsonSync(filePath, obj) {
  atomicWriteSync(filePath, JSON.stringify(obj, null, 2));
}
