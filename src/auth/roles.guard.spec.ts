
import { describe, expect, it, jest } from '@jest/globals';
import {
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { RolesGuard, ROLES_KEY, Roles } from './roles.guard.js';
import type { AuthenticatedUser } from './auth.types.js';

describe('RolesGuard', () => {
  const user: AuthenticatedUser = {
    userId: 'USR-001',
    role: 'DISEASE_EXPERT',
    estateIds: ['EST-001'],
  };

  function createContext(
    requestUser?: AuthenticatedUser,
  ): ExecutionContext {
    const request = { user: requestUser };

    return {
      getHandler: jest.fn(),
      getClass: jest.fn(),
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    } as unknown as ExecutionContext;
  }

  function createGuard(requiredRoles?: string[]) {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(requiredRoles),
    };

    return {
      guard: new RolesGuard(reflector as unknown as Reflector),
      reflector,
    };
  }

  it('allows access when no roles are required', () => {
    const { guard } = createGuard();

    expect(guard.canActivate(createContext())).toBe(true);
  });

  it('allows a user with an allowed role', () => {
    const { guard } = createGuard([
      'DISEASE_EXPERT',
      'ADMINISTRATOR',
    ]);

    expect(guard.canActivate(createContext(user))).toBe(true);
  });

  it('rejects a user without an authenticated identity', () => {
    const { guard } = createGuard(['DISEASE_EXPERT']);

    expect(() => guard.canActivate(createContext())).toThrow(
      UnauthorizedException,
    );
  });

  it('rejects a user with an unapproved role', () => {
    const { guard } = createGuard(['ADMINISTRATOR']);

    expect(() => guard.canActivate(createContext(user))).toThrow(
      ForbiddenException,
    );
  });

  it('reads role metadata from the handler and controller', () => {
    const { guard, reflector } = createGuard(['DISEASE_EXPERT']);
    const context = createContext(user);

    guard.canActivate(context);

    expect(reflector.getAllAndOverride).toHaveBeenCalledWith(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
  });

  it('creates role metadata using the Roles decorator', () => {
    class TestController {
      @Roles('DISEASE_EXPERT', 'ADMINISTRATOR')
      diagnoseCase() { }
    }

    expect(
      Reflect.getMetadata(ROLES_KEY, TestController.prototype.diagnoseCase),
    ).toEqual(['DISEASE_EXPERT', 'ADMINISTRATOR']);
  });
});

