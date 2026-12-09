import { extname } from 'node:path';

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/** The file types the assistant can read, by extension. */
const SUPPORTED_TYPES: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.txt': 'text/plain',
  '.md': 'text/markdown',
};

export const SUPPORTED_EXTENSIONS = Object.keys(SUPPORTED_TYPES);

/**
 * Returns the content type to store for an upload, or null if the file
 * isn't supported. Browsers report types inconsistently (a .md file often
 * arrives as application/octet-stream), so the extension decides, and a
 * PDF must also start with the bytes every PDF starts with.
 */
export function detectContentType(
  filename: string,
  data: Buffer,
): string | null {
  const contentType = SUPPORTED_TYPES[extname(filename).toLowerCase()];
  if (!contentType) {
    return null;
  }
  if (
    contentType === 'application/pdf' &&
    !data.subarray(0, 5).equals(Buffer.from('%PDF-'))
  ) {
    return null;
  }
  return contentType;
}
