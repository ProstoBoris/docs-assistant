import { renumberCitations } from './citations.js';

describe('renumberCitations', () => {
  it('numbers citations in order of first use', () => {
    expect(
      renumberCitations(
        'Leave is 25 days [4]. Carry over 5 [2]. Again [4].',
        6,
      ),
    ).toEqual({
      text: 'Leave is 25 days [1]. Carry over 5 [2]. Again [1].',
      sourceNumbers: [4, 2],
    });
  });

  it('splits grouped citations and drops repeats', () => {
    expect(renumberCitations('Both say so [3, 1, 3].', 3)).toEqual({
      text: 'Both say so [1][2].',
      sourceNumbers: [3, 1],
    });
  });

  it('keeps adjacent citations', () => {
    expect(renumberCitations('Yes [2][5].', 5)).toEqual({
      text: 'Yes [1][2].',
      sourceNumbers: [2, 5],
    });
  });

  it('removes citations of sources that do not exist', () => {
    expect(renumberCitations('Made up [7]. Real [1].', 2)).toEqual({
      text: 'Made up. Real [1].',
      sourceNumbers: [1],
    });
  });

  it('returns no sources for an answer without citations', () => {
    expect(renumberCitations("The documents don't cover this.", 4)).toEqual({
      text: "The documents don't cover this.",
      sourceNumbers: [],
    });
  });

  it('leaves other bracketed text alone', () => {
    expect(renumberCitations('See [note] and [a1] [1].', 1)).toEqual({
      text: 'See [note] and [a1] [1].',
      sourceNumbers: [1],
    });
  });
});
