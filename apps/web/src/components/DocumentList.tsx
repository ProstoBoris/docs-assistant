import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import {
  deleteDocument,
  fetchDocuments,
  isIndexing,
  retryIndexing,
  type DocumentItem,
  type DocumentStatus,
} from '../api/documents'
import { formatBytes, formatDate } from '../lib/format'
import { FormErrors } from './FormErrors'

// "uploaded" means waiting in line to be indexed, which to the user is
// part of indexing.
/** How often the list is reloaded while a document is being indexed. */
const POLL_INTERVAL_MS = 2000

const STATUS_LABELS: Record<DocumentStatus, string> = {
  uploaded: 'Indexing…',
  processing: 'Indexing…',
  ready: 'Ready',
  failed: 'Failed',
}

/** The user's documents. readOnly hides Retry and Delete, for the demo. */
export function DocumentList({ readOnly = false }: { readOnly?: boolean }) {
  const queryClient = useQueryClient()
  const documents = useQuery({
    queryKey: ['documents'],
    queryFn: fetchDocuments,
    // Indexing runs in the background on the server, so ask again until
    // every document is ready or failed. Stops while the tab is hidden.
    refetchInterval: (query) =>
      isIndexing(query.state.data) ? POLL_INTERVAL_MS : false,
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

  // The answer is the document back in line, which also starts polling.
  const retry = useMutation({
    mutationFn: retryIndexing,
    onSuccess: (updated) => {
      queryClient.setQueryData<DocumentItem[]>(['documents'], (current) =>
        current?.map((document) =>
          document.id === updated.id ? updated : document,
        ),
      )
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
      <FormErrors error={remove.error ?? retry.error} />
      <ul className="documents">
        {documents.data.map((document) => (
          <li key={document.id} className="document">
            <span className="document__type">
              {document.filename.split('.').pop()?.toUpperCase()}
            </span>
            <span className="document__main">
              <span className="document__name" title={document.filename}>
                {document.filename}
              </span>
              {document.status === 'failed' && document.failureReason && (
                <span className="document__reason">
                  {document.failureReason}
                </span>
              )}
            </span>
            <span className="muted">{formatBytes(document.sizeBytes)}</span>
            <span className="muted">{formatDate(document.createdAt)}</span>
            <span className={`badge badge--${document.status}`}>
              {STATUS_LABELS[document.status]}
            </span>
            {!readOnly && (
              <span className="document__actions">
                {document.status === 'failed' && (
                  <button
                    type="button"
                    className="button button--quiet"
                    aria-label={`Retry indexing ${document.filename}`}
                    disabled={retry.isPending && retry.variables === document.id}
                    onClick={() => retry.mutate(document.id)}
                  >
                    Retry
                  </button>
                )}
                {confirming === document.id ? (
                  <>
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
                  </>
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
              </span>
            )}
          </li>
        ))}
      </ul>
    </>
  )
}
