import {
  makeCircuit,
  checkCircuit,
  recordSuccess,
  recordFailure,
  CIRCUIT_DELAY_3,
  CIRCUIT_SKIP_5,
} from './circuit-logic.js';

const NOW = 1_700_000_000_000; // fixed epoch for deterministic tests

// ── checkCircuit ──────────────────────────────────────────────────────────────

describe('checkCircuit — initial state', () => {
  test('fresh circuit is allowed', () => {
    const circuit = makeCircuit();
    expect(checkCircuit(circuit, NOW)).toEqual({ allowed: true });
  });

  test('circuit with blockedUntil in the past is allowed', () => {
    const circuit = { consecutiveFailures: 3, blockedUntil: NOW - 1000 };
    expect(checkCircuit(circuit, NOW)).toEqual({ allowed: true });
  });

  test('circuit with blockedUntil exactly at now is allowed (boundary)', () => {
    // blockedUntil === now: NOT > now, so allowed
    const circuit = { consecutiveFailures: 3, blockedUntil: NOW };
    expect(checkCircuit(circuit, NOW)).toEqual({ allowed: true });
  });
});

describe('checkCircuit — blocked state', () => {
  test('circuit with blockedUntil in the future is blocked', () => {
    const blockedUntil = NOW + 5 * 60 * 1000;
    const circuit = { consecutiveFailures: 3, blockedUntil };
    const result = checkCircuit(circuit, NOW);
    expect(result.allowed).toBe(false);
    expect(result.blockedUntilMs).toBe(blockedUntil);
  });

  test('returns exact blockedUntilMs from state', () => {
    const blockedUntil = NOW + 99999;
    const circuit = { consecutiveFailures: 5, blockedUntil };
    expect(checkCircuit(circuit, NOW).blockedUntilMs).toBe(blockedUntil);
  });
});

// ── recordSuccess ─────────────────────────────────────────────────────────────

describe('recordSuccess', () => {
  test('resets consecutiveFailures to 0', () => {
    const circuit = { consecutiveFailures: 4, blockedUntil: NOW + 1000 };
    recordSuccess(circuit);
    expect(circuit.consecutiveFailures).toBe(0);
  });

  test('clears blockedUntil to 0', () => {
    const circuit = { consecutiveFailures: 5, blockedUntil: NOW + 30 * 60 * 1000 };
    recordSuccess(circuit);
    expect(circuit.blockedUntil).toBe(0);
  });

  test('circuit is allowed immediately after success', () => {
    const circuit = { consecutiveFailures: 5, blockedUntil: NOW + 30 * 60 * 1000 };
    recordSuccess(circuit);
    expect(checkCircuit(circuit, NOW).allowed).toBe(true);
  });
});

// ── recordFailure — failure counting ─────────────────────────────────────────

describe('recordFailure — below threshold', () => {
  test('1st failure: consecutiveFailures = 1, no block', () => {
    const circuit = makeCircuit();
    const result = recordFailure(circuit, NOW);
    expect(result.consecutiveFailures).toBe(1);
    expect(result.blockedUntil).toBe(0);
  });

  test('2nd failure: consecutiveFailures = 2, no block', () => {
    const circuit = makeCircuit();
    recordFailure(circuit, NOW);
    const result = recordFailure(circuit, NOW);
    expect(result.consecutiveFailures).toBe(2);
    expect(result.blockedUntil).toBe(0);
  });

  test('circuit is still allowed after 2 failures', () => {
    const circuit = makeCircuit();
    recordFailure(circuit, NOW);
    recordFailure(circuit, NOW);
    expect(checkCircuit(circuit, NOW).allowed).toBe(true);
  });
});

describe('recordFailure — 3-failure threshold (5-min delay)', () => {
  test('3rd failure sets blockedUntil = now + 5 min', () => {
    const circuit = makeCircuit();
    recordFailure(circuit, NOW);
    recordFailure(circuit, NOW);
    const result = recordFailure(circuit, NOW);
    expect(result.consecutiveFailures).toBe(3);
    expect(result.blockedUntil).toBe(NOW + CIRCUIT_DELAY_3);
  });

  test('circuit is blocked after 3 failures', () => {
    const circuit = makeCircuit();
    recordFailure(circuit, NOW);
    recordFailure(circuit, NOW);
    recordFailure(circuit, NOW);
    expect(checkCircuit(circuit, NOW).allowed).toBe(false);
  });

  test('4th failure keeps 5-min delay (not yet at 5)', () => {
    const circuit = makeCircuit();
    for (let i = 0; i < 3; i++) recordFailure(circuit, NOW);
    const result = recordFailure(circuit, NOW);
    expect(result.consecutiveFailures).toBe(4);
    expect(result.blockedUntil).toBe(NOW + CIRCUIT_DELAY_3);
  });
});

describe('recordFailure — 5-failure threshold (30-min skip)', () => {
  test('5th failure sets blockedUntil = now + 30 min', () => {
    const circuit = makeCircuit();
    for (let i = 0; i < 4; i++) recordFailure(circuit, NOW);
    const result = recordFailure(circuit, NOW);
    expect(result.consecutiveFailures).toBe(5);
    expect(result.blockedUntil).toBe(NOW + CIRCUIT_SKIP_5);
  });

  test('6th+ failure keeps 30-min skip (no further escalation)', () => {
    const circuit = makeCircuit();
    for (let i = 0; i < 5; i++) recordFailure(circuit, NOW);
    const result = recordFailure(circuit, NOW);
    expect(result.consecutiveFailures).toBe(6);
    expect(result.blockedUntil).toBe(NOW + CIRCUIT_SKIP_5);
  });
});

describe('recordFailure — recovery cycle', () => {
  test('success after 3 failures allows circuit again', () => {
    const circuit = makeCircuit();
    for (let i = 0; i < 3; i++) recordFailure(circuit, NOW);
    expect(checkCircuit(circuit, NOW).allowed).toBe(false);
    recordSuccess(circuit);
    expect(checkCircuit(circuit, NOW).allowed).toBe(true);
  });

  test('success after 5 failures resets to clean state', () => {
    const circuit = makeCircuit();
    for (let i = 0; i < 5; i++) recordFailure(circuit, NOW);
    recordSuccess(circuit);
    expect(circuit.consecutiveFailures).toBe(0);
    expect(circuit.blockedUntil).toBe(0);
  });

  test('single failure after recovery does not re-block', () => {
    const circuit = makeCircuit();
    for (let i = 0; i < 3; i++) recordFailure(circuit, NOW);
    recordSuccess(circuit);
    recordFailure(circuit, NOW);
    expect(circuit.consecutiveFailures).toBe(1);
    expect(checkCircuit(circuit, NOW).allowed).toBe(true);
  });
});
