import type { INestApplication } from '@nestjs/common';
import { PgBoss } from 'pg-boss';
import { DataSource } from 'typeorm';

/**
 * Empties every table and the job queue, so each test starts from a
 * known state.
 */
export async function resetDatabase(app: INestApplication): Promise<void> {
  await app.get(PgBoss).deleteAllJobs();
  const dataSource = app.get(DataSource);
  const tables = dataSource.entityMetadatas
    .map((entity) => `"${entity.tableName}"`)
    .join(', ');
  await dataSource.query(`TRUNCATE ${tables} RESTART IDENTITY CASCADE`);
}
