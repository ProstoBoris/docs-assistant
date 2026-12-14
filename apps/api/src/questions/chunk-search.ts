import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

/** A chunk found by a search, with the name of its document. */
export type FoundChunk = {
  chunkId: string;
  documentId: string;
  filename: string;
  page: number | null;
  content: string;
  /** Cosine distance to the question: 0 is identical, 2 is opposite. */
  distance: number;
};

/** Finds the chunks of a user's documents that are closest in meaning. */
@Injectable()
export class ChunkSearch {
  constructor(private readonly dataSource: DataSource) {}

  async nearest(
    ownerId: string,
    embedding: number[],
    limit: number,
  ): Promise<FoundChunk[]> {
    return this.dataSource.transaction(async (manager) => {
      // The HNSW index returns the nearest chunks of all users, and the
      // WHERE clause then drops other users' chunks, which could leave
      // fewer than `limit`. An iterative scan keeps searching until it
      // has enough. SET LOCAL lasts until the end of this transaction.
      await manager.query(`SET LOCAL hnsw.iterative_scan = 'relaxed_order'`);
      const rows = await manager.query<
        {
          chunk_id: string;
          document_id: string;
          filename: string;
          page: number | null;
          content: string;
          distance: number;
        }[]
      >(
        `SELECT c.id AS chunk_id, c.document_id, d.filename, c.page,
                c.content, c.embedding <=> $1::vector AS distance
         FROM document_chunks c
         JOIN documents d ON d.id = c.document_id
         WHERE d.owner_id = $2 AND d.status = 'ready'
         ORDER BY c.embedding <=> $1::vector
         LIMIT $3`,
        [`[${embedding.join(',')}]`, ownerId, limit],
      );
      // relaxed_order can return results slightly out of order.
      return rows
        .map((row) => ({
          chunkId: row.chunk_id,
          documentId: row.document_id,
          filename: row.filename,
          page: row.page,
          content: row.content,
          distance: Number(row.distance),
        }))
        .sort((a, b) => a.distance - b.distance);
    });
  }
}
