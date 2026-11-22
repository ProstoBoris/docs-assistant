import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';
import { TEST_DATABASE_URL } from './test/test-database.js';

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    globalSetup: ['./test/global-setup.ts'],
    // Takes precedence over the DATABASE_URL in .env.
    env: { NODE_ENV: 'test', DATABASE_URL: TEST_DATABASE_URL },
    // Test files share one database, so run them one at a time.
    fileParallelism: false,
  },
});
