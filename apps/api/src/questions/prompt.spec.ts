import { buildAnswerInput } from './prompt.js';

describe('buildAnswerInput', () => {
  it('numbers the passages and puts the question last', () => {
    const input = buildAnswerInput('How many days of leave?', [
      { number: 1, filename: 'handbook.pdf', page: 2, content: '25 days.' },
      { number: 2, filename: 'notes "v2".md', page: null, content: 'Hi.' },
    ]);

    expect(input).toBe(
      [
        '<passages>',
        '<passage number="1" file="handbook.pdf" page="2">',
        '25 days.',
        '</passage>',
        '',
        '<passage number="2" file="notes &quot;v2&quot;.md">',
        'Hi.',
        '</passage>',
        '</passages>',
        '',
        'Question: How many days of leave?',
      ].join('\n'),
    );
  });
});
