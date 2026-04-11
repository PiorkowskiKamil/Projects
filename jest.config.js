export default {
  testMatch: ['**/tests/**/*.test.js'],
  transform: {},
  // Run tests serially to prevent race conditions on shared files
  // (orchestrator-circuit.test.js reads/writes data/rate-limits.json)
  maxWorkers: 1,
};
