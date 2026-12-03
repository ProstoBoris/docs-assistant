import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/**
 * Every route requires a signed-in user unless it is marked with @Public().
 * Forgetting the decorator locks a route down instead of exposing it.
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
