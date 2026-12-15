import { useAuth } from '../auth/useAuth'
import { DocumentList } from '../components/DocumentList'
import { UploadDropzone } from '../components/UploadDropzone'

export function DocumentsPage() {
  const auth = useAuth()
  const name = auth.status === 'signedIn' ? auth.user.displayName : ''
  const isDemo = auth.status === 'signedIn' && auth.user.demo

  return (
    <section className="page">
      <header className="page__header">
        <h1>{isDemo ? 'Sample documents' : 'Your documents'}</h1>
        <p className="muted">
          {isDemo
            ? 'The policies of Larkspur Labs, a made-up company. Ask about leave, expenses or laptops.'
            : `Welcome, ${name}. Upload the files you want to ask questions about.`}
        </p>
      </header>
      {!isDemo && <UploadDropzone />}
      <DocumentList readOnly={isDemo} />
    </section>
  )
}
