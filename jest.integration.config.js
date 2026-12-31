import unitConfig from './jest.config.js';

/** @type {import('jest').Config} */
export default {
  testEnvironment: unitConfig.testEnvironment,
  extensionsToTreatAsEsm: unitConfig.extensionsToTreatAsEsm,
  transform: unitConfig.transform,
  testMatch: ['<rootDir>/test/integration/**/*.int.test.ts'],
};
