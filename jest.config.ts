import type { Config } from 'jest';
import { pathsToModuleNameMapper } from 'ts-jest';

const { compilerOptions } = require('./tsconfig.base.json');

const post0Paths: Record<string, string[]> = {};
for (const [alias, targets] of Object.entries<string[]>(
  compilerOptions.paths
)) {
  if (alias.startsWith('@post0/')) {
    post0Paths[alias] = targets;
  }
}

const config: Config = {
  testEnvironment: 'node',
  roots: [
    '<rootDir>/apps/backend',
    '<rootDir>/apps/orchestrator',
    '<rootDir>/libraries',
  ],
  testMatch: ['**/*.spec.ts'],
  transform: {
    '^.+\\.ts$': [
      'ts-jest',
      {
        tsconfig: '<rootDir>/tsconfig.jest.json',
        diagnostics: false,
      },
    ],
  },
  // monitor.controller.spec.ts is written for node:test, which jest cannot run
  testPathIgnorePatterns: [
    '/node_modules/',
    'monitor\\.controller\\.spec\\.ts$',
  ],
  moduleNameMapper: {
    ...pathsToModuleNameMapper(post0Paths, { prefix: '<rootDir>/' }),
    '^file-type$': '<rootDir>/jest/file-type.stub.js',
    '^isomorphic-dompurify$': '<rootDir>/jest/isomorphic-dompurify.stub.js',
  },
};

export default config;
