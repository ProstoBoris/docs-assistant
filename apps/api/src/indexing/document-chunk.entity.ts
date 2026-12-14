import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { Document } from '../documents/document.entity.js';
import { EMBEDDING_DIMENSIONS } from '../embeddings/embeddings.js';

/**
 * A piece of a document's text with its embedding. Questions are answered
 * by finding the chunks whose embeddings are closest to the question's.
 */
@Entity({ name: 'document_chunks' })
@Unique(['documentId', 'chunkIndex'])
// Created by hand in its migration, since TypeORM can't describe an HNSW
// index; synchronize: false stops it from trying to drop or recreate it.
@Index('IDX_document_chunks_embedding', { synchronize: false })
export class DocumentChunk {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // No separate index needed: the unique constraint starts with this column.
  @Column({ name: 'document_id', type: 'uuid' })
  documentId: string;

  // Deleting a document deletes its chunks too.
  @ManyToOne(() => Document, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'document_id' })
  document?: Document;

  /** Position in the document, from 0. */
  @Column({ name: 'chunk_index', type: 'integer' })
  chunkIndex: number;

  /** The PDF page the chunk is from; null for text and Markdown files. */
  @Column({ type: 'integer', nullable: true })
  page: number | null;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'vector', length: EMBEDDING_DIMENSIONS })
  embedding: number[];
}
