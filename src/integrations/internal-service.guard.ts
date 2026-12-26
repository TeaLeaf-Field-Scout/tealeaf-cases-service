
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';

@Injectable()
export class InternalServiceGuard implements CanActivate {
  constructor(private readonly configService: ConfigService) { }

  canActivate(context: ExecutionContext): boolean {
    const expectedToken = this.configService.get<string>(
      'internalServiceToken',
    );

    const request = context.switchToHttp().getRequest<Request>();
    const suppliedToken = request.headers['x-service-token'];

    // Fail closed if the Cases credential has not been configured.
    if (
      !expectedToken ||
      typeof suppliedToken !== 'string' ||
      suppliedToken.length === 0
    ) {
      throw new UnauthorizedException();
    }

    // Hash both values to produce fixed-length buffers before comparison.
    const expectedHash = createHash('sha256')
      .update(expectedToken)
      .digest();

    const suppliedHash = createHash('sha256')
      .update(suppliedToken)
      .digest();

    if (!timingSafeEqual(expectedHash, suppliedHash)) {
      throw new UnauthorizedException();
    }

    return true;
  }
}
