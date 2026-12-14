import type { Document, DocumentStatus } from './document.entity.js';

export type DocumentResponse = {
  id: string;
  filename: string;
  contentType: string;
  sizeBytes: number;
  status: DocumentStatus;
  failureReason: string | null;
  createdAt: string;
};

export function toDocumentResponse(document: Document): DocumentResponse {
  return {
    id: document.id,
    filename: document.filename,
    contentType: document.contentType,
    sizeBytes: document.sizeBytes,
    status: document.status,
    failureReason: document.failureReason,
    createdAt: document.createdAt.toISOString(),
  };
}
