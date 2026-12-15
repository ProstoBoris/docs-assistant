import {
  ForbiddenException,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth/auth-user.js';

export const DEMO_READ_ONLY =
  'The demo is read-only. Create a free account to upload your own documents.';

/**
 * Keeps the shared demo account as it is for every visitor: put on routes
 * that change data, it refuses them for the demo. Guards run before
 * interceptors, so a demo upload is refused before the file is read.
 */
@Injectable()
export class DemoReadOnlyGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (request.user.demo) {
      throw new ForbiddenException(DEMO_READ_ONLY);
    }
    return true;
  }
}
