import type { PageText } from './extract-text.js';

/** A piece of a document small enough to embed and to quote in answers. */
export type Chunk = {
  /** Position in the document, from 0. */
  index: number;
  page: number | null;
  content: string;
};

export type ChunkOptions = {
  /** Longest chunk, in characters. About 4 characters make a token. */
  maxChars: number;
  /**
   * How much of the end of each chunk is repeated at the start of the next,
   * so a sentence cut at a boundary still appears whole in one of them.
   */
  overlapChars: number;
};

export const DEFAULT_CHUNK_OPTIONS: ChunkOptions = {
  maxChars: 2000,
  overlapChars: 200,
};

/**
 * Text is split at the most natural boundary that makes the pieces small
 * enough: paragraphs first, then lines, sentences, words, and as a last
 * resort, anywhere.
 */
const SEPARATORS: { pattern: RegExp; joiner: string }[] = [
  { pattern: /\n\n/, joiner: '\n\n' },
  { pattern: /\n/, joiner: '\n' },
  { pattern: /(?<=[.!?…])\s+/, joiner: ' ' },
  { pattern: / /, joiner: ' ' },
];

/** A piece of text, and what goes between it and the piece before it. */
type Piece = { text: string; joiner: string };

/**
 * Splits pages into overlapping chunks. Chunks never span two pages, so
 * every chunk has one page number to cite.
 */
export function chunkPages(
  pages: PageText[],
  options: ChunkOptions = DEFAULT_CHUNK_OPTIONS,
): Chunk[] {
  const { maxChars, overlapChars } = options;
  if (overlapChars < 0 || overlapChars >= maxChars / 2) {
    throw new Error('overlapChars must be at least 0 and under maxChars / 2');
  }
  // Leaves room for the overlap and a joiner in front of every piece.
  const pieceLimit = maxChars - overlapChars - 2;

  const chunks: Chunk[] = [];
  for (const { page, text } of pages) {
    for (const content of pack(split(text, pieceLimit, '\n\n', 0), options)) {
      chunks.push({ index: chunks.length, page, content });
    }
  }
  return chunks;
}

function split(
  text: string,
  limit: number,
  joiner: string,
  level: number,
): Piece[] {
  if (text.length <= limit) {
    return [{ text, joiner }];
  }
  if (level === SEPARATORS.length) {
    // One very long "word", such as a URL or a base64 blob.
    const pieces: Piece[] = [];
    for (let start = 0; start < text.length; start += limit) {
      pieces.push({
        text: text.slice(start, start + limit),
        joiner: start === 0 ? joiner : '',
      });
    }
    return pieces;
  }

  const separator = SEPARATORS[level];
  return text
    .split(separator.pattern)
    .filter((part) => part.length > 0)
    .flatMap((part, i) =>
      split(part, limit, i === 0 ? joiner : separator.joiner, level + 1),
    );
}

function pack(pieces: Piece[], options: ChunkOptions): string[] {
  const chunks: string[] = [];
  let current = '';

  for (const piece of pieces) {
    if (current === '') {
      current = piece.text;
    } else if (
      current.length + piece.joiner.length + piece.text.length <=
      options.maxChars
    ) {
      current += piece.joiner + piece.text;
    } else {
      chunks.push(current);
      const overlap = tail(current, options.overlapChars);
      current =
        overlap === '' ? piece.text : overlap + piece.joiner + piece.text;
    }
  }
  if (current !== '') {
    chunks.push(current);
  }
  return chunks.map((chunk) => chunk.trim()).filter((chunk) => chunk !== '');
}

/**
 * The last `length` characters of a chunk, starting at a sentence if one
 * starts there, otherwise at a whole word.
 */
function tail(text: string, length: number): string {
  if (length === 0) {
    return '';
  }
  if (text.length <= length) {
    return text;
  }
  const end = text.slice(-length);
  const sentence = /[.!?…]\s+(?=\S)/.exec(end);
  if (sentence) {
    return end.slice(sentence.index + sentence[0].length);
  }
  if (/\s/.test(text[text.length - length - 1])) {
    // The cut already falls between two words.
    return end;
  }
  const word = /\s(?=\S)/.exec(end);
  return word ? end.slice(word.index + 1) : end;
}
