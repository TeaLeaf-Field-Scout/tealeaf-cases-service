import {
  createParamDecorator,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';

export type UserRole =
  | 'ADMINISTRATOR'
  | 'FIELD_WORKER'
  | 'SUPERVISOR'
  | 'DISEASE_EXPERT'
  | 'REPORTING_USER';

export interface AuthenticatedUser {
  readonly userId: string;
  readonly role: UserRole;
  readonly estateIds: readonly string[];
}

export interface RequestWithUser extends Request {
  user?: AuthenticatedUser;
}

/** Canonical authentication and authorization error codes shared across guards. */
export const AUTH_ERROR_CODES = {
  TOKEN_MISSING: 'auth.token_missing',
  TOKEN_INVALID: 'auth.token_invalid',
  DEV_HEADERS_DISABLED: 'auth.dev_headers_disabled',
  FORBIDDEN_ROLE: 'auth.forbidden_role',
  FORBIDDEN_SCOPE: 'auth.forbidden_scope',
} as const;

/** Extracts the authenticated user attached by AuthGuard, failing closed if absent. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthenticatedUser => {
    const request = context.switchToHttp().getRequest<RequestWithUser>();

    if (!request.user) {
      throw new UnauthorizedException({
        code: AUTH_ERROR_CODES.TOKEN_MISSING,
        message: 'Authenticated user not found.',
        details: {},
      });
    }

    return request.user;
  },
);
