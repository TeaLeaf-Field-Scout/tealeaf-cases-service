
import type { UserRole } from './auth.types.js';

/** Provisional Cases permission identifiers aligned with Central Identity reconciliation. */
export const CASES_PERMISSIONS = {
  CASES_READ: 'cases.read',
  CASES_REFERRAL_READ: 'cases.referral.read',
  CASES_REFERRAL_LINK: 'cases.referral.link',
  CASES_DIAGNOSIS_WRITE: 'cases.diagnosis.write',
  CASES_CLOSE: 'cases.close',
  CATALOG_READ: 'catalog.read',
  CATALOG_WRITE: 'catalog.write',
  CASES_AI_QUERY: 'cases.ai.query',
} as const;

export type CasesPermission =
  (typeof CASES_PERMISSIONS)[keyof typeof CASES_PERMISSIONS];

/** Upper bound on authorized (estateId, divisionId) pairs per central fail-closed policy. */
export const MAX_AUTHORIZED_SCOPE_PAIRS = 100;

/** Exact organizational scope pair (never cross-multiplied across independent arrays). */
export type ScopePair = {
  readonly estateId: string;
  readonly divisionId: string;
};

/** Server-resolved authorization context supplied by Central Identity. */
export type AuthorizationContext = {
  readonly userId: string;
  readonly role: UserRole;
  readonly permissions: readonly CasesPermission[];
  readonly scopePairs: readonly ScopePair[];
};
