/** @type {import('ts-jest').JestConfigWithTsJest} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  rootDir: 'src',
  setupFiles: ['<rootDir>/../jest.setup.js'],
  testMatch: ['<rootDir>/tests/**/*.test.ts'],
};
