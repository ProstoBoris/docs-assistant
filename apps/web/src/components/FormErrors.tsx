import { ApiError } from '../api/client'

/** Lists what went wrong with a form submission. */
export function FormErrors({ error }: { error: unknown }) {
  if (!error) {
    return null
  }

  const messages =
    error instanceof ApiError
      ? error.messages
      : ['Something went wrong. Check your connection and try again.']

  return (
    <ul className="form-errors" role="alert">
      {messages.map((message) => (
        <li key={message}>{message}</li>
      ))}
    </ul>
  )
}
