import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { PgBoss, type Db, type Queue } from 'pg-boss';
import type { EntityManager } from 'typeorm';

export const INDEXING_QUEUE = 'index-document';

export type IndexDocumentJob = { documentId: string };

/** Retry and timeout settings for indexing jobs. */
export type IndexingQueueOptions = Pick<
  Queue,
  'retryLimit' | 'retryDelay' | 'retryBackoff' | 'expireInSeconds' | 'notify'
>;

export const INDEXING_QUEUE_OPTIONS = Symbol('INDEXING_QUEUE_OPTIONS');

export const DEFAULT_INDEXING_QUEUE_OPTIONS: IndexingQueueOptions = {
  // An outage (OpenAI, storage, database) gets three more tries, waiting
  // longer each time (15-30 s, then 30-60 s, then 1-2 min), before the
  // document is marked as failed.
  retryLimit: 3,
  retryDelay: 15,
  retryBackoff: true,
  // A job still running after 10 minutes is assumed lost (for example,
  // the container was stopped mid-job) and is tried again.
  expireInSeconds: 600,
  notify: true,
};

/** Puts documents in line to be indexed in the background. */
@Injectable()
export class IndexingQueue implements OnModuleInit {
  constructor(
    @Inject(PgBoss) private readonly boss: PgBoss,
    @Inject(INDEXING_QUEUE_OPTIONS)
    private readonly options: IndexingQueueOptions,
  ) {}

  async onModuleInit(): Promise<void> {
    // Creates the queue on first start; updates its settings after that.
    const existing = await this.boss.getQueue(INDEXING_QUEUE);
    if (existing) {
      await this.boss.updateQueue(INDEXING_QUEUE, this.options);
    } else {
      await this.boss.createQueue(INDEXING_QUEUE, this.options);
    }
  }

  /**
   * Adds an indexing job. Given the EntityManager of an open transaction,
   * the job is created inside it, so it exists exactly when the rest of
   * the transaction commits: never a job without its document, nor a
   * document left waiting for a job that was never created.
   */
  async enqueue(documentId: string, manager?: EntityManager): Promise<void> {
    const data: IndexDocumentJob = { documentId };
    await this.boss.send(INDEXING_QUEUE, data, {
      db: manager ? transactionDb(manager) : undefined,
    });
  }
}

/** Lets pg-boss run its SQL on a TypeORM transaction's connection. */
function transactionDb(manager: EntityManager): Db {
  const queryRunner = manager.queryRunner;
  if (!queryRunner?.isTransactionActive) {
    throw new Error('enqueue() needs the manager of an open transaction');
  }
  return {
    executeSql: async (text, values) => {
      const result = await queryRunner.query(text, values, true);
      return { rows: result.records };
    },
  };
}
