import {
  afterEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';

import {
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { AuthGuard } from './auth.guard.js';
import type { AuthenticatedUser } from './auth.types.js';

interface TestRequest {
  header(name: string): string | undefined;
  user?: AuthenticatedUser;
}

function createTestContext(
  authMode = 'dev_headers',
  nodeEnv = 'development',
  headers: Record<string, string> = {},
) {
  const request: TestRequest = {
    header: (name: string) =>
      headers[name.toLowerCase()],
  };

  const configValues: Record<string, string> = {
    authMode,
    nodeEnv,
  };

  const configService = {
    getOrThrow: (key: string) => configValues[key],
  } as unknown as ConfigService;

  const context = {
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as unknown as ExecutionContext;

  return {
    guard: new AuthGuard(configService),
    context,
    request,
  };
}

describe('AuthGuard', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should authenticate a user with valid development headers', () => {
    const { guard, context, request } = createTestContext(
      'dev_headers',
      'development',
      {
        'x-dev-user-id': 'USR-005',
        'x-dev-role': 'DISEASE_EXPERT',
        'x-dev-estates': 'EST-001, EST-002',
      },
    );

    expect(guard.canActivate(context)).toBe(true);

    expect(request.user).toEqual({
      userId: 'USR-005',
      role: 'DISEASE_EXPERT',
      estateIds: ['EST-001', 'EST-002'],
    });
  });

  it('should reject requests with missing headers', () => {
    const { guard, context } = createTestContext();

    expect(() => guard.canActivate(context)).toThrow(
      UnauthorizedException,
    );
  });

  it('should reject an invalid user role', () => {
    const { guard, context } = createTestContext(
      'dev_headers',
      'development',
      {
        'x-dev-user-id': 'USR-005',
        'x-dev-role': 'INVALID_ROLE',
        'x-dev-estates': 'EST-001',
      },
    );

    expect(() => guard.canActivate(context)).toThrow(
      UnauthorizedException,
    );
  });

  it('should reject development headers in production', () => {
    const { guard, context } = createTestContext(
      'dev_headers',
      'production',
      {
        'x-dev-user-id': 'USR-005',
        'x-dev-role': 'DISEASE_EXPERT',
        'x-dev-estates': 'EST-001',
      },
    );

    expect(() => guard.canActivate(context)).toThrow(
      UnauthorizedException,
    );
  });
});