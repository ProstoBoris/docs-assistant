/**
 * The database the end-to-end tests run against. It is separate from the
 * development database, because the tests empty its tables between runs.
 */
export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  'postgres://docs:docs@localhost:5433/docs_assistant_test';
