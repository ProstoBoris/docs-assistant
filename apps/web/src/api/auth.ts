import {
  apiFetch,
  endSession,
  startSession,
  type Session,
  type User,
} from './client'

export type Credentials = { email: string; password: string }
export type Registration = Credentials & { displayName: string }

export async function login(credentials: Credentials): Promise<Session> {
  const session = await apiFetch<Session>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(credentials),
  })
  startSession(session)
  return session
}

/** Signs in to the shared demo account, which needs no password. */
export async function loginAsDemo(): Promise<Session> {
  const session = await apiFetch<Session>('/api/auth/demo', { method: 'POST' })
  startSession(session)
  return session
}

export function register(registration: Registration): Promise<User> {
  return apiFetch<User>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(registration),
  })
}

export async function logout(): Promise<void> {
  try {
    await apiFetch<void>('/api/auth/logout', { method: 'POST' })
  } finally {
    // Sign out locally even if the request failed, e.g. while offline.
    endSession()
  }
}
