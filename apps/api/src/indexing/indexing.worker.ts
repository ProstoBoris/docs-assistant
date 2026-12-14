import {
  Inject,
  Injectable,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { PgBoss, type Job, type JobWithMetadata } from 'pg-boss';
import {
  INDEXING_DEAD_LETTER_QUEUE,
  INDEXING_QUEUE,
  type IndexDocumentJob,
} from './indexing-queue.js';
import { IndexingService } from './indexing.service.js';

/** Jobs this app instance indexes at the same time. */
const CONCURRENCY = 2;

/** Takes indexing jobs off the queue and runs them. */
@Injectable()
export class IndexingWorker implements OnApplicationBootstrap {
  constructor(
    @Inject(PgBoss) private readonly boss: PgBoss,
    private readonly indexing: IndexingService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.boss.work(
      INDEXING_QUEUE,
      {
        localConcurrency: CONCURRENCY,
        includeMetadata: true,
        // New jobs wake the worker at once (the queue has `notify`), but
        // retries don't, so look for due retries every 2 s instead of
        // pg-boss's default of 30 s for such queues.
        notifyPollingIntervalSeconds: 2,
      },
      async ([job]: JobWithMetadata<IndexDocumentJob>[]) => {
        // A temporary error makes index() throw, and pg-boss tries the
        // job again later; on the last attempt it records the failure
        // on the document instead.
        await this.indexing.index(job.data.documentId, {
          lastAttempt: job.retryCount >= job.retryLimit,
        });
      },
    );

    // A job only lands here if every attempt died without an answer, so
    // the document would otherwise stay "processing" forever.
    await this.boss.work(
      INDEXING_DEAD_LETTER_QUEUE,
      async ([job]: Job<IndexDocumentJob>[]) => {
        await this.indexing.markAbandoned(job.data.documentId);
      },
    );
  }
}
