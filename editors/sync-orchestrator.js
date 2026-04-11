// Sync orchestrator — coordinates push/pull/upload across multiple portals
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { getPortalFields, resolveConflicts } from './field-mapping.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, '..', 'data');
const HISTORY_PATH = join(DATA_DIR, 'sync-history.json');

// ── Editor registry ──────────────────────────────────────────

const editorModules = {};

export function registerEditor(portal, EditorClass) {
  editorModules[portal] = EditorClass;
}

function getEditor(portal, credentials, browser) {
  const EditorClass = editorModules[portal];
  if (!EditorClass) return null;
  return new EditorClass(portal, credentials, browser);
}

// ── SSE for sync progress ────────────────────────────────────

const syncSSEClients = new Set();

export function addSyncSSEClient(res) {
  syncSSEClients.add(res);
  res.on('close', () => syncSSEClients.delete(res));
}

function emitSyncSSE(event) {
  const data = JSON.stringify(event);
  for (const client of syncSSEClients) {
    try { client.write(`data: ${data}\n\n`); }
    catch { syncSSEClients.delete(client); }
  }
}

// ── Sync history ─────────────────────────────────────────────

function loadHistory() {
  try { return JSON.parse(readFileSync(HISTORY_PATH, 'utf-8')); }
  catch { return { lastSync: null, perPortal: {} }; }
}

function saveHistory(data) {
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(HISTORY_PATH, JSON.stringify(data, null, 2));
}

export function getSyncStatus() {
  return loadHistory();
}

function recordSync(portal, operation, result) {
  const history = loadHistory();
  if (!history.perPortal[portal]) history.perPortal[portal] = {};
  const entry = history.perPortal[portal];

  if (operation === 'push') {
    entry.lastPush = new Date().toISOString();
    entry.lastPushFields = result.fieldsUpdated || [];
    entry.lastPushStatus = result.success ? 'success' : 'partial';
  } else if (operation === 'pull') {
    entry.lastPull = new Date().toISOString();
    entry.lastPullStatus = result.success ? 'success' : 'failed';
  } else if (operation === 'upload') {
    entry.lastUpload = new Date().toISOString();
    entry.lastUploadStatus = result.success ? 'success' : 'failed';
  }

  history.lastSync = new Date().toISOString();
  saveHistory(history);
}

// ── Push to a single portal ──────────────────────────────────

export async function pushToPortal(portal, profile, fields, getCredentials, getBrowser) {
  const creds = getCredentials(portal);
  if (!creds) throw new Error(`No credentials for ${portal}`);

  const portalFields = getPortalFields(portal);
  const validFields = fields.filter(f => portalFields.push.includes(f));
  if (!validFields.length) throw new Error(`Portal ${portal} does not support pushing these fields`);

  const browser = await getBrowser(portal);
  const editor = getEditor(portal, creds, browser);
  if (!editor) throw new Error(`No editor module for ${portal}`);

  emitSyncSSE({ type: 'sync_start', portal, operation: 'push', fields: validFields });

  try {
    const result = await editor.pushProfile(profile, validFields);
    recordSync(portal, 'push', result);
    emitSyncSSE({ type: 'sync_complete', portal, operation: 'push', ...result });
    return result;
  } catch (err) {
    emitSyncSSE({ type: 'sync_error', portal, operation: 'push', error: err.message });
    throw err;
  }
}

// ── Pull from a single portal ────────────────────────────────

export async function pullFromPortal(portal, getCredentials, getBrowser) {
  const creds = getCredentials(portal);
  if (!creds) throw new Error(`No credentials for ${portal}`);

  const browser = await getBrowser(portal);
  const editor = getEditor(portal, creds, browser);
  if (!editor) throw new Error(`No editor module for ${portal}`);

  emitSyncSSE({ type: 'sync_start', portal, operation: 'pull' });

  try {
    const result = await editor.pullProfile();
    recordSync(portal, 'pull', result);
    emitSyncSSE({ type: 'sync_complete', portal, operation: 'pull', fieldCount: Object.keys(result.profile || {}).length });
    return result;
  } catch (err) {
    emitSyncSSE({ type: 'sync_error', portal, operation: 'pull', error: err.message });
    throw err;
  }
}

// ── Upload CV to a single portal ─────────────────────────────

export async function uploadCVToPortal(portal, pdfPath, getCredentials, getBrowser) {
  const creds = getCredentials(portal);
  if (!creds) throw new Error(`No credentials for ${portal}`);

  const portalFields = getPortalFields(portal);
  if (!portalFields.upload) throw new Error(`Portal ${portal} does not support CV upload`);

  const browser = await getBrowser(portal);
  const editor = getEditor(portal, creds, browser);
  if (!editor) throw new Error(`No editor module for ${portal}`);

  emitSyncSSE({ type: 'sync_start', portal, operation: 'upload' });

  try {
    const result = await editor.uploadCV(pdfPath);
    recordSync(portal, 'upload', result);
    emitSyncSSE({ type: 'sync_complete', portal, operation: 'upload' });
    return result;
  } catch (err) {
    emitSyncSSE({ type: 'sync_error', portal, operation: 'upload', error: err.message });
    throw err;
  }
}

// ── Push to all portals ──────────────────────────────────────

export async function pushToAll(portals, profile, fields, getCredentials, getBrowser) {
  const results = [];
  for (const portal of portals) {
    try {
      const result = await pushToPortal(portal, profile, fields, getCredentials, getBrowser);
      results.push({ portal, ...result });
    } catch (err) {
      results.push({ portal, success: false, error: err.message });
    }
    // Delay between portals
    await new Promise(r => setTimeout(r, 3000 + Math.random() * 5000));
  }
  return results;
}

// ── Pull from all portals + resolve conflicts ────────────────

export async function pullFromAll(portals, localProfile, getCredentials, getBrowser) {
  const portalResults = [];
  for (const portal of portals) {
    try {
      const result = await pullFromPortal(portal, getCredentials, getBrowser);
      portalResults.push(result);
    } catch (err) {
      portalResults.push({ success: false, source: portal, profile: null, error: err.message });
    }
    await new Promise(r => setTimeout(r, 3000 + Math.random() * 5000));
  }

  // Resolve conflicts across all pulled data
  const successfulPulls = portalResults.filter(r => r.success && r.profile);
  const { merged, conflicts } = resolveConflicts(localProfile, successfulPulls);

  return {
    portalResults,
    merged,
    conflicts,
    pullCount: successfulPulls.length
  };
}

// ── Upload CV to all portals ─────────────────────────────────

export async function uploadCVToAll(portals, pdfPath, getCredentials, getBrowser) {
  const results = [];
  for (const portal of portals) {
    try {
      const result = await uploadCVToPortal(portal, pdfPath, getCredentials, getBrowser);
      results.push({ portal, ...result });
    } catch (err) {
      results.push({ portal, success: false, error: err.message });
    }
    await new Promise(r => setTimeout(r, 3000 + Math.random() * 5000));
  }
  return results;
}
