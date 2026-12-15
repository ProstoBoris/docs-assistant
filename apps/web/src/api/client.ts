/** Shape of the API's error responses (see AllExceptionsFilter). */
export type ApiErrorBody = {
  statusCode: number
  error: string
  message: string | string[]
}

/** A request the API answered with an error status. */
export class ApiError extends Error {
  readonly status: number
  /** One entry per problem, e.g. one per invalid form field. */
  readonly messages: string[]

  constructor(status: number, body: ApiErrorBody | null) {
    const messages = body
      ? [body.message].flat()
      : [`Request failed (HTTP ${status})`]
    super(messages.join('\n'))
    this.name = 'ApiError'
    this.status = status
    this.messages = messages
  }
}

export type User = {
  id: string
  email: string
  displayName: string
  /** The shared, read-only demo account. */
  demo: boolean
  createdAt: string
}

/** What login and refresh return. */
export type Session = {
  accessToken: string
  tokenType: 'Bearer'
  expiresIn: number
  user: User
}

type SessionListener = (session: Session | null) => void

// The access token lives only in memory, never in localStorage, so it
// disappears with the page. After a reload, the refresh token cookie
// (which page scripts can't read) brings the session back.
let accessToken: string | null = null
let refreshing: Promise<Session | null> | null = null
const listeners = new Set<SessionListener>()

/** Calls the listener whenever someone signs in, refreshes, or signs out. */
export function onSessionChange(listener: SessionListener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function startSession(session: Session): void {
  accessToken = session.accessToken
  listeners.forEach((listener) => listener(session))
}

export function endSession(): void {
  accessToken = null
  listeners.forEach((listener) => listener(null))
}

/**
 * Calls the API with the current access token. If the token has expired,
 * it gets a new one with the refresh cookie and retries the request once.
 */
export async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  let response = await send(path, init)

  if (response.status === 401 && accessToken !== null) {
    const session = await refreshSession()
    if (session) {
      response = await send(path, init)
    }
  }

  return readBody<T>(response)
}

/**
 * Exchanges the refresh cookie for a new session, or returns null if there
 * is no valid one. Requests that need a refresh at the same time share one
 * call, because each refresh token works only once: a second call with the
 * same token would look like theft to the API and end the session.
 */
export function refreshSession(): Promise<Session | null> {
  refreshing ??= withRefreshLock(requestRefresh).finally(() => {
    refreshing = null
  })
  return refreshing
}

async function requestRefresh(): Promise<Session | null> {
  const response = await fetch('/api/auth/refresh', { method: 'POST' })
  if (!response.ok) {
    endSession()
    return null
  }

  const session = (await response.json()) as Session
  startSession(session)
  return session
}

/**
 * Browser tabs share the refresh cookie, so the sharing above isn't enough:
 * two tabs refreshing at once would still send the same token twice. The
 * Web Locks API makes the tabs take turns; the second tab then sends the
 * new cookie the first one received.
 */
function withRefreshLock<T>(task: () => Promise<T>): Promise<T> {
  const locks = globalThis.navigator?.locks
  return locks ? locks.request('docs-assistant:refresh', task) : task()
}

function send(path: string, init: RequestInit): Promise<Response> {
  const headers = new Headers(init.headers)
  if (accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`)
  }
  // JSON bodies are sent as strings. Other bodies, like FormData for file
  // uploads, need the browser to set the type itself (with its boundary).
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  return fetch(path, { ...init, headers })
}

async function readBody<T>(response: Response): Promise<T> {
  const isJson = response.headers
    .get('content-type')
    ?.includes('application/json')
  const body: unknown = isJson ? await response.json() : undefined

  if (!response.ok) {
    throw new ApiError(response.status, (body as ApiErrorBody) ?? null)
  }
  return body as T
}
