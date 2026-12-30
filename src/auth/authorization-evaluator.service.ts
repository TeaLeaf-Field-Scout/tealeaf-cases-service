
import { ForbiddenException, Injectable } from '@nestjs/common';

import { AUTH_ERROR_CODES } from './auth.types.js';

import {
  MAX_AUTHORIZED_SCOPE_PAIRS,
  type AuthorizationContext,
  type CasesPermission,
  type ScopePair,
} from './authorization.types.js';

/**
 * Enforces operation-specific permissions and exact `(estateId, divisionId)` scope pairs.
 * Fails closed when permissions are missing, pairs are malformed, or the 100-pair cap is exceeded.
 */
@Injectable()
export class AuthorizationEvaluatorService {
  /** Ensures the required operational permission is explicitly granted (no role bypass). */
  assertPermission(
    context: AuthorizationContext,
    requiredPermission: CasesPermission,
  ): void {
    if (!context.permissions.includes(requiredPermission)) {
      throw new ForbiddenException({
        code: AUTH_ERROR_CODES.FORBIDDEN_ROLE,
        message: 'You do not have the required permission.',
        details: {
          requiredPermission,
        },
      });
    }
  }

  /** Verifies an exact `(estateId, divisionId)` pair match within the 100-pair limit. */
  assertScopePair(
    context: AuthorizationContext,
    estateId: string,
    divisionId: string,
  ): void {
    const normalizedEstateId = estateId.trim();
    const normalizedDivisionId = divisionId.trim();

    if (!normalizedEstateId || !normalizedDivisionId) {
      throw this.forbiddenScope();
    }

    if (context.scopePairs.length > MAX_AUTHORIZED_SCOPE_PAIRS) {
      throw this.forbiddenScope();
    }

    for (const pair of context.scopePairs) {
      if (
        !pair.estateId.trim() ||
        !pair.divisionId.trim()
      ) {
        throw this.forbiddenScope();
      }
    }

    const hasExactPair = context.scopePairs.some(
      (pair: ScopePair) =>
        pair.estateId.trim() === normalizedEstateId &&
        pair.divisionId.trim() === normalizedDivisionId,
    );

    if (!hasExactPair) {
      throw this.forbiddenScope();
    }
  }

  /** Evaluates both operational permission and optional organizational scope pair. */
  assertAuthorized(
    context: AuthorizationContext,
    requiredPermission: CasesPermission,
    scope?: ScopePair,
  ): void {
    this.assertPermission(context, requiredPermission);

    if (scope !== undefined) {
      this.assertScopePair(
        context,
        scope.estateId,
        scope.divisionId,
      );
    }
  }

  private forbiddenScope(): ForbiddenException {
    return new ForbiddenException({
      code: AUTH_ERROR_CODES.FORBIDDEN_SCOPE,
      message: 'You are not authorized for this estate and division.',
      details: {},
    });
  }
}
