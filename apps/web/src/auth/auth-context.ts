import { createContext } from 'react'
import type { Credentials, Registration } from '../api/auth'
import type { User } from '../api/client'

export type AuthState =
  | { status: 'loading' }
  | { status: 'signedIn'; user: User }
  | { status: 'signedOut' }

export type AuthContextValue = AuthState & {
  login: (credentials: Credentials) => Promise<void>
  tryDemo: () => Promise<void>
  register: (registration: Registration) => Promise<void>
  logout: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)
