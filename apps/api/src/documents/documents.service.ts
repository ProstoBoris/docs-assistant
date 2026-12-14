import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { Repository } from 'typeorm';
import type { AuthUser } from '../auth/auth-user.js';
import { IndexingQueue } from '../indexing/indexing-queue.js';
import { FILE_STORAGE, type FileStorage } from '../storage/file-storage.js';
import { Document } from './document.entity.js';
import {
  toDocumentResponse,
  type DocumentResponse,
} from './document.response.js';
import { SUPPORTED_EXTENSIONS, detectContentType } from './file-types.js';

/** The parts of an uploaded file (as Multer delivers it) that are used here. */
export type IncomingFile = { originalname: string; buffer: Buffer };

@Injectable()
export class DocumentsService {
  private readonly logger = new Logger(DocumentsService.name);

  constructor(
    @InjectRepository(Document)
    private readonly documents: Repository<Document>,
    @Inject(FILE_STORAGE) private readonly storage: FileStorage,
    private readonly indexingQueue: IndexingQueue,
  ) {}

  async list(owner: AuthUser): Promise<DocumentResponse[]> {
    const documents = await this.documents.find({
      where: { ownerId: owner.id },
      order: { createdAt: 'DESC' },
    });
    return documents.map(toDocumentResponse);
  }

  async upload(owner: AuthUser, file: IncomingFile): Promise<DocumentResponse> {
    const filename = decodeFilename(file.originalname);
    const contentType = detectContentType(filename, file.buffer);
    if (!contentType) {
      throw new BadRequestException(
        `Unsupported file. Upload one of: ${SUPPORTED_EXTENSIONS.join(', ')}`,
      );
    }

    // The file goes to storage first. If saving the row then fails, the
    // file is removed again, so storage never holds files nobody can see.
    const id = randomUUID();
    const storageKey = `${owner.id}/${id}`;
    await this.storage.upload(storageKey, file.buffer, contentType);

    try {
      // The row and its indexing job are saved together, or neither is.
      const document = await this.documents.manager.transaction(
        async (manager) => {
          const saved = await manager.save(
            manager.create(Document, {
              id,
              ownerId: owner.id,
              filename,
              contentType,
              sizeBytes: file.buffer.length,
              storageKey,
              status: 'uploaded',
            }),
          );
          await this.indexingQueue.enqueue(id, manager);
          return saved;
        },
      );
      return toDocumentResponse(document);
    } catch (error) {
      await this.storage.delete(storageKey);
      throw error;
    }
  }

  /** Puts a failed document back in line to be indexed. */
  async reindex(owner: AuthUser, id: string): Promise<DocumentResponse> {
    return this.documents.manager.transaction(async (manager) => {
      // Locks the row, so two clicks on "Retry" can't queue two jobs.
      const document = await manager.findOne(Document, {
        where: { id, ownerId: owner.id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!document) {
        throw new NotFoundException('Document not found');
      }
      if (document.status !== 'failed') {
        throw new ConflictException(
          'Only a document whose indexing failed can be indexed again',
        );
      }

      document.status = 'uploaded';
      document.failureReason = null;
      await manager.save(document);
      await this.indexingQueue.enqueue(id, manager);
      return toDocumentResponse(document);
    });
  }

  async delete(owner: AuthUser, id: string): Promise<void> {
    // Filtering by owner means another user's document looks exactly like
    // one that doesn't exist: 404 either way, revealing nothing.
    const document = await this.documents.findOneBy({ id, ownerId: owner.id });
    if (!document) {
      throw new NotFoundException('Document not found');
    }

    await this.documents.remove(document);
    try {
      await this.storage.delete(document.storageKey);
    } catch (error) {
      // The row is gone, so the user sees the document deleted either way.
      // A leftover file only costs a little storage, so log it and move on.
      this.logger.warn(
        `Could not delete stored file ${document.storageKey}`,
        error,
      );
    }
  }
}

/**
 * Multer reads multipart filenames as Latin-1, which garbles names like
 * "Smlouva č. 1.pdf". Re-reading the same bytes as UTF-8 restores them.
 */
function decodeFilename(raw: string): string {
  const decoded = Buffer.from(raw, 'latin1').toString('utf8');
  return (decoded.includes('�') ? raw : decoded).slice(0, 255);
}
