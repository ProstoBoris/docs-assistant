import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import * as authApi from '../api/auth'
import { onSessionChange, refreshSession } from '../api/client'
import { AuthContext, type AuthState } from './auth-context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [state, setState] = useState<AuthState>({ status: 'loading' })

  useEffect(() => {
    const unsubscribe = onSessionChange((session) => {
      if (session) {
        setState({ status: 'signedIn', user: session.user })
      } else {
        // Drop everything fetched for the previous user.
        queryClient.clear()
        setState({ status: 'signedOut' })
      }
    })

    // After a page load, use the refresh cookie (if any) to sign back in.
    refreshSession().catch(() => setState({ status: 'signedOut' }))

    return unsubscribe
  }, [queryClient])

  const value = useMemo(
    () => ({
      ...state,
      login: async (credentials: authApi.Credentials) => {
        await authApi.login(credentials)
      },
      tryDemo: async () => {
        await authApi.loginAsDemo()
      },
      register: async (registration: authApi.Registration) => {
        await authApi.register(registration)
        // Only email and password: the API rejects unexpected fields.
        await authApi.login({
          email: registration.email,
          password: registration.password,
        })
      },
      logout: authApi.logout,
    }),
    [state],
  )

  return <AuthContext value={value}>{children}</AuthContext>
}
