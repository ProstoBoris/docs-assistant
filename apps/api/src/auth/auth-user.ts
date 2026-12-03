import type { Request } from 'express';

/** What the API knows about the caller once their access token is verified. */
export type AuthUser = { id: string };

/** Claims inside an access token. "sub" (subject) is the user's id. */
export type AccessTokenPayload = { sub: string };

export type AuthenticatedRequest = Request & { user: AuthUser };
