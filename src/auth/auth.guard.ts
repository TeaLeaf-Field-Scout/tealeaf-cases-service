import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import {
  AUTH_ERROR_CODES,
  type RequestWithUser,
  type UserRole,
} from './auth.types.js';

const AUTH_MODE_CONFIG_KEY = 'authMode';
const NODE_ENV_CONFIG_KEY = 'nodeEnv';
const AUTH_MODE_DEV_HEADERS = 'dev_headers';
const AUTH_MODE_JWT = 'jwt';
const PRODUCTION_ENV = 'production';
const HEADER_DEV_USER_ID = 'X-Dev-User-Id';
const HEADER_DEV_ROLE = 'X-Dev-Role';
const HEADER_DEV_ESTATES = 'X-Dev-Estates';
const HEADER_AUTHORIZATION = 'Authorization';
const ESTATE_LIST_SEPARATOR = ',';
const BEARER_TOKEN_PATTERN = /^Bearer\s+\S+$/i;

const USER_ROLES: readonly UserRole[] = [
  'ADMINISTRATOR',
  'FIELD_WORKER',
  'SUPERVISOR',
  'DISEASE_EXPERT',
  'REPORTING_USER',
];

/** Type guard verifying that a header value matches an approved TeaLeaf role. */
function isUserRole(value: string): value is UserRole {
  return USER_ROLES.includes(value as UserRole);
}

/**
 * Authenticates incoming requests according to the configured auth mode.
 * Fails closed when credentials are missing, malformed, or unverified.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const authMode = this.configService.getOrThrow<string>(AUTH_MODE_CONFIG_KEY);
    const nodeEnv = this.configService.getOrThrow<string>(NODE_ENV_CONFIG_KEY);
    const request = context.switchToHttp().getRequest<RequestWithUser>();

    if (authMode === AUTH_MODE_DEV_HEADERS) {
      return this.authenticateDevHeaders(request, nodeEnv);
    }

    if (authMode === AUTH_MODE_JWT) {
      return this.authenticateJwt(request);
    }

    throw new UnauthorizedException({
      code: AUTH_ERROR_CODES.TOKEN_INVALID,
      message: 'Unsupported authentication mode.',
      details: {},
    });
  }

  private authenticateDevHeaders(
    request: RequestWithUser,
    nodeEnv: string,
  ): boolean {
    if (nodeEnv.toLowerCase() === PRODUCTION_ENV) {
      throw new UnauthorizedException({
        code: AUTH_ERROR_CODES.DEV_HEADERS_DISABLED,
        message: 'Development header authentication is disabled in production.',
        details: {},
      });
    }

    const userId = request.header(HEADER_DEV_USER_ID)?.trim();
    const role = request.header(HEADER_DEV_ROLE)?.trim();
    const estatesHeader = request.header(HEADER_DEV_ESTATES);

    const estateIds = estatesHeader
      ?.split(ESTATE_LIST_SEPARATOR)
      .map((estateId) => estateId.trim())
      .filter(Boolean);

    if (
      !userId ||
      !role ||
      !isUserRole(role) ||
      !estateIds ||
      estateIds.length === 0
    ) {
      throw new UnauthorizedException({
        code: AUTH_ERROR_CODES.TOKEN_MISSING,
        message: 'Required development authentication headers are missing or invalid.',
        details: {},
      });
    }

    request.user = {
      userId,
      role,
      estateIds: [...new Set(estateIds)],
    };

    return true;
  }

  private authenticateJwt(request: RequestWithUser): boolean {
    const authorization = request.header(HEADER_AUTHORIZATION);

    if (!authorization || !BEARER_TOKEN_PATTERN.test(authorization)) {
      throw new UnauthorizedException({
        code: AUTH_ERROR_CODES.TOKEN_MISSING,
        message: 'A valid Bearer token is required.',
        details: {},
      });
    }

    // Fail closed until RS256 JWKS verification is integrated with Identity.
    throw new UnauthorizedException({
      code: AUTH_ERROR_CODES.TOKEN_INVALID,
      message: 'JWT verification is not yet configured.',
      details: {},
    });
  }
}
