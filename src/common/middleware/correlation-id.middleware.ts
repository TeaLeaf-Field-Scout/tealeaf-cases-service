import { randomUUID } from 'node:crypto';
import { Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

export const CORRELATION_ID_HEADER = 'x-correlation-id';

const MAX_CORRELATION_ID_LENGTH = 64;
const CORRELATION_ID_PATTERN = /^[a-zA-Z0-9._-]+$/;

export interface RequestWithCorrelationId extends Request {
  correlationId?: string;
}

/** Validates that a caller-supplied correlation ID is bounded and safe for structured logging. */
export function isValidCorrelationId(value: string): boolean {
  return (
    value.length > 0 &&
    value.length <= MAX_CORRELATION_ID_LENGTH &&
    CORRELATION_ID_PATTERN.test(value)
  );
}

/** Attaches a validated correlation ID to every request and echoes it on the response header. */
@Injectable()
export class CorrelationIdMiddleware implements NestMiddleware {
  use(
    req: RequestWithCorrelationId,
    res: Response,
    next: NextFunction,
  ): void {
    const incomingId = req.header(CORRELATION_ID_HEADER)?.trim();
    const correlationId =
      incomingId && isValidCorrelationId(incomingId)
        ? incomingId
        : randomUUID();

    req.correlationId = correlationId;
    res.setHeader(CORRELATION_ID_HEADER, correlationId);
    next();
  }
}
