import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import {
  AUTH_ERROR_CODES,
  type RequestWithUser,
  type UserRole,
} from './auth.types.js';

export const ROLES_KEY = 'roles';

/** Declares the user roles authorized to invoke a controller or route handler. */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);

/** Enforces role-based access control using metadata attached by `@Roles(...)`. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredRoles?.length) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithUser>();

    if (!request.user) {
      throw new UnauthorizedException({
        code: AUTH_ERROR_CODES.TOKEN_MISSING,
        message: 'Authenticated user not found.',
        details: {},
      });
    }

    if (!requiredRoles.includes(request.user.role)) {
      throw new ForbiddenException({
        code: AUTH_ERROR_CODES.FORBIDDEN_ROLE,
        message: 'Your role does not have permission to perform this operation.',
        details: {},
      });
    }

    return true;
  }
}
