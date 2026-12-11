import { useAuth } from '../auth/useAuth'
import { DocumentList } from '../components/DocumentList'
import { UploadDropzone } from '../components/UploadDropzone'

export function DocumentsPage() {
  const auth = useAuth()
  const name = auth.status === 'signedIn' ? auth.user.displayName : ''

  return (
    <section className="page">
      <header className="page__header">
        <h1>Your documents</h1>
        <p className="muted">
          Welcome, {name}. Upload the files you want to ask questions about.
        </p>
      </header>
      <UploadDropzone />
      <DocumentList />
    </section>
  )
}
