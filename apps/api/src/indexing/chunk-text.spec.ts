import { chunkPages, type ChunkOptions } from './chunk-text.js';

const small: ChunkOptions = { maxChars: 100, overlapChars: 20 };

/** "Sentence 1 is here. Sentence 2 is here. …" */
function sentences(count: number): string {
  return Array.from(
    { length: count },
    (_, i) => `Sentence ${i + 1} is here.`,
  ).join(' ');
}

describe('chunkPages', () => {
  it('keeps a short page as one chunk', () => {
    expect(chunkPages([{ page: 3, text: 'Just a little text.' }])).toEqual([
      { index: 0, page: 3, content: 'Just a little text.' },
    ]);
  });

  it('keeps every chunk within the size limit', () => {
    const chunks = chunkPages([{ page: null, text: sentences(40) }], small);

    expect(chunks.length).toBeGreaterThan(5);
    for (const chunk of chunks) {
      expect(chunk.content.length).toBeLessThanOrEqual(small.maxChars);
    }
  });

  it('splits between sentences, not inside them', () => {
    const chunks = chunkPages([{ page: null, text: sentences(40) }], small);

    for (const chunk of chunks) {
      expect(chunk.content).toMatch(/\.$/);
    }
  });

  it('loses no text, and repeats the end of each chunk in the next', () => {
    const text = sentences(40);
    const chunks = chunkPages([{ page: null, text }], small);

    for (let i = 1; i <= 40; i++) {
      expect(chunks.some((c) => c.content.includes(`Sentence ${i} is`))).toBe(
        true,
      );
    }
    for (let i = 1; i < chunks.length; i++) {
      const previousEnd = chunks[i - 1].content.slice(-10);
      expect(chunks[i].content.slice(0, small.overlapChars + 5)).toContain(
        previousEnd,
      );
    }
  });

  it('prefers to split at paragraphs', () => {
    const paragraph = 'Word '.repeat(15).trim();
    const chunks = chunkPages(
      [{ page: null, text: `${paragraph}\n\n${paragraph}\n\n${paragraph}` }],
      { maxChars: 160, overlapChars: 0 },
    );

    expect(chunks.map((c) => c.content)).toEqual([
      `${paragraph}\n\n${paragraph}`,
      paragraph,
    ]);
  });

  it('cuts a very long word into pieces', () => {
    const chunks = chunkPages(
      [{ page: null, text: 'x'.repeat(250) }],
      { maxChars: 100, overlapChars: 0 },
    );

    expect(chunks.map((c) => c.content.length)).toEqual([98, 98, 54]);
  });

  it('numbers chunks across pages and never mixes two pages', () => {
    const chunks = chunkPages(
      [
        { page: 1, text: sentences(8) },
        { page: 2, text: 'Second page.' },
      ],
      small,
    );

    expect(chunks.map((c) => c.index)).toEqual(chunks.map((_, i) => i));
    expect(chunks.at(-1)).toEqual({
      index: chunks.length - 1,
      page: 2,
      content: 'Second page.',
    });
    expect(chunks.filter((c) => c.page === 1).length).toBe(chunks.length - 1);
  });

  it('rejects an overlap that is too large for the chunk size', () => {
    expect(() =>
      chunkPages([{ page: null, text: 'x' }], {
        maxChars: 100,
        overlapChars: 60,
      }),
    ).toThrow(/overlapChars/);
  });
});
