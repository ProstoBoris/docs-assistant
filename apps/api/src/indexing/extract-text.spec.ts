import { readFile } from 'node:fs/promises';
import {
  extractText,
  normalizeText,
  UnreadableDocumentError,
} from './extract-text.js';

const fixture = (name: string) =>
  readFile(new URL(`../../test/fixtures/${name}`, import.meta.url));

describe('extractText', () => {
  it('reads a PDF page by page', async () => {
    const pages = await extractText(
      await fixture('handbook.pdf'),
      'application/pdf',
    );

    expect(pages).toHaveLength(2);
    expect(pages[0].page).toBe(1);
    expect(pages[0].text).toContain(
      'Employees receive 25 days of paid leave per year.',
    );
    expect(pages[1]).toEqual({
      page: 2,
      text: 'Sick leave\nTell your manager before 10:00 on the first day of illness.',
    });
  });

  it('reads text and Markdown files as one page without a number', async () => {
    const pages = await extractText(
      Buffer.from('﻿# Notes\r\n\r\nPříliš žluťoučký kůň.'),
      'text/markdown',
    );

    expect(pages).toEqual([
      { page: null, text: '# Notes\n\nPříliš žluťoučký kůň.' },
    ]);
  });

  it('rejects a PDF without any text, such as a scan', async () => {
    await expect(
      extractText(await fixture('scanned.pdf'), 'application/pdf'),
    ).rejects.toThrow(/no selectable text/);
  });

  it('rejects a damaged PDF', async () => {
    await expect(
      extractText(Buffer.from('%PDF-1.7 not really'), 'application/pdf'),
    ).rejects.toBeInstanceOf(UnreadableDocumentError);
  });

  it('rejects an empty text file', async () => {
    await expect(
      extractText(Buffer.from(' \n\n '), 'text/plain'),
    ).rejects.toThrow('This file is empty.');
  });
});

describe('normalizeText', () => {
  it('cleans up line breaks, spaces, and control characters', () => {
    expect(
      normalizeText('  A\u0000 line\t\twith   gaps  \r\n\n\n\nNext\u0007 one '),
    ).toBe('A line with gaps\n\nNext one');
  });
});
