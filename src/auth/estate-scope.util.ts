import { ForbiddenException } from '@nestjs/common';

import {
  AUTH_ERROR_CODES,
  type AuthenticatedUser,
} from './auth.types.js';

/**
 * Verifies that the requested estate belongs to the authenticated user's granted scope.
 * Fails closed with `403 Forbidden` on out-of-scope or blank estate identifiers.
 */
export function assertEstateInScope(
  user: AuthenticatedUser,
  estateId: string,
): void {
  const normalizedEstateId = estateId.trim();

  if (!normalizedEstateId || !user.estateIds.includes(normalizedEstateId)) {
    throw new ForbiddenException({
      code: AUTH_ERROR_CODES.FORBIDDEN_SCOPE,
      message: 'You do not have permission to access this estate.',
      details: {
        estateId,
      },
    });
  }
}
