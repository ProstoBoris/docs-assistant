import { useMutation } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { useAuth } from '../auth/useAuth'
import { FormErrors } from '../components/FormErrors'

export function RegisterPage() {
  const auth = useAuth()
  const navigate = useNavigate()
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  const register = useMutation({
    mutationFn: auth.register,
    onSuccess: () => void navigate('/', { replace: true }),
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    register.mutate({ displayName, email, password })
  }

  return (
    <form className="card form" onSubmit={submit}>
      <h1>Create an account</h1>
      <FormErrors error={register.error} />

      <label className="field">
        Name
        <input
          autoComplete="name"
          required
          maxLength={100}
          value={displayName}
          onChange={(event) => setDisplayName(event.target.value)}
        />
      </label>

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
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={128}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <span className="hint">At least 8 characters. A short phrase works well.</span>
      </label>

      <button type="submit" className="button" disabled={register.isPending}>
        {register.isPending ? 'Creating account…' : 'Create account'}
      </button>
      <p className="muted">
        Already have an account? <Link to="/login">Sign in</Link>
      </p>
    </form>
  )
}
