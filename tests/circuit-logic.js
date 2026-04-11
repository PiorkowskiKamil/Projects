/**
 * Pure circuit-breaker state machine, extracted from appliers/orchestrator.js for testing.
 * Any change to the thresholds or logic in orchestrator.js must be mirrored here.
 *
 * The real implementation wraps these in loadRateLimits/saveRateLimits file I/O.
 * Here we operate on plain objects so tests stay fast and side-effect free.
 */

export const CIRCUIT_DELAY_3 = 5 * 60 * 1000;  // 5 min in ms
export const CIRCUIT_SKIP_5  = 30 * 60 * 1000; // 30 min in ms

export function makeCircuit() {
  return { consecutiveFailures: 0, blockedUntil: 0 };
}

/**
 * Check whether a circuit is open (blocked).
 * @param {object} circuit - Circuit state { consecutiveFailures, blockedUntil }
 * @param {number} [now]   - Current epoch ms (injectable for testing)
 * @returns {{ allowed: boolean, blockedUntilMs?: number }}
 */
export function checkCircuit(circuit, now = Date.now()) {
  if (circuit.blockedUntil > now) {
    return { allowed: false, blockedUntilMs: circuit.blockedUntil };
  }
  return { allowed: true };
}

/**
 * Record a success — resets consecutive failures and block.
 * Mutates the circuit object in place (mirrors orchestrator behaviour).
 */
export function recordSuccess(circuit) {
  circuit.consecutiveFailures = 0;
  circuit.blockedUntil = 0;
}

/**
 * Record a failure — increments counter and sets blockedUntil when thresholds hit.
 * @param {object} circuit - Circuit state (mutated in place)
 * @param {number} [now]   - Current epoch ms (injectable for testing)
 * @returns {object}       - Shallow copy of updated circuit state
 */
export function recordFailure(circuit, now = Date.now()) {
  circuit.consecutiveFailures += 1;

  if (circuit.consecutiveFailures >= 5) {
    circuit.blockedUntil = now + CIRCUIT_SKIP_5;
  } else if (circuit.consecutiveFailures >= 3) {
    circuit.blockedUntil = now + CIRCUIT_DELAY_3;
  }

  return { ...circuit };
}
