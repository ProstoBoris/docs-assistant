import { Link, NavLink, Outlet, useNavigate } from 'react-router'
import { useAuth } from '../auth/useAuth'
import { ApiStatus } from './ApiStatus'

export function Layout() {
  const auth = useAuth()
  const navigate = useNavigate()
  const isDemo = auth.status === 'signedIn' && auth.user.demo

  // Leaves the demo for the sign-up page, which is only for visitors.
  async function signUp() {
    await auth.logout()
    void navigate('/register')
  }

  return (
    <div className="shell">
      <header className="topbar">
        <div className="topbar__start">
          <Link to="/" className="brand">
            Docs Assistant
          </Link>
          {auth.status === 'signedIn' && (
            <nav className="nav">
              <NavLink to="/" end className="nav__link">
                Documents
              </NavLink>
              <NavLink to="/ask" className="nav__link">
                Ask
              </NavLink>
            </nav>
          )}
        </div>
        <div className="topbar__end">
          <ApiStatus />
          {auth.status === 'signedIn' && (
            <>
              <span className="muted">{auth.user.displayName}</span>
              <button type="button" className="button button--quiet" onClick={() => void auth.logout()}>
                Sign out
              </button>
            </>
          )}
        </div>
      </header>

      {isDemo && (
        <p className="demo-banner" role="status">
          You're trying the read-only demo with sample documents.{' '}
          <button type="button" className="link-button" onClick={() => void signUp()}>
            Create a free account
          </button>{' '}
          to upload your own.
        </p>
      )}

      <main>
        <Outlet />
      </main>
    </div>
  )
}
