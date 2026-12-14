import {
  EMBEDDING_DIMENSIONS,
  type Embeddings,
} from '../src/embeddings/embeddings.js';

/**
 * Stands in for OpenAI in tests: free, offline, and deterministic. Each
 * word adds to one position of the vector, so texts that share words get
 * similar vectors, which is enough to test search later.
 */
export class FakeEmbeddings implements Embeddings {
  /** Set to make calls fail, like an outage would. */
  failWith: Error | null = null;
  /** How many calls fail before the outage is over. */
  failTimes = Infinity;
  calls = 0;

  async embed(texts: string[]): Promise<number[][]> {
    this.calls += 1;
    if (this.failWith && this.failTimes > 0) {
      this.failTimes -= 1;
      throw this.failWith;
    }
    return texts.map(vectorFor);
  }
}

function vectorFor(text: string): number[] {
  const vector = Array.from({ length: EMBEDDING_DIMENSIONS }, () => 0);
  for (const word of text.toLowerCase().match(/\p{L}+/gu) ?? []) {
    let hash = 0;
    for (const char of word) {
      hash = (hash * 31 + char.charCodeAt(0)) % EMBEDDING_DIMENSIONS;
    }
    vector[hash] += 1;
  }
  const length = Math.hypot(...vector) || 1;
  return vector.map((value) => value / length);
}
