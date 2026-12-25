import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  CORRELATION_ID_HEADER,
  isValidCorrelationId,
  type RequestWithCorrelationId,
} from '../middleware/correlation-id.middleware.js';

const DEFAULT_ERROR_CODES: Readonly<Record<number, string>> = {
  [HttpStatus.BAD_REQUEST]: 'VALIDATION_ERROR',
  [HttpStatus.UNAUTHORIZED]: 'UNAUTHORIZED',
  [HttpStatus.FORBIDDEN]: 'FORBIDDEN',
  [HttpStatus.NOT_FOUND]: 'NOT_FOUND',
  [HttpStatus.CONFLICT]: 'CONFLICT',
  [HttpStatus.UNPROCESSABLE_ENTITY]: 'UNPROCESSABLE_ENTITY',
  [HttpStatus.TOO_MANY_REQUESTS]: 'RATE_LIMITED',
  [HttpStatus.SERVICE_UNAVAILABLE]: 'SERVICE_UNAVAILABLE',
};

const INTERNAL_ERROR_CODE = 'INTERNAL_SERVER_ERROR';
const INTERNAL_ERROR_MESSAGE = 'Internal server error';
const VALIDATION_ERROR_MESSAGE = 'Request validation failed';
const DEFAULT_CLIENT_ERROR_MESSAGE = 'Request failed';
const FALLBACK_HTTP_CODE = 'HTTP_ERROR';

interface ErrorEnvelope {
  readonly code: string;
  readonly message: string;
  readonly correlationId: string | null;
  readonly details: Record<string, unknown>;
}

/**
 * Normalizes every thrown exception into the shared team error envelope
 * `{ code, message, correlationId, details }` while suppressing internal
 * stack traces and database details on 500 responses.
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const request = context.getRequest<RequestWithCorrelationId>();
    const response = context.getResponse<Response>();

    const isHttpException = exception instanceof HttpException;
    const status = isHttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;

    const headerId = request.header(CORRELATION_ID_HEADER)?.trim();
    const correlationId =
      request.correlationId ??
      (headerId && isValidCorrelationId(headerId) ? headerId : null);

    const isUnhandledInternal =
      !isHttpException || status === HttpStatus.INTERNAL_SERVER_ERROR;

    if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(
        `Server error (${status}). Correlation ID: ${correlationId ?? 'unknown'}`,
        exception instanceof Error ? exception.stack : undefined,
      );
    }

    const exceptionResponse = isHttpException ? exception.getResponse() : null;
    const payload =
      typeof exceptionResponse === 'object' && exceptionResponse !== null
        ? (exceptionResponse as Record<string, unknown>)
        : {};

    const code = isUnhandledInternal
      ? INTERNAL_ERROR_CODE
      : typeof payload.code === 'string'
        ? payload.code
        : this.getErrorCode(status);

    const message = isUnhandledInternal
      ? INTERNAL_ERROR_MESSAGE
      : typeof payload.message === 'string'
        ? payload.message
        : Array.isArray(payload.message)
          ? VALIDATION_ERROR_MESSAGE
          : typeof exceptionResponse === 'string'
            ? exceptionResponse
            : DEFAULT_CLIENT_ERROR_MESSAGE;

    const details: Record<string, unknown> = {};

    if (!isUnhandledInternal) {
      if (
        typeof payload.details === 'object' &&
        payload.details !== null &&
        !Array.isArray(payload.details)
      ) {
        Object.assign(details, payload.details);
      }

      if (Array.isArray(payload.message)) {
        details.validationErrors = payload.message;
      }
    }

    const envelope: ErrorEnvelope = {
      code,
      message,
      correlationId,
      details,
    };

    if (correlationId) {
      response.setHeader(CORRELATION_ID_HEADER, correlationId);
    }

    response.status(status).json(envelope);
  }

  private getErrorCode(status: number): string {
    return DEFAULT_ERROR_CODES[status] ?? FALLBACK_HTTP_CODE;
  }
}
