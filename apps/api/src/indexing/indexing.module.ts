import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Document } from '../documents/document.entity.js';
import { EmbeddingsModule } from '../embeddings/embeddings.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { DocumentChunk } from './document-chunk.entity.js';
import { IndexingService } from './indexing.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Document, DocumentChunk]),
    StorageModule,
    EmbeddingsModule,
  ],
  providers: [IndexingService],
  exports: [IndexingService],
})
export class IndexingModule {}
