import { apiFetch } from './client'

/** A passage an answer cites. */
export type Citation = {
  /** The number used in the answer: 1 for [1], and so on. */
  number: number
  documentId: string
  filename: string
  /** The PDF page; null for text and Markdown files. */
  page: number | null
  passage: string
}

export type Answer = {
  /** The answer, citing passages as [1], [2]… */
  answer: string
  citations: Citation[]
}

/** Mirrors the API's limit, so the form can say so before sending. */
export const MAX_QUESTION_LENGTH = 1000

export function askQuestion(question: string): Promise<Answer> {
  return apiFetch<Answer>('/api/questions', {
    method: 'POST',
    body: JSON.stringify({ question }),
  })
}

/** A run of answer text, or a citation marker to show as a link. */
export type AnswerPart =
  | { kind: 'text'; text: string }
  | { kind: 'citation'; citation: Citation }

/**
 * Splits an answer into text and citations, so each [n] can become a link
 * to its passage. A marker with no matching citation stays plain text.
 */
export function splitAnswer(answer: string, citations: Citation[]): AnswerPart[] {
  const parts: AnswerPart[] = []
  let text = ''
  for (const piece of answer.split(/(\[\d+\])/)) {
    const number = /^\[(\d+)\]$/.exec(piece)?.[1]
    const citation = citations.find((c) => c.number === Number(number))
    if (number !== undefined && citation) {
      if (text !== '') {
        parts.push({ kind: 'text', text })
        text = ''
      }
      parts.push({ kind: 'citation', citation })
    } else {
      text += piece
    }
  }
  if (text !== '') {
    parts.push({ kind: 'text', text })
  }
  return parts
}

/** "handbook.pdf, page 2", or just the name for files without pages. */
export function describeSource(citation: Citation): string {
  return citation.page === null
    ? citation.filename
    : `${citation.filename}, page ${citation.page}`
}
