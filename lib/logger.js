// Structured logger with timestamps
// Usage: import { log } from './logger.js';
//        log.info('[module]', 'message');
//        log.warn('[module]', 'message');
//        log.error('[module]', 'message', error);

function timestamp() {
  return new Date().toISOString();
}

export const log = {
  info(...args) {
    console.log(`[${timestamp()}]`, ...args);
  },
  warn(...args) {
    console.warn(`[${timestamp()}]`, ...args);
  },
  error(...args) {
    console.error(`[${timestamp()}]`, ...args);
  }
};
