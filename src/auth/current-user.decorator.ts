import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { SessionUser } from './auth.constants.js';
import type { AuthenticatedRequest } from './auth.guard.js';

/** Utilisateur connecté (`{ id, role }`), placé sur la requête par l'AuthGuard. */
export const CurrentUser = createParamDecorator(
  (_: unknown, context: ExecutionContext): SessionUser =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().user,
);
