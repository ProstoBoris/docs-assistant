import type { CookieOptions, Response } from 'express';
import type { IssuedRefreshToken } from './refresh-tokens.service.js';

export const REFRESH_COOKIE = 'refresh_token';

/**
 * httpOnly: page scripts can't read it, so an XSS bug can't steal it.
 * sameSite strict: never sent with requests started by other sites.
 * path: only sent to /api/auth, not with every API call.
 * secure: HTTPS only; off in development, which runs on plain http.
 */
function options(secure: boolean): CookieOptions {
  return { httpOnly: true, secure, sameSite: 'strict', path: '/api/auth' };
}

export function setRefreshCookie(
  response: Response,
  { token, expiresAt }: IssuedRefreshToken,
  secure: boolean,
): void {
  response.cookie(REFRESH_COOKIE, token, {
    ...options(secure),
    expires: expiresAt,
  });
}

export function clearRefreshCookie(response: Response, secure: boolean): void {
  response.clearCookie(REFRESH_COOKIE, options(secure));
}
