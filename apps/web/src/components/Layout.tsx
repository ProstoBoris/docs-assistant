import { Link, NavLink, Outlet } from 'react-router'
import { useAuth } from '../auth/useAuth'
import { ApiStatus } from './ApiStatus'

export function Layout() {
  const auth = useAuth()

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

      <main>
        <Outlet />
      </main>
    </div>
  )
}
