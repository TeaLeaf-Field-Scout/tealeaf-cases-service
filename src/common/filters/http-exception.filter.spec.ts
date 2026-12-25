import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';

import {
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';

import type { Request, Response } from 'express';

import { HttpExceptionFilter } from './http-exception.filter.js';

describe('HttpExceptionFilter', () => {
  let filter: HttpExceptionFilter;

  let response: {
    setHeader: jest.Mock;
    status: jest.Mock;
    json: jest.Mock;
  };

  let request: Request & {
    correlationId?: string;
  };

  let host: ArgumentsHost;

  beforeEach(() => {
    filter = new HttpExceptionFilter();

    response = {
      setHeader: jest.fn(),
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };

    request = {
      correlationId: 'test-correlation-123',
      header: jest.fn().mockReturnValue('test-correlation-123'),
    } as unknown as Request & {
      correlationId?: string;
    };

    host = {
      switchToHttp: () => ({
        getRequest: () => request,
        getResponse: () => response as unknown as Response,
      }),
    } as unknown as ArgumentsHost;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should return a structured HTTP exception envelope', () => {
    const exception = new HttpException(
      {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request',
        details: { field: 'name' },
      },
      HttpStatus.BAD_REQUEST,
    );

    filter.catch(exception, host);

    expect(response.status).toHaveBeenCalledWith(400);

    expect(response.json).toHaveBeenCalledWith({
      code: 'VALIDATION_ERROR',
      message: 'Invalid request',
      correlationId: 'test-correlation-123',
      details: { field: 'name' },
    });
  });

  it('should propagate the correlation ID in the response header', () => {
    const exception = new HttpException(
      'Forbidden',
      HttpStatus.FORBIDDEN,
    );

    filter.catch(exception, host);

    expect(response.setHeader).toHaveBeenCalledWith(
      'x-correlation-id',
      'test-correlation-123',
    );
  });

  it('should hide raw error details and stack traces for server errors', () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => { });

    const exception = new Error(
      'Raw SQL error: sensitive database details',
    );

    filter.catch(exception, host);

    expect(response.status).toHaveBeenCalledWith(500);

    expect(response.json).toHaveBeenCalledWith({
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Internal server error',
      correlationId: 'test-correlation-123',
      details: {},
    });

    const responseBody = JSON.stringify(
      response.json.mock.calls[0]?.[0],
    );

    expect(responseBody).not.toContain('Raw SQL error');
    expect(responseBody).not.toContain(exception.stack);
  });
});