export default {
  testMatch: ['**/tests/**/*.test.js'],
  transform: {},
  // Circuit breaker tests now use a temp file, so parallel is safe
  maxWorkers: '50%',
};
