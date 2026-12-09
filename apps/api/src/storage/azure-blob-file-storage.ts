import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BlobServiceClient, type ContainerClient } from '@azure/storage-blob';
import type { Env } from '../config/env.schema.js';
import type { FileStorage } from './file-storage.js';

/** Stores files as blobs in one Azure Blob Storage container. */
@Injectable()
export class AzureBlobFileStorage implements FileStorage, OnModuleInit {
  private readonly logger = new Logger(AzureBlobFileStorage.name);
  private readonly container: ContainerClient;

  constructor(config: ConfigService<Env, true>) {
    this.container = BlobServiceClient.fromConnectionString(
      config.get('AZURE_STORAGE_CONNECTION_STRING', { infer: true }),
    ).getContainerClient(
      config.get('AZURE_STORAGE_CONTAINER', { infer: true }),
    );
  }

  /** Creates the container on startup if it doesn't exist yet. */
  async onModuleInit(): Promise<void> {
    // No "access" option: the container stays private, so files can only
    // be read through the API, which checks who is asking.
    const { succeeded } = await this.container.createIfNotExists();
    if (succeeded) {
      this.logger.log(
        `Created storage container ${this.container.containerName}`,
      );
    }
  }

  async upload(key: string, data: Buffer, contentType: string): Promise<void> {
    await this.container.getBlockBlobClient(key).uploadData(data, {
      blobHTTPHeaders: { blobContentType: contentType },
    });
  }

  download(key: string): Promise<Buffer> {
    return this.container.getBlockBlobClient(key).downloadToBuffer();
  }

  async delete(key: string): Promise<void> {
    await this.container.getBlockBlobClient(key).deleteIfExists();
  }
}
