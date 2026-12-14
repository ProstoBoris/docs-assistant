import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Document } from '../documents/document.entity.js';
import { EmbeddingsModule } from '../embeddings/embeddings.module.js';
import { JobsModule } from '../jobs/jobs.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { DocumentChunk } from './document-chunk.entity.js';
import {
  DEFAULT_INDEXING_QUEUE_OPTIONS,
  INDEXING_QUEUE_OPTIONS,
  IndexingQueue,
} from './indexing-queue.js';
import { IndexingService } from './indexing.service.js';
import { IndexingWorker } from './indexing.worker.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Document, DocumentChunk]),
    StorageModule,
    EmbeddingsModule,
    JobsModule,
  ],
  providers: [
    IndexingService,
    IndexingQueue,
    IndexingWorker,
    {
      provide: INDEXING_QUEUE_OPTIONS,
      useValue: DEFAULT_INDEXING_QUEUE_OPTIONS,
    },
  ],
  exports: [IndexingService, IndexingQueue],
})
export class IndexingModule {}
