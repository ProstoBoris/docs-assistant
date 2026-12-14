import { EMBEDDING_DIMENSIONS, embedInBatches } from './embeddings.js';

/** A vector whose first number identifies the text it came from. */
const vectorFor = (text: string) => [
  Number(text),
  ...Array.from({ length: EMBEDDING_DIMENSIONS - 1 }, () => 0),
];

describe('embedInBatches', () => {
  it('sends texts in batches and keeps them in order', async () => {
    const texts = ['1', '2', '3', '4', '5'];
    const batches: string[][] = [];

    const vectors = await embedInBatches(texts, 2, async (batch) => {
      batches.push(batch);
      return batch.map(vectorFor);
    });

    expect(batches).toEqual([['1', '2'], ['3', '4'], ['5']]);
    expect(vectors.map((v) => v[0])).toEqual([1, 2, 3, 4, 5]);
  });

  it('makes no requests for no texts', async () => {
    const embedBatch = vi.fn();

    expect(await embedInBatches([], 10, embedBatch)).toEqual([]);
    expect(embedBatch).not.toHaveBeenCalled();
  });

  it('rejects a response with a missing vector', async () => {
    await expect(
      embedInBatches(['1', '2'], 10, async () => [vectorFor('1')]),
    ).rejects.toThrow('Expected 2 embeddings, got 1');
  });

  it('rejects vectors of the wrong length', async () => {
    await expect(
      embedInBatches(['1'], 10, async () => [[0.1, 0.2]]),
    ).rejects.toThrow(/Expected embeddings of length 1536/);
  });
});
