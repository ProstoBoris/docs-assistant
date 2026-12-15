import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IndexingModule } from '../indexing/indexing.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { Document } from './document.entity.js';
import { DocumentsController } from './documents.controller.js';
import { DocumentsService } from './documents.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Document]),
    StorageModule,
    IndexingModule,
  ],
  controllers: [DocumentsController],
  providers: [DocumentsService],
  // The demo uploads its sample documents through it.
  exports: [DocumentsService],
})
export class DocumentsModule {}
