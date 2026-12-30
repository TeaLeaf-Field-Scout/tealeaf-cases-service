
import { ForbiddenException } from '@nestjs/common';

import { AUTH_ERROR_CODES } from './auth.types.js';
import {
  CASES_PERMISSIONS,
  MAX_AUTHORIZED_SCOPE_PAIRS,
  type AuthorizationContext,
  type ScopePair,
} from './authorization.types.js';
import { AuthorizationEvaluatorService } from './authorization-evaluator.service.js';

describe('AuthorizationEvaluatorService', () => {
  let service: AuthorizationEvaluatorService;

  const createContext = (
    overrides: Partial<AuthorizationContext> = {},
  ): AuthorizationContext => ({
    userId: 'USER-001',
    role: 'FIELD_WORKER',
    permissions: [CASES_PERMISSIONS.CASES_READ],
    scopePairs: [
      { estateId: 'EST-001', divisionId: 'DIV-002' },
    ],
    ...overrides,
  });

  beforeEach(() => {
    service = new AuthorizationEvaluatorService();
  });

  it('grants access when permission and exact scope pair match', () => {
    const context = createContext();

    expect(() =>
      service.assertAuthorized(
        context,
        CASES_PERMISSIONS.CASES_READ,
        { estateId: 'EST-001', divisionId: 'DIV-002' },
      ),
    ).not.toThrow();
  });

  it('denies cross-combination estate and division pairs', () => {
    const context = createContext({
      scopePairs: [
        { estateId: 'EST-001', divisionId: 'DIV-002' },
        { estateId: 'EST-002', divisionId: 'DIV-005' },
      ],
    });

    const invalidPairs: ScopePair[] = [
      { estateId: 'EST-001', divisionId: 'DIV-005' },
      { estateId: 'EST-002', divisionId: 'DIV-002' },
    ];

    for (const pair of invalidPairs) {
      expect(() =>
        service.assertScopePair(
          context,
          pair.estateId,
          pair.divisionId,
        ),
      ).toThrow(ForbiddenException);
    }
  });

  it('fails closed when scope pair count exceeds 100', () => {
    const scopePairs = Array.from(
      { length: MAX_AUTHORIZED_SCOPE_PAIRS + 1 },
      (_, index) => ({
        estateId: `EST-${index}`,
        divisionId: `DIV-${index}`,
      }),
    );

    const context = createContext({ scopePairs });

    expect(() =>
      service.assertScopePair(context, 'EST-0', 'DIV-0'),
    ).toThrow(ForbiddenException);
  });

  it.each([
    [{ estateId: '', divisionId: 'DIV-001' }],
    [{ estateId: 'EST-001', divisionId: '' }],
    [{ estateId: '   ', divisionId: 'DIV-001' }],
    [{ estateId: 'EST-001', divisionId: '   ' }],
  ])('fails closed when a scope pair contains blank values', (pair) => {
    const context = createContext({
      scopePairs: [pair],
    });

    expect(() =>
      service.assertScopePair(context, 'EST-001', 'DIV-001'),
    ).toThrow(ForbiddenException);
  });

  it('denies ADMINISTRATOR without the required permission', () => {
    const context = createContext({
      role: 'ADMINISTRATOR',
      permissions: [],
    });

    try {
      service.assertPermission(
        context,
        CASES_PERMISSIONS.CASES_DIAGNOSIS_WRITE,
      );
      fail('Expected a ForbiddenException');
    } catch (error) {
      expect(error).toBeInstanceOf(ForbiddenException);
      expect((error as ForbiddenException).getResponse()).toMatchObject({
        code: AUTH_ERROR_CODES.FORBIDDEN_ROLE,
      });
    }
  });

  it('denies when permissions are empty even if scope matches', () => {
    const context = createContext({ permissions: [] });

    expect(() =>
      service.assertAuthorized(
        context,
        CASES_PERMISSIONS.CASES_READ,
        { estateId: 'EST-001', divisionId: 'DIV-002' },
      ),
    ).toThrow(ForbiddenException);
  });
});
