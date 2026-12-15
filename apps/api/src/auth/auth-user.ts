import type { Request } from 'express';

/** What the API knows about the caller once their access token is verified. */
export type AuthUser = {
  id: string;
  /** The shared demo account, which can ask but not change anything. */
  demo: boolean;
};

/**
 * Claims inside an access token. "sub" (subject) is the user's id;
 * "demo" is present only for the demo account.
 */
export type AccessTokenPayload = { sub: string; demo?: true };

export type AuthenticatedRequest = Request & { user: AuthUser };
