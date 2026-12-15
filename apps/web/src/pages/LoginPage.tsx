import { useMutation } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { useAuth } from '../auth/useAuth'
import { FormErrors } from '../components/FormErrors'

export function LoginPage() {
  const auth = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  const login = useMutation({
    mutationFn: auth.login,
    onSuccess: () => {
      // Back to the page that sent the user here, if any.
      const from = (location.state as { from?: string } | null)?.from
      void navigate(from ?? '/', { replace: true })
    },
  })

  // Signing in leaves this page by itself: GuestOnly sends the demo to
  // the Ask page, since its documents are already indexed.
  const demo = useMutation({ mutationFn: auth.tryDemo })

  function submit(event: FormEvent) {
    event.preventDefault()
    login.mutate({ email, password })
  }

  return (
    <>
      <form className="card form" onSubmit={submit}>
        <h1>Sign in</h1>
        <FormErrors error={login.error} />

        <label className="field">
          Email
          <input
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>

        <label className="field">
          Password
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>

        <button type="submit" className="button" disabled={login.isPending}>
          {login.isPending ? 'Signing in…' : 'Sign in'}
        </button>
        <p className="muted">
          New here? <Link to="/register">Create an account</Link>
        </p>
      </form>

      <section className="card demo-offer">
        <div>
          <h2>Just looking?</h2>
          <p className="muted">
            Ask questions about the sample documents of a made-up company. No
            sign-up needed.
          </p>
          <FormErrors error={demo.error} />
        </div>
        <button
          type="button"
          className="button"
          disabled={demo.isPending}
          onClick={() => demo.mutate()}
        >
          {demo.isPending ? 'Opening…' : 'Try the demo'}
        </button>
      </section>
    </>
  )
}
