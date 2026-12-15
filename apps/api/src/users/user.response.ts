import type { User } from './user.entity.js';

/** The fields of a user that are safe to send to clients. */
export type UserResponse = {
  id: string;
  email: string;
  displayName: string;
  /** True for the shared, read-only demo account. */
  demo: boolean;
  createdAt: string;
};

export function toUserResponse(user: User): UserResponse {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    demo: user.isDemo,
    createdAt: user.createdAt.toISOString(),
  };
}
