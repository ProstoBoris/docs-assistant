/**
 * Matches one citation marker, like [2], or a group, like [1, 3]. The
 * model is asked for [1][3], but it sometimes writes [1, 3] anyway.
 */
const MARKER = /\[(\d+(?:\s*,\s*\d+)*)\]/g;

export type CitedAnswer = {
  /** The answer, with markers renumbered 1, 2, 3… in order of use. */
  text: string;
  /**
   * For each new number, the source number the model used: the first
   * entry is the source now cited as [1], and so on.
   */
  sourceNumbers: number[];
};

/**
 * Renumbers the citations in an answer so they run 1, 2, 3… in the order
 * they first appear, and lists which sources they point to. Sources the
 * model didn't cite are left out, and markers for sources that don't
 * exist are removed.
 */
export function renumberCitations(
  answer: string,
  sourceCount: number,
): CitedAnswer {
  const sourceNumbers: number[] = [];

  const text = answer.replace(MARKER, (_marker, group: string) => {
    const numbers = group
      .split(',')
      .map((part) => Number(part.trim()))
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= sourceCount);
    const renumbered: number[] = [];
    for (const n of numbers) {
      let index = sourceNumbers.indexOf(n);
      if (index === -1) {
        index = sourceNumbers.push(n) - 1;
      }
      if (!renumbered.includes(index + 1)) {
        renumbered.push(index + 1);
      }
    }
    return renumbered.map((n) => `[${n}]`).join('');
  });

  return { text: tidySpaces(text), sourceNumbers };
}

/** Removes the space left before punctuation where a marker was dropped. */
function tidySpaces(text: string): string {
  return text.replace(/[ \t]+([.,;:!?])/g, '$1').trim();
}
