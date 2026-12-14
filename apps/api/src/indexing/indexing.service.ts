import { Inject, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Document } from '../documents/document.entity.js';
import { EMBEDDINGS, type Embeddings } from '../embeddings/embeddings.js';
import { FILE_STORAGE, type FileStorage } from '../storage/file-storage.js';
import { chunkPages } from './chunk-text.js';
import { DocumentChunk } from './document-chunk.entity.js';
import { extractText, UnreadableDocumentError } from './extract-text.js';

const SERVER_PROBLEM =
  'Indexing failed because of a server problem. Try again later.';

/** Rows per INSERT, so a long document doesn't become one huge query. */
const INSERT_BATCH_SIZE = 100;

/**
 * Makes a document answerable: reads its file, splits the text into
 * chunks, embeds them, and stores the chunks with their embeddings.
 */
@Injectable()
export class IndexingService {
  private readonly logger = new Logger(IndexingService.name);

  constructor(
    @InjectRepository(Document)
    private readonly documents: Repository<Document>,
    @Inject(FILE_STORAGE) private readonly storage: FileStorage,
    @Inject(EMBEDDINGS) private readonly embeddings: Embeddings,
  ) {}

  /**
   * Indexes a document, replacing any chunks from an earlier run, and
   * marks it "ready", or "failed" with the reason.
   *
   * A file that can't be read fails for good. Any other error (an outage)
   * fails the document only when `lastAttempt` is true; otherwise index()
   * rethrows it, the document stays "processing", and the caller (the
   * job queue) tries again later.
   */
  async index(
    documentId: string,
    { lastAttempt = true }: { lastAttempt?: boolean } = {},
  ): Promise<void> {
    const document = await this.documents.findOneBy({ id: documentId });
    if (!document) {
      return; // Deleted before its turn came.
    }
    await this.documents.update(documentId, {
      status: 'processing',
      failureReason: null,
    });

    try {
      const data = await this.storage.download(document.storageKey);
      const pages = await extractText(data, document.contentType);
      const chunks = chunkPages(pages);
      const vectors = await this.embeddings.embed(
        chunks.map((chunk) => chunk.content),
      );

      await this.documents.manager.transaction(async (manager) => {
        // Locks the row, so a delete can't happen halfway through, and
        // finds out whether the document was deleted while embedding.
        const current = await manager.findOne(Document, {
          where: { id: documentId },
          lock: { mode: 'pessimistic_write' },
        });
        if (!current) {
          return;
        }
        await manager.delete(DocumentChunk, { documentId });
        for (let start = 0; start < chunks.length; start += INSERT_BATCH_SIZE) {
          await manager.insert(
            DocumentChunk,
            chunks.slice(start, start + INSERT_BATCH_SIZE).map((chunk, i) => ({
              documentId,
              chunkIndex: chunk.index,
              page: chunk.page,
              content: chunk.content,
              embedding: vectors[start + i],
            })),
          );
        }
        await manager.update(Document, documentId, { status: 'ready' });
      });

      this.logger.log(
        `Indexed document ${documentId}: ${chunks.length} chunks`,
      );
    } catch (error) {
      if (error instanceof UnreadableDocumentError) {
        await this.markFailed(documentId, error.message);
        return;
      }
      if (!lastAttempt) {
        this.logger.warn(
          `Could not index document ${documentId}; will try again`,
          error,
        );
        throw error;
      }
      this.logger.error(`Could not index document ${documentId}`, error);
      await this.markFailed(documentId, SERVER_PROBLEM);
    }
  }

  /**
   * Fails a document whose indexing was given up on without an answer.
   * Leaves it alone if it was indexed after all, or failed already.
   */
  async markAbandoned(documentId: string): Promise<void> {
    await this.documents.update(
      { id: documentId, status: In(['uploaded', 'processing']) },
      { status: 'failed', failureReason: SERVER_PROBLEM },
    );
  }

  private async markFailed(documentId: string, reason: string): Promise<void> {
    await this.documents.update(documentId, {
      status: 'failed',
      failureReason: reason,
    });
  }
}
