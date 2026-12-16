import type { QuotaResponse } from './quota.response.js';

/** A passage an answer cites, with enough detail to show and open it. */
export type CitationResponse = {
  /** The number used in the answer text: 1 for [1], and so on. */
  number: number;
  documentId: string;
  filename: string;
  /** The PDF page; null for text and Markdown files. */
  page: number | null;
  /** The passage the answer is based on. */
  passage: string;
  /**
   * The part of the passage that supports the answer, as character
   * offsets into it (end exclusive), or null if it couldn't be found.
   */
  highlight: { start: number; end: number } | null;
};

export type AnswerResponse = {
  /** The answer, citing passages as [1], [2]… */
  answer: string;
  /** One entry per number used in the answer, in order. */
  citations: CitationResponse[];
  /** The user's quota after this question. */
  quota: QuotaResponse;
};
