import { extractText as extractPdfText, getDocumentProxy } from 'unpdf';

/** The text of one page. `page` is null for formats without pages. */
export type PageText = {
  page: number | null;
  text: string;
};

/** The file can't be turned into text, so it can't be indexed. */
export class UnreadableDocumentError extends Error {}

/**
 * Pulls the text out of an uploaded file, page by page for PDFs so answers
 * can cite page numbers. Pages without text are left out.
 */
export async function extractText(
  data: Buffer,
  contentType: string,
): Promise<PageText[]> {
  const pages =
    contentType === 'application/pdf'
      ? await extractPdfPages(data)
      : [{ page: null, text: data.toString('utf8') }];

  const withText = pages
    .map((page) => ({ ...page, text: normalizeText(page.text) }))
    .filter((page) => page.text.length > 0);

  if (withText.length === 0) {
    throw new UnreadableDocumentError(
      contentType === 'application/pdf'
        ? 'This PDF has no selectable text. It may be a scanned image.'
        : 'This file is empty.',
    );
  }
  return withText;
}

async function extractPdfPages(data: Buffer): Promise<PageText[]> {
  let pages: string[];
  try {
    const pdf = await getDocumentProxy(new Uint8Array(data));
    ({ text: pages } = await extractPdfText(pdf, { mergePages: false }));
  } catch {
    throw new UnreadableDocumentError(
      'This PDF could not be read. It may be damaged or password-protected.',
    );
  }
  return pages.map((text, i) => ({ page: i + 1, text }));
}

/**
 * Cleans up text so it chunks and stores well: one kind of line break,
 * no control characters (Postgres rejects \0 in text), single spaces,
 * and at most one blank line in a row.
 */
export function normalizeText(text: string): string {
  return (
    text
      .replace(/^﻿/, '')
      .replace(/\r\n?/g, '\n')
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
      .replace(/[^\S\n]+/g, ' ')
      .replace(/ *\n */g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  );
}
