import { describe, expect, it } from 'vitest'
import {
  describeQuota,
  describeSource,
  splitAnswer,
  splitPassage,
  type Citation,
} from './questions'

function citation(number: number, page: number | null = null): Citation {
  return {
    number,
    documentId: `doc-${number}`,
    filename: 'handbook.pdf',
    page,
    passage: `Passage ${number}`,
    highlight: null,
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

describe('describeQuota', () => {
  const now = new Date(2026, 11, 15, 9, 0)

  it('counts the questions left', () => {
    expect(describeQuota({ limit: 20, remaining: 18, resetsAt: null }, now)).toBe(
      '18 of 20 questions left today',
    )
  })

  it('says when the next question frees up', () => {
    const resetsAt = new Date(2026, 11, 15, 15, 5).toISOString()
    const text = describeQuota({ limit: 20, remaining: 0, resetsAt }, now)

    expect(text).toMatch(/^You've used all 20 questions for today\. You can ask again at /)
    expect(text).toContain(
      new Date(resetsAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
    )
    expect(text).not.toContain(' on ')
  })

  it('adds the date when that is not today', () => {
    const resetsAt = new Date(2026, 11, 16, 8, 30).toISOString()

    expect(describeQuota({ limit: 20, remaining: 0, resetsAt }, now)).toContain(' on ')
  })
})

describe('splitPassage', () => {
  const base = citation(1)

  it('cuts the passage around its highlight', () => {
    const passage = 'Leave is monthly. You get 25 days. Ask HR.'

    expect(splitPassage({ ...base, passage, highlight: { start: 18, end: 34 } })).toEqual({
      before: 'Leave is monthly. ',
      highlighted: 'You get 25 days.',
      after: ' Ask HR.',
    })
  })

  it('returns the whole passage when there is no usable highlight', () => {
    const passage = 'Short.'
    const whole = { before: passage, highlighted: '', after: '' }

    expect(splitPassage({ ...base, passage, highlight: null })).toEqual(whole)
    expect(splitPassage({ ...base, passage, highlight: { start: 2, end: 99 } })).toEqual(whole)
    expect(splitPassage({ ...base, passage, highlight: { start: 3, end: 3 } })).toEqual(whole)
  })
})
