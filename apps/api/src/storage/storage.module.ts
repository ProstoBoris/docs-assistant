import { Module } from '@nestjs/common';
import { AzureBlobFileStorage } from './azure-blob-file-storage.js';
import { FILE_STORAGE } from './file-storage.js';

@Module({
  providers: [{ provide: FILE_STORAGE, useClass: AzureBlobFileStorage }],
  exports: [FILE_STORAGE],
})
export class StorageModule {}
