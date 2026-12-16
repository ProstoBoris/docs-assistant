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
  /**
   * The part of the passage that supports the answer, as character offsets
   * (end exclusive), or null if the server couldn't find it.
   */
  highlight: { start: number; end: number } | null
}

/** How many questions the user can still ask. */
export type Quota = {
  /** Questions allowed in any 24 hours. */
  limit: number
  remaining: number
  /** When one more question frees up; null when none are used. */
  resetsAt: string | null
}

export type Answer = {
  /** The answer, citing passages as [1], [2]… */
  answer: string
  citations: Citation[]
  /** The user's quota after this question. */
  quota: Quota
}

/** Mirrors the API's limit, so the form can say so before sending. */
export const MAX_QUESTION_LENGTH = 1000

export function askQuestion(question: string): Promise<Answer> {
  return apiFetch<Answer>('/api/questions', {
    method: 'POST',
    body: JSON.stringify({ question }),
  })
}

export function getQuota(): Promise<Quota> {
  return apiFetch<Quota>('/api/questions/quota')
}

/**
 * "18 of 20 questions left today", or when none are left, when the next
 * one frees up: "You can ask again at 3:15 PM", with the date if it isn't
 * today.
 */
export function describeQuota(quota: Quota, now = new Date()): string {
  if (quota.remaining > 0 || quota.resetsAt === null) {
    return `${quota.remaining} of ${quota.limit} questions left today`
  }
  const resetsAt = new Date(quota.resetsAt)
  const time = resetsAt.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  })
  const sameDay = resetsAt.toDateString() === now.toDateString()
  const when = sameDay
    ? time
    : `${time} on ${resetsAt.toLocaleDateString([], { month: 'short', day: 'numeric' })}`
  return `You've used all ${quota.limit} questions for today. You can ask again at ${when}.`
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

/** A passage cut into the text before, inside and after its highlight. */
export type PassageParts = { before: string; highlighted: string; after: string }

/**
 * Cuts a citation's passage around its highlight. With no highlight, or one
 * that doesn't fit the passage, the whole passage comes back as "before".
 */
export function splitPassage({ passage, highlight }: Citation): PassageParts {
  if (
    !highlight ||
    highlight.start < 0 ||
    highlight.end > passage.length ||
    highlight.start >= highlight.end
  ) {
    return { before: passage, highlighted: '', after: '' }
  }
  return {
    before: passage.slice(0, highlight.start),
    highlighted: passage.slice(highlight.start, highlight.end),
    after: passage.slice(highlight.end),
  }
}

/** "handbook.pdf, page 2", or just the name for files without pages. */
export function describeSource(citation: Citation): string {
  return citation.page === null
    ? citation.filename
    : `${citation.filename}, page ${citation.page}`
}
