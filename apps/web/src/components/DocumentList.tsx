import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import {
  deleteDocument,
  fetchDocuments,
  type DocumentItem,
  type DocumentStatus,
} from '../api/documents'
import { formatBytes, formatDate } from '../lib/format'
import { FormErrors } from './FormErrors'

const STATUS_LABELS: Record<DocumentStatus, string> = {
  uploaded: 'Uploaded',
  processing: 'Indexing…',
  ready: 'Ready',
  failed: 'Failed',
}

export function DocumentList() {
  const queryClient = useQueryClient()
  const documents = useQuery({
    queryKey: ['documents'],
    queryFn: fetchDocuments,
  })
  const [confirming, setConfirming] = useState<string | null>(null)

  // Optimistic delete: the row disappears at once, and comes back if the
  // request fails.
  const remove = useMutation({
    mutationFn: deleteDocument,
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ['documents'] })
      const previous = queryClient.getQueryData<DocumentItem[]>(['documents'])
      queryClient.setQueryData<DocumentItem[]>(['documents'], (current) =>
        current?.filter((document) => document.id !== id),
      )
      return { previous }
    },
    onError: (_error, _id, context) => {
      queryClient.setQueryData(['documents'], context?.previous)
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: ['documents'] }),
  })

  if (documents.isPending) {
    return <p className="muted">Loading your documents…</p>
  }
  if (documents.isError) {
    return <FormErrors error={documents.error} />
  }
  if (documents.data.length === 0) {
    return (
      <p className="empty muted">
        No documents yet. Upload one above to get started.
      </p>
    )
  }

  return (
    <>
      <FormErrors error={remove.error} />
      <ul className="documents">
        {documents.data.map((document) => (
          <li key={document.id} className="document">
            <span className="document__type">
              {document.filename.split('.').pop()?.toUpperCase()}
            </span>
            <span className="document__name" title={document.filename}>
              {document.filename}
            </span>
            <span className="muted">{formatBytes(document.sizeBytes)}</span>
            <span className="muted">{formatDate(document.createdAt)}</span>
            <span className={`badge badge--${document.status}`}>
              {STATUS_LABELS[document.status]}
            </span>
            {confirming === document.id ? (
              <span className="document__actions">
                <button
                  type="button"
                  className="button button--danger"
                  onClick={() => {
                    setConfirming(null)
                    remove.mutate(document.id)
                  }}
                >
                  Delete
                </button>
                <button
                  type="button"
                  className="button button--quiet"
                  onClick={() => setConfirming(null)}
                >
                  Keep
                </button>
              </span>
            ) : (
              <button
                type="button"
                className="button button--quiet"
                aria-label={`Delete ${document.filename}`}
                onClick={() => setConfirming(document.id)}
              >
                Delete
              </button>
            )}
          </li>
        ))}
      </ul>
    </>
  )
}
