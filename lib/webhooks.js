// Discord webhook integration — config, sending, and retry queue
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';
import { atomicWriteJsonSync } from './atomic-write.js';
import { log } from './logger.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const WEBHOOK_PATH = join(__dirname, '..', 'data', 'webhook-config.json');
const WEBHOOK_QUEUE_PATH = join(__dirname, '..', 'data', 'webhook-queue.json');

export function loadWebhookConfig() {
  try { return JSON.parse(readFileSync(WEBHOOK_PATH, 'utf-8')); }
  catch { return {}; }
}

export function saveWebhookConfig(config) {
  try { atomicWriteJsonSync(WEBHOOK_PATH, config); } catch {}
}

function loadWebhookQueue() {
  try { return JSON.parse(readFileSync(WEBHOOK_QUEUE_PATH, 'utf-8')); }
  catch { return []; }
}

function saveWebhookQueue(queue) {
  try { atomicWriteJsonSync(WEBHOOK_QUEUE_PATH, queue); } catch {}
}

export async function sendDiscordWebhook(webhookUrl, payload) {
  const response = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`Discord returned ${response.status}: ${text.slice(0, 200)}`);
  }
}

export async function processWebhookQueue() {
  const queue = loadWebhookQueue();
  if (!queue.length) return;

  const now = Date.now();
  const remaining = [];

  for (const item of queue) {
    if (item.nextAttemptAt && now < item.nextAttemptAt) {
      remaining.push(item);
      continue;
    }

    try {
      await sendDiscordWebhook(item.webhookUrl, item.payload);
      log.info(`[webhook-queue] Delivered queued message (id=${item.id}, attempt=${item.attempts})`);
    } catch (err) {
      item.attempts = (item.attempts || 0) + 1;
      if (item.attempts >= 5) {
        log.error(`[webhook-queue] Dropped message after 5 failed attempts (id=${item.id}): ${err.message}`);
      } else {
        const backoffMs = Math.pow(2, item.attempts) * 1000;
        item.nextAttemptAt = now + backoffMs;
        item.lastError = err.message;
        log.warn(`[webhook-queue] Retry ${item.attempts}/5 in ${backoffMs / 1000}s (id=${item.id}): ${err.message}`);
        remaining.push(item);
      }
    }
  }

  saveWebhookQueue(remaining);
}

export function enqueueWebhook(webhookUrl, payload) {
  const queue = loadWebhookQueue();
  queue.push({
    id: crypto.randomBytes(4).toString('hex'),
    webhookUrl,
    payload,
    attempts: 0,
    nextAttemptAt: 0,
    enqueuedAt: new Date().toISOString()
  });
  saveWebhookQueue(queue);
}
