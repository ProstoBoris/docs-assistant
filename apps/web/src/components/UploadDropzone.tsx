import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef, useState, type DragEvent } from 'react'
import {
  SUPPORTED_EXTENSIONS,
  checkFile,
  uploadDocument,
} from '../api/documents'
import { FormErrors } from './FormErrors'

/** Drop files here, or click to choose them. Uploads one file at a time. */
export function UploadDropzone() {
  const queryClient = useQueryClient()
  const input = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [problems, setProblems] = useState<string[]>([])

  const upload = useMutation({
    mutationFn: async (files: File[]) => {
      for (const file of files) {
        await uploadDocument(file)
        // Show each file as soon as it's stored, not only at the end.
        await queryClient.invalidateQueries({ queryKey: ['documents'] })
      }
    },
  })

  function start(files: File[]) {
    const rejected = files.map(checkFile).filter((problem) => problem !== null)
    setProblems(rejected)
    const accepted = files.filter((file) => checkFile(file) === null)
    if (accepted.length > 0) {
      upload.mutate(accepted)
    }
  }

  function drop(event: DragEvent) {
    event.preventDefault()
    setDragging(false)
    start([...event.dataTransfer.files])
  }

  return (
    <div className="upload">
      <button
        type="button"
        className={`dropzone${dragging ? ' dropzone--active' : ''}`}
        disabled={upload.isPending}
        onClick={() => input.current?.click()}
        onDragOver={(event) => {
          event.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={drop}
      >
        <strong>{upload.isPending ? 'Uploading…' : 'Drop files here or click to choose'}</strong>
        <span className="muted">PDF, TXT or Markdown, up to 10 MB each</span>
      </button>

      <input
        ref={input}
        type="file"
        multiple
        hidden
        accept={SUPPORTED_EXTENSIONS.join(',')}
        onChange={(event) => {
          start([...(event.target.files ?? [])])
          // Lets the same file be chosen again later.
          event.target.value = ''
        }}
      />

      {problems.length > 0 && (
        <ul className="form-errors" role="alert">
          {problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      )}
      <FormErrors error={upload.error} />
    </div>
  )
}
