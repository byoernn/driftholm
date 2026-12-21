// Balance-Messung (npm run balance) – getrennt von npm test, weil sie nur misst und protokolliert.
export default { test: { include: ['tests/sim/**/*.test.ts'], testTimeout: 3_600_000 } };
