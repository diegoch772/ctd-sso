/** @type {import('jest').Config} */
export default {
  testEnvironment: 'node',
  extensionsToTreatAsEsm: ['.ts'],
  transform: { '^.+\\.ts$': ['ts-jest', { useESM: true }] },
  testMatch: ['<rootDir>/test/**/*.test.ts'],
  testPathIgnorePatterns: ['/node_modules/', '<rootDir>/test/integration/'],
  // Arranque y conexión, que necesitan un proceso o un servidor reales. Si cambia esta lista, debe
  // cambiar igual en SonarQube.
  collectCoverageFrom: ['src/**/*.ts', '!src/server/main.ts', '!src/config/mongo.ts'],
  coverageThreshold: {
    global: { lines: 90, branches: 90, functions: 90, statements: 90 },
  },
};
