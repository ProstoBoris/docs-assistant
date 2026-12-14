import {
  Inject,
  Logger,
  Module,
  type OnApplicationShutdown,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PgBoss } from 'pg-boss';
import type { Env } from '../config/env.schema.js';

/**
 * A job queue that lives in the app's own PostgreSQL database, so
 * background work needs no extra service such as Redis. pg-boss keeps its
 * tables in a schema of its own ("pgboss") and creates and upgrades them
 * itself when it starts, outside the TypeORM migrations.
 */
@Module({
  providers: [
    {
      provide: PgBoss,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        new PgBoss({
          connectionString: config.get('DATABASE_URL', { infer: true }),
          // TypeORM has a pool of its own; keep the total well under the
          // connection limit of a small Azure database.
          max: 4,
          // Wakes workers as soon as a job is created, instead of on their
          // next poll, for queues created with `notify: true`.
          useListenNotify: true,
        }),
    },
  ],
  exports: [PgBoss],
})
export class JobsModule implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger('PgBoss');

  constructor(@Inject(PgBoss) private readonly boss: PgBoss) {}

  async onModuleInit(): Promise<void> {
    // Without a listener, an "error" event would crash the process.
    this.boss.on('error', (error) => this.logger.error(error));
    await this.boss.start();
  }

  async onApplicationShutdown(): Promise<void> {
    // Lets running jobs finish (up to 30 s). A job cut off after that is
    // picked up again once it expires.
    await this.boss.stop({ graceful: true, timeout: 30_000 });
  }
}
