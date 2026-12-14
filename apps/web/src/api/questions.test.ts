import { describe, expect, it } from 'vitest'
import { describeSource, splitAnswer, type Citation } from './questions'

function citation(number: number, page: number | null = null): Citation {
  return {
    number,
    documentId: `doc-${number}`,
    filename: 'handbook.pdf',
    page,
    passage: `Passage ${number}`,
  }
}

describe('splitAnswer', () => {
  it('turns markers into citations between runs of text', () => {
    const one = citation(1)
    const two = citation(2)

    expect(splitAnswer('You get 25 days [1][2]. Ask HR [1].', [one, two])).toEqual([
      { kind: 'text', text: 'You get 25 days ' },
      { kind: 'citation', citation: one },
      { kind: 'citation', citation: two },
      { kind: 'text', text: '. Ask HR ' },
      { kind: 'citation', citation: one },
      { kind: 'text', text: '.' },
    ])
  })

  it('keeps unknown markers and other brackets as text', () => {
    expect(splitAnswer('See [3] and [note].', [citation(1)])).toEqual([
      { kind: 'text', text: 'See [3] and [note].' },
    ])
  })

  it('returns one text part for an answer without citations', () => {
    expect(splitAnswer("The documents don't cover this.", [])).toEqual([
      { kind: 'text', text: "The documents don't cover this." },
    ])
  })
})

describe('describeSource', () => {
  it('names the page of a PDF', () => {
    expect(describeSource(citation(1, 4))).toBe('handbook.pdf, page 4')
  })

  it('names only the file when there are no pages', () => {
    expect(describeSource(citation(1))).toBe('handbook.pdf')
  })
})
