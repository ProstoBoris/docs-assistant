import { Link, Outlet } from 'react-router'
import { useAuth } from '../auth/useAuth'
import { ApiStatus } from './ApiStatus'

export function Layout() {
  const auth = useAuth()

  return (
    <div className="shell">
      <header className="topbar">
        <Link to="/" className="brand">
          Docs Assistant
        </Link>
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
