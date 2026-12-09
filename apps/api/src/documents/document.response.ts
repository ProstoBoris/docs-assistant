import type { Document, DocumentStatus } from './document.entity.js';

export type DocumentResponse = {
  id: string;
  filename: string;
  contentType: string;
  sizeBytes: number;
  status: DocumentStatus;
  createdAt: string;
};

export function toDocumentResponse(document: Document): DocumentResponse {
  return {
    id: document.id,
    filename: document.filename,
    contentType: document.contentType,
    sizeBytes: document.sizeBytes,
    status: document.status,
    createdAt: document.createdAt.toISOString(),
  };
}
