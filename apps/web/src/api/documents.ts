import { apiFetch } from './client'

export type DocumentStatus = 'uploaded' | 'processing' | 'ready' | 'failed'

export type DocumentItem = {
  id: string
  filename: string
  contentType: string
  sizeBytes: number
  status: DocumentStatus
  /** Why indexing failed, in words the user can act on. */
  failureReason: string | null
  createdAt: string
}

/** Mirrors the API's rules, so problems show up before uploading. */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024
export const SUPPORTED_EXTENSIONS = ['.pdf', '.txt', '.md']

export function fetchDocuments(): Promise<DocumentItem[]> {
  return apiFetch<DocumentItem[]>('/api/documents')
}

export function uploadDocument(file: File): Promise<DocumentItem> {
  const body = new FormData()
  body.append('file', file)
  return apiFetch<DocumentItem>('/api/documents', { method: 'POST', body })
}

/** Queues a failed document to be indexed again. */
export function retryIndexing(id: string): Promise<DocumentItem> {
  return apiFetch<DocumentItem>(`/api/documents/${id}/reindex`, {
    method: 'POST',
  })
}

/** True while any document still waits for, or is in, indexing. */
export function isIndexing(documents: DocumentItem[] | undefined): boolean {
  return (
    documents?.some(
      (document) =>
        document.status === 'uploaded' || document.status === 'processing',
    ) ?? false
  )
}

export function deleteDocument(id: string): Promise<void> {
  return apiFetch<void>(`/api/documents/${id}`, { method: 'DELETE' })
}

/** Returns why a file can't be uploaded, or null if it can. */
export function checkFile(file: File): string | null {
  const dot = file.name.lastIndexOf('.')
  const extension = dot === -1 ? '' : file.name.slice(dot).toLowerCase()
  if (!SUPPORTED_EXTENSIONS.includes(extension)) {
    return `${file.name}: only ${SUPPORTED_EXTENSIONS.join(', ')} files are supported`
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return `${file.name}: files can be at most 10 MB`
  }
  return null
}
