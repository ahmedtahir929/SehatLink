import type { Config } from 'jest';

const config: Config = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  testMatch: ['**/*.test.ts'],
  clearMocks: true,
  collectCoverageFrom: [
    'src/core/**/*.ts',
    'src/modules/**/*.service.ts',
    'src/modules/**/*.controller.ts',
    'src/middleware/**/*.ts',
    '!**/*.stub.ts',
  ],
  coverageDirectory: 'coverage',
  coverageThreshold: {
    global: {
      statements: 70,
      branches: 60,
      functions: 70,
      lines: 70,
    },
  },
  setupFiles: ['<rootDir>/tests/setup.ts'],
};

export default config;
