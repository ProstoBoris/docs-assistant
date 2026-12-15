import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ApiError,
  apiFetch,
  endSession,
  onSessionChange,
  startSession,
  type Session,
} from './client'

const user = {
  id: 'u1',
  email: 'ada@example.com',
  displayName: 'Ada',
  demo: false,
  createdAt: '2026-01-01T00:00:00.000Z',
}

function session(accessToken: string): Session {
  return { accessToken, tokenType: 'Bearer', expiresIn: 900, user }
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const unauthorized = () =>
  json(401, { statusCode: 401, error: 'Unauthorized', message: 'Expired' })

/** A fake API: the refresh endpoint answers with `refresh`, other paths
 * accept only the token named `valid`. */
function fakeApi(refresh: () => Response) {
  return vi.fn(async (path: string, init?: RequestInit) => {
    if (path === '/api/auth/refresh') {
      return refresh()
    }
    const auth = new Headers(init?.headers).get('Authorization')
    return auth === 'Bearer valid' ? json(200, { ok: true }) : unauthorized()
  })
}

describe('apiFetch', () => {
  beforeEach(() => endSession())
  afterEach(() => vi.unstubAllGlobals())

  it('sends the access token', async () => {
    const fetch = fakeApi(() => json(500, null))
    vi.stubGlobal('fetch', fetch)
    startSession(session('valid'))

    await expect(apiFetch('/api/things')).resolves.toEqual({ ok: true })
  })

  it('refreshes an expired access token and retries once', async () => {
    const fetch = fakeApi(() => json(200, session('valid')))
    vi.stubGlobal('fetch', fetch)
    startSession(session('expired'))

    await expect(apiFetch('/api/things')).resolves.toEqual({ ok: true })
    expect(fetch.mock.calls.map(([path]) => path)).toEqual([
      '/api/things',
      '/api/auth/refresh',
      '/api/things',
    ])
  })

  it('shares one refresh between requests that fail at the same time', async () => {
    const fetch = fakeApi(() => json(200, session('valid')))
    vi.stubGlobal('fetch', fetch)
    startSession(session('expired'))

    await Promise.all([apiFetch('/api/a'), apiFetch('/api/b'), apiFetch('/api/c')])

    const refreshes = fetch.mock.calls.filter(
      ([path]) => path === '/api/auth/refresh',
    )
    expect(refreshes).toHaveLength(1)
  })

  it('ends the session when the refresh token is no longer valid', async () => {
    vi.stubGlobal('fetch', fakeApi(unauthorized))
    startSession(session('expired'))
    const listener = vi.fn()
    onSessionChange(listener)

    await expect(apiFetch('/api/things')).rejects.toMatchObject({ status: 401 })
    expect(listener).toHaveBeenLastCalledWith(null)
  })

  it('reports every validation message from the API', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        json(400, {
          statusCode: 400,
          error: 'Bad Request',
          message: ['email must be an email', 'password is too short'],
        }),
      ),
    )

    const error: unknown = await apiFetch('/api/auth/register', {
      method: 'POST',
      body: '{}',
    }).catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).messages).toEqual([
      'email must be an email',
      'password is too short',
    ])
  })

  it('leaves the content type of file uploads to the browser', async () => {
    const fetch = vi.fn(async (_path: string, _init?: RequestInit) =>
      json(201, { ok: true }),
    )
    vi.stubGlobal('fetch', fetch)
    const body = new FormData()
    body.append('file', new Blob(['hello']), 'notes.txt')

    await apiFetch('/api/documents', { method: 'POST', body })

    const init = fetch.mock.calls[0][1]
    expect(new Headers(init?.headers).has('Content-Type')).toBe(false)
  })
})
