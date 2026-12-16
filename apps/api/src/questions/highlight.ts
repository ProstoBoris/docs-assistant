/** Where a quote sits in a passage, as character offsets (end exclusive). */
export type Highlight = { start: number; end: number };

/**
 * Finds a quote in a passage, so the part of the passage that supports an
 * answer can be highlighted. Models copy text almost exactly, but may
 * change line breaks, spacing, letter case or the quote marks around it,
 * so those are ignored. Anything else, such as a reworded quote, isn't
 * found and gets no highlight: a wrong highlight would be worse than none.
 */
export function findQuote(passage: string, quote: string): Highlight | null {
  const target = normalize(trimQuote(quote)).text;
  if (target.length < MIN_QUOTE_LENGTH) {
    return null;
  }
  const { text, offsets } = normalize(passage);
  const index = text.indexOf(target);
  if (index === -1) {
    return null;
  }
  return {
    start: offsets[index],
    end: offsets[index + target.length - 1] + 1,
  };
}

/** Shorter quotes, like a single word, would match in the wrong place. */
const MIN_QUOTE_LENGTH = 8;

/** Removes surrounding quote marks, ellipses and spaces. */
function trimQuote(quote: string): string {
  return quote.replace(/^[\s"'“”‘’«»…]+|[\s"'“”‘’«»…]+$/g, '');
}

/**
 * Lowercases the text and turns every run of whitespace into one space,
 * remembering for each character of the result where it came from.
 */
function normalize(input: string): { text: string; offsets: number[] } {
  let text = '';
  const offsets: number[] = [];
  let inSpace = false;
  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (/\s/.test(char)) {
      if (!inSpace && text !== '') {
        text += ' ';
        offsets.push(i);
      }
      inSpace = true;
    } else {
      text += char.toLowerCase();
      offsets.push(i);
      inSpace = false;
    }
  }
  if (text.endsWith(' ')) {
    text = text.slice(0, -1);
    offsets.pop();
  }
  return { text, offsets };
}
