
import {
  Inject,
  Injectable,
  Logger,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  createPublicKey,
  verify,
  type KeyObject,
} from 'node:crypto';

export const ALLOWED_ALGORITHM = 'RS256';
export const DEFAULT_CLOCK_TOLERANCE_SECONDS = 30;
export const DEFAULT_JWKS_CACHE_TTL_MS = 5 * 60 * 1000;
export const JWKS_FETCH_TIMEOUT_MS = 5000;
export const JWKS_SESSION_REVOCATION_HOOK = 'JWKS_SESSION_REVOCATION_HOOK';

const JWT_PARTS_COUNT = 3;
const RSA_SIGNATURE_ALGORITHM = 'RSA-SHA256';
const MS_PER_SECOND = 1000;
const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/;
const ALLOWED_ROLES: readonly CanonicalRole[] = [
  'ADMINISTRATOR',
  'FIELD_WORKER',
  'SUPERVISOR',
  'DISEASE_EXPERT',
  'REPORTING_USER',
];

export type CanonicalRole =
  | 'ADMINISTRATOR'
  | 'FIELD_WORKER'
  | 'SUPERVISOR'
  | 'DISEASE_EXPERT'
  | 'REPORTING_USER';

export interface VerifiedJwtClaims {
  sub: string;
  sid: string;
  role: CanonicalRole;
  iss: string;
  aud: string | string[];
  iat: number;
  exp: number;
  nbf?: number;
}

export type SessionRevocationHook = (
  sid: string,
) => Promise<boolean>;

interface JwtHeader {
  alg?: unknown;
  kid?: unknown;
  [key: string]: unknown;
}

interface JwksResponse {
  keys?: unknown;
}

/**
 * Isolated RS256/JWKS JWT verification adapter for Central Identity integration.
 * Enforces strict RS256 signatures, JWKS key caching/rotation, temporal claim checks,
 * and fail-closed session revocation without any HS256 fallback.
 */
@Injectable()
export class JwksVerifierService {
  private readonly logger = new Logger(
    JwksVerifierService.name,
  );

  private readonly keyCache = new Map<string, KeyObject>();

  private cacheExpiresAt = 0;

  constructor(
    private readonly configService: ConfigService,

    @Optional()
    @Inject(JWKS_SESSION_REVOCATION_HOOK)
    private readonly isSessionRevoked?: SessionRevocationHook,
  ) { }

  /** Verifies an RS256 JWT against Identity JWKS and returns validated claims. */
  async verifyToken(
    token: string,
  ): Promise<VerifiedJwtClaims> {
    if (typeof token !== 'string') {
      throw new UnauthorizedException('Invalid JWT format.');
    }

    const parts = token.split('.');

    if (
      parts.length !== JWT_PARTS_COUNT ||
      parts.some(
        (part) => !part || !this.isBase64Url(part),
      )
    ) {
      throw new UnauthorizedException('Invalid JWT format.');
    }

    const encodedHeader = parts[0]!;
    const encodedPayload = parts[1]!;
    const encodedSignature = parts[2]!;

    const header = this.decodeJson<JwtHeader>(
      encodedHeader,
    );

    if (header.alg !== ALLOWED_ALGORITHM) {
      throw new UnauthorizedException(
        'Unsupported JWT algorithm.',
      );
    }

    if (Object.prototype.hasOwnProperty.call(header, 'jwk')) {
      throw new UnauthorizedException(
        'Embedded JWT keys are not permitted.',
      );
    }

    if (
      typeof header.kid !== 'string' ||
      !header.kid.trim()
    ) {
      throw new UnauthorizedException(
        'JWT signing key ID is missing.',
      );
    }

    const publicKey = await this.getPublicKey(header.kid);

    const signingInput = Buffer.from(
      `${encodedHeader}.${encodedPayload}`,
      'ascii',
    );

    const signature = Buffer.from(
      encodedSignature,
      'base64url',
    );

    let signatureIsValid = false;

    try {
      signatureIsValid = verify(
        RSA_SIGNATURE_ALGORITHM,
        signingInput,
        publicKey,
        signature,
      );
    } catch {
      throw new UnauthorizedException(
        'Invalid JWT signature.',
      );
    }

    if (!signatureIsValid) {
      throw new UnauthorizedException(
        'Invalid JWT signature.',
      );
    }

    const payload = this.decodeJson<Record<string, unknown>>(
      encodedPayload,
    );

    const claims = this.validateClaims(payload);

    if (this.isSessionRevoked) {
      try {
        const revoked = await this.isSessionRevoked(
          claims.sid,
        );

        if (revoked) {
          throw new Error('Session has been revoked.');
        }
      } catch {
        throw new UnauthorizedException(
          'Session validation failed.',
        );
      }
    }

    return claims;
  }

  private async getPublicKey(
    kid: string,
  ): Promise<KeyObject> {
    const now = Date.now();

    if (now < this.cacheExpiresAt) {
      const cachedKey = this.keyCache.get(kid);

      if (cachedKey) {
        return cachedKey;
      }
    }

    // Refresh when the cache expires or the kid is unknown.
    await this.refreshJwks();

    const refreshedKey = this.keyCache.get(kid);

    if (!refreshedKey) {
      throw new UnauthorizedException(
        'JWT signing key was not found.',
      );
    }

    return refreshedKey;
  }

  private async refreshJwks(): Promise<void> {
    const jwksUrl = this.configService
      .get<string>('identityJwksUrl')
      ?.trim();

    if (!jwksUrl) {
      throw new UnauthorizedException(
        'Identity JWKS URL is not configured.',
      );
    }

    const controller = new AbortController();

    const timeout = setTimeout(() => {
      controller.abort();
    }, JWKS_FETCH_TIMEOUT_MS);

    try {
      const response = await fetch(jwksUrl, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
        },
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new UnauthorizedException(
          'Unable to retrieve Identity JWKS.',
        );
      }

      const jwks = (await response.json()) as JwksResponse;

      if (!Array.isArray(jwks.keys)) {
        throw new UnauthorizedException(
          'Invalid Identity JWKS response.',
        );
      }

      const newCache = new Map<string, KeyObject>();

      for (const candidate of jwks.keys) {
        if (!this.isRecord(candidate)) {
          continue;
        }

        if (candidate.kty !== 'RSA') {
          continue;
        }

        if (
          candidate.use !== undefined &&
          candidate.use !== 'sig'
        ) {
          continue;
        }

        if (
          typeof candidate.kid !== 'string' ||
          !candidate.kid.trim()
        ) {
          continue;
        }

        if (
          typeof candidate.n !== 'string' ||
          typeof candidate.e !== 'string'
        ) {
          continue;
        }

        try {
          const publicKey = createPublicKey({
            key: candidate as unknown as JsonWebKey,
            format: 'jwk',
          });

          if (publicKey.asymmetricKeyType !== 'rsa') {
            continue;
          }

          newCache.set(candidate.kid, publicKey);
        } catch {
          // Ignore malformed keys and continue processing the JWKS.
          continue;
        }
      }

      this.keyCache.clear();

      for (const [kid, key] of newCache.entries()) {
        this.keyCache.set(kid, key);
      }

      this.cacheExpiresAt =
        Date.now() + DEFAULT_JWKS_CACHE_TTL_MS;
    } catch (error) {
      this.logger.warn('Identity JWKS refresh failed.');

      if (error instanceof UnauthorizedException) {
        throw error;
      }

      throw new UnauthorizedException(
        'Unable to verify JWT signing key.',
      );
    } finally {
      clearTimeout(timeout);
    }
  }

  private validateClaims(
    payload: Record<string, unknown>,
  ): VerifiedJwtClaims {
    const expectedIssuer = this.configService
      .get<string>('jwtIssuer')
      ?.trim();

    const expectedAudience = this.configService
      .get<string>('jwtAudience')
      ?.trim();

    if (!expectedIssuer || !expectedAudience) {
      throw new UnauthorizedException(
        'JWT issuer or audience is not configured.',
      );
    }

    if (!this.isNonEmptyString(payload.sub)) {
      throw new UnauthorizedException(
        'Invalid JWT subject.',
      );
    }

    if (!this.isNonEmptyString(payload.sid)) {
      throw new UnauthorizedException(
        'Invalid JWT session ID.',
      );
    }

    if (
      typeof payload.role !== 'string' ||
      !ALLOWED_ROLES.includes(payload.role as CanonicalRole)
    ) {
      throw new UnauthorizedException(
        'Invalid JWT role.',
      );
    }

    if (payload.iss !== expectedIssuer) {
      throw new UnauthorizedException(
        'Invalid JWT issuer.',
      );
    }

    const validAudience =
      payload.aud === expectedAudience ||
      (
        Array.isArray(payload.aud) &&
        payload.aud.includes(expectedAudience)
      );

    if (!validAudience) {
      throw new UnauthorizedException(
        'Invalid JWT audience.',
      );
    }

    if (
      typeof payload.iat !== 'number' ||
      !Number.isFinite(payload.iat)
    ) {
      throw new UnauthorizedException(
        'Invalid JWT issued-at claim.',
      );
    }

    if (
      typeof payload.exp !== 'number' ||
      !Number.isFinite(payload.exp)
    ) {
      throw new UnauthorizedException(
        'Invalid JWT expiration claim.',
      );
    }

    if (
      payload.nbf !== undefined &&
      (
        typeof payload.nbf !== 'number' ||
        !Number.isFinite(payload.nbf)
      )
    ) {
      throw new UnauthorizedException(
        'Invalid JWT not-before claim.',
      );
    }

    const nowSeconds = Math.floor(Date.now() / MS_PER_SECOND);

    if (
      nowSeconds >=
      payload.exp + DEFAULT_CLOCK_TOLERANCE_SECONDS
    ) {
      throw new UnauthorizedException(
        'JWT has expired.',
      );
    }

    if (
      typeof payload.nbf === 'number' &&
      nowSeconds + DEFAULT_CLOCK_TOLERANCE_SECONDS <
      payload.nbf
    ) {
      throw new UnauthorizedException(
        'JWT is not active yet.',
      );
    }

    return {
      sub: payload.sub,
      sid: payload.sid,
      role: payload.role as CanonicalRole,
      iss: payload.iss as string,
      aud: payload.aud as string | string[],
      iat: payload.iat,
      exp: payload.exp,
      ...(typeof payload.nbf === 'number'
        ? { nbf: payload.nbf }
        : {}),
    };
  }

  private decodeJson<T>(encoded: string): T {
    try {
      const decoded = Buffer.from(
        encoded,
        'base64url',
      ).toString('utf8');

      const parsed: unknown = JSON.parse(decoded);

      if (!this.isRecord(parsed)) {
        throw new Error('JWT JSON must be an object.');
      }

      return parsed as T;
    } catch {
      throw new UnauthorizedException(
        'Invalid JWT JSON.',
      );
    }
  }

  private isBase64Url(value: string): boolean {
    return BASE64URL_PATTERN.test(value);
  }

  private isNonEmptyString(
    value: unknown,
  ): value is string {
    return (
      typeof value === 'string' &&
      value.trim().length > 0
    );
  }

  private isRecord(
    value: unknown,
  ): value is Record<string, unknown> {
    return (
      typeof value === 'object' &&
      value !== null &&
      !Array.isArray(value)
    );
  }
}
