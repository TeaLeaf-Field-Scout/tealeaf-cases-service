
import { describe, expect, it } from '@jest/globals';
import { ForbiddenException } from '@nestjs/common';

import { assertEstateInScope } from './estate-scope.util.js';
import type { AuthenticatedUser } from './auth.types.js';

describe('assertEstateInScope', () => {
  const user: AuthenticatedUser = {
    userId: 'USR-001',
    role: 'FIELD_WORKER',
    estateIds: ['EST-001', 'EST-003'],
  };

  it('allows access to an assigned estate', () => {
    expect(() =>
      assertEstateInScope(user, 'EST-001'),
    ).not.toThrow();
  });

  it('allows access to another assigned estate', () => {
    expect(() =>
      assertEstateInScope(user, 'EST-003'),
    ).not.toThrow();
  });

  it('rejects access to an unassigned estate', () => {
    expect(() =>
      assertEstateInScope(user, 'EST-002'),
    ).toThrow(ForbiddenException);
  });

  it('rejects access when the user has no assigned estates', () => {
    const userWithoutEstates: AuthenticatedUser = {
      ...user,
      estateIds: [],
    };

    expect(() =>
      assertEstateInScope(userWithoutEstates, 'EST-001'),
    ).toThrow(ForbiddenException);
  });

  it('includes the requested estate ID in the error response', () => {
    try {
      assertEstateInScope(user, 'EST-002');
      throw new Error('Expected ForbiddenException was not thrown');
    } catch (error) {
      expect(error).toBeInstanceOf(ForbiddenException);

      if (error instanceof ForbiddenException) {
        expect(error.getResponse()).toMatchObject({
          code: 'auth.forbidden_scope',
          details: {
            estateId: 'EST-002',
          },
        });
      }
    }
  });
});

