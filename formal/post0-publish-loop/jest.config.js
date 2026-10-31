const path = require('path');

const root = path.resolve(__dirname, '../..');

module.exports = {
  rootDir: root,
  testMatch: ['<rootDir>/formal/post0-publish-loop/*.spec.ts'],
  testEnvironment: 'node',
  transform: {
    '^.+\\.ts$': [
      'ts-jest',
      { tsconfig: '<rootDir>/tsconfig.base.json', isolatedModules: true, diagnostics: false },
    ],
  },
  moduleNameMapper: {
    '^@gitroom/orchestrator/(.*)$': '<rootDir>/apps/orchestrator/src/$1',
    '^@gitroom/nestjs-libraries/(.*)$': '<rootDir>/libraries/nestjs-libraries/src/$1',
    '^@gitroom/helpers/(.*)$': '<rootDir>/libraries/helpers/src/$1',
  },
};
