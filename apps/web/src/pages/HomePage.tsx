import { useAuth } from '../auth/useAuth'

export function HomePage() {
  const auth = useAuth()
  const name = auth.status === 'signedIn' ? auth.user.displayName : ''

  return (
    <section className="hero">
      <h1>Welcome, {name}</h1>
      <p>
        Your documents will appear here. Next up: uploading PDFs and text
        files, then asking questions that cite the passages they came from.
      </p>
    </section>
  )
}
