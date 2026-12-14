/**
 * Turns text into vectors whose distance reflects how close two texts are
 * in meaning. Code depends on this interface, not on OpenAI, so tests can
 * use a fake and the provider can be swapped.
 */
export interface Embeddings {
  /** One vector per text, in the same order. */
  embed(texts: string[]): Promise<number[][]>;
}

/** Injection token, e.g. `@Inject(EMBEDDINGS) embeddings: Embeddings`. */
export const EMBEDDINGS = Symbol('EMBEDDINGS');

/**
 * Length of every vector. The database column has this size too, so
 * changing it means a migration and re-indexing every document.
 */
export const EMBEDDING_DIMENSIONS = 1536;

/**
 * Sends texts in batches of `batchSize`, one batch at a time, and returns
 * the vectors in the original order.
 */
export async function embedInBatches(
  texts: string[],
  batchSize: number,
  embedBatch: (batch: string[]) => Promise<number[][]>,
): Promise<number[][]> {
  const vectors: number[][] = [];
  for (let start = 0; start < texts.length; start += batchSize) {
    const batch = texts.slice(start, start + batchSize);
    const result = await embedBatch(batch);
    if (result.length !== batch.length) {
      throw new Error(
        `Expected ${batch.length} embeddings, got ${result.length}`,
      );
    }
    for (const vector of result) {
      if (vector.length !== EMBEDDING_DIMENSIONS) {
        throw new Error(
          `Expected embeddings of length ${EMBEDDING_DIMENSIONS}, got ${vector.length}`,
        );
      }
    }
    vectors.push(...result);
  }
  return vectors;
}
