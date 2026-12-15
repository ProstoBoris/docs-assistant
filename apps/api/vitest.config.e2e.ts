import { defineConfig } from 'vitest/config';
import { TEST_DATABASE_URL } from './test/test-database.js';

export default defineConfig({
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    globalSetup: ['./test/global-setup.ts'],
    // Takes precedence over the values in .env.
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: TEST_DATABASE_URL,
      JWT_ACCESS_SECRET: 'test-only-secret-that-is-at-least-32-characters',
      // Azurite, with a container of its own so tests never touch dev files.
      AZURE_STORAGE_CONNECTION_STRING: 'UseDevelopmentStorage=true',
      AZURE_STORAGE_CONTAINER: 'documents-test',
      // Small, so tests reach the limit quickly.
      QUESTIONS_PER_DAY: '3',
      DEMO_QUESTIONS_PER_IP: '2',
      DEMO_QUESTIONS_PER_DAY: '3',
      // Lets tests pose as different visitors with X-Forwarded-For.
      TRUST_PROXY_HOPS: '1',
    },
    // Test files share one database, so run them one at a time.
    fileParallelism: false,
  },
});
