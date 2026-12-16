import { findQuote } from './highlight.js';

const passage =
  'Leave is earned monthly.\nUp to 5 unused days carry over to the next year.  They must be used by March.';

function highlighted(quote: string): string | null {
  const found = findQuote(passage, quote);
  return found ? passage.slice(found.start, found.end) : null;
}

describe('findQuote', () => {
  it('finds a quote copied exactly', () => {
    expect(
      highlighted('Up to 5 unused days carry over to the next year.'),
    ).toBe('Up to 5 unused days carry over to the next year.');
  });

  it('ignores differences in spacing, line breaks and letter case', () => {
    expect(
      highlighted('monthly. up to 5 unused days carry over to the next year.'),
    ).toBe('monthly.\nUp to 5 unused days carry over to the next year.');
    expect(highlighted('next year. They must')).toBe('next year.  They must');
  });

  it('ignores quote marks and ellipses around the quote', () => {
    expect(highlighted('“They must be used by March.”')).toBe(
      'They must be used by March.',
    );
    expect(highlighted('…unused days carry over…')).toBe(
      'unused days carry over',
    );
  });

  it('finds nothing for a reworded quote', () => {
    expect(findQuote(passage, 'Up to five days roll over.')).toBeNull();
  });

  it('finds nothing for a quote too short to place', () => {
    expect(findQuote(passage, 'days')).toBeNull();
    expect(findQuote(passage, '   ')).toBeNull();
  });
});
