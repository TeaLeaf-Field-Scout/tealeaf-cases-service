import { describe, expect, it, jest } from '@jest/globals';
import type { NextFunction, Response } from 'express';
import {
  CORRELATION_ID_HEADER,
  CorrelationIdMiddleware,
  isValidCorrelationId,
  type RequestWithCorrelationId,
} from './correlation-id.middleware.js';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function createMockRequest(headerValue?: string): RequestWithCorrelationId {
  return {
    header: jest.fn(() => headerValue),
  } as unknown as RequestWithCorrelationId;
}

function createMockResponse(): Response {
  return {
    setHeader: jest.fn(),
  } as unknown as Response;
}

describe('CorrelationIdMiddleware', () => {
  const middleware = new CorrelationIdMiddleware();

  it('preserves a valid incoming correlation ID', () => {
    const req = createMockRequest('req-abc_123.45');
    const res = createMockResponse();
    const next = jest.fn() as unknown as NextFunction;

    middleware.use(req, res, next);

    expect(req.correlationId).toBe('req-abc_123.45');
    expect(res.setHeader).toHaveBeenCalledWith(
      CORRELATION_ID_HEADER,
      'req-abc_123.45',
    );
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('generates a UUID when header is missing', () => {
    const req = createMockRequest(undefined);
    const res = createMockResponse();
    const next = jest.fn() as unknown as NextFunction;

    middleware.use(req, res, next);

    expect(req.correlationId).toMatch(UUID_PATTERN);
    expect(res.setHeader).toHaveBeenCalledWith(
      CORRELATION_ID_HEADER,
      req.correlationId ?? '',
    );
  });

  it('replaces invalid or excessively long correlation IDs with a fresh UUID', () => {
    const oversized = 'a'.repeat(100);
    const injected = 'req-123\nFAKE LOG ENTRY';

    for (const badHeader of [oversized, injected, 'has spaces', 'bad$char']) {
      const req = createMockRequest(badHeader);
      const res = createMockResponse();
      const next = jest.fn() as unknown as NextFunction;

      middleware.use(req, res, next);

      expect(req.correlationId).toMatch(UUID_PATTERN);
      expect(req.correlationId).not.toBe(badHeader);
    }
  });

  it('validates correlation ID format boundaries directly', () => {
    expect(isValidCorrelationId('a'.repeat(64))).toBe(true);
    expect(isValidCorrelationId('a'.repeat(65))).toBe(false);
    expect(isValidCorrelationId('')).toBe(false);
  });
});
