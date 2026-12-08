import 'reflect-metadata';
import dataSource from './data-source.js';

/**
 * Applies pending migrations and exits. The container runs this before
 * starting the API, so a new version never runs against an old schema.
 */
await dataSource.initialize();
try {
  const applied = await dataSource.runMigrations();
  console.log(`Applied ${applied.length} migration(s).`);
} finally {
  await dataSource.destroy();
}
