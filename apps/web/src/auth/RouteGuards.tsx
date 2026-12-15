import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from './useAuth'

/** Pages for signed-in users. Others are sent to the login page. */
export function RequireAuth() {
  const auth = useAuth()
  const location = useLocation()

  if (auth.status === 'loading') {
    return <p className="muted">Loading…</p>
  }
  if (auth.status === 'signedOut') {
    // Remember the page, so login can return here afterwards.
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }
  return <Outlet />
}

/**
 * Pages for visitors, like login. Signed-in users go to the home page, and
 * the demo straight to asking, since its documents are already indexed.
 */
export function GuestOnly() {
  const auth = useAuth()

  if (auth.status === 'loading') {
    return <p className="muted">Loading…</p>
  }
  if (auth.status === 'signedIn') {
    return <Navigate to={auth.user.demo ? '/ask' : '/'} replace />
  }
  return <Outlet />
}
