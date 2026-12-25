import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';

import { ConflictException } from '@nestjs/common';

import {
  executeIdempotent,
} from './idempotency.util.js';

import type { Parameters } from 'typescript';

describe('executeIdempotent', () => {
  let tx: Parameters<typeof executeIdempotent>[0];

  let executeMock: ReturnType<typeof jest.fn>;
  let selectMock: ReturnType<typeof jest.fn>;
  let limitMock: ReturnType<typeof jest.fn>;
  let deleteWhereMock: ReturnType<typeof jest.fn>;
  let insertValuesMock: ReturnType<typeof jest.fn>;

  const options = {
    key: 'test-key-001',
    operation: 'cases.create',
    actorId: 'USR-005',
    requestHash: 'abc123',
  };

  const result = {
    statusCode: 201,
    responseBody: {
      caseId: 'CASE-000001',
    },
  };

  const existingRecord = {
    idempotencyKey: 'test-key-001',
    operation: 'cases.create',
    actorId: 'USR-005',
    requestHash: 'abc123',
    responseStatus: 201,
    responseBody: { caseId: 'CASE-000001' },
    createdAt: new Date(),
    expiresAt: new Date(Date.now() + 60_000),
  };

  beforeEach(() => {
    executeMock = jest.fn().mockResolvedValue(undefined);

    limitMock = jest.fn().mockResolvedValue([]);

    const whereMock = jest.fn().mockReturnValue({
      limit: limitMock,
    });

    const fromMock = jest.fn().mockReturnValue({
      where: whereMock,
    });

    selectMock = jest.fn().mockReturnValue({
      from: fromMock,
    });

    deleteWhereMock = jest.fn().mockResolvedValue(undefined);

    const deleteMock = jest.fn().mockReturnValue({
      where: deleteWhereMock,
    });

    insertValuesMock = jest.fn().mockResolvedValue(undefined);

    const insertMock = jest.fn().mockReturnValue({
      values: insertValuesMock,
    });

    tx = {
      execute: executeMock,
      select: selectMock,
      delete: deleteMock,
      insert: insertMock,
    } as unknown as Parameters<typeof executeIdempotent>[0];
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should execute a new request and save its response', async () => {
    const handler = jest.fn(async () => result);

    const response = await executeIdempotent(
      tx,
      options,
      handler,
    );

    expect(handler).toHaveBeenCalledTimes(1);
    expect(response).toEqual(result);

    expect(insertValuesMock).toHaveBeenCalledWith(
      expect.objectContaining({
        idempotencyKey: options.key,
        operation: options.operation,
        actorId: options.actorId,
        requestHash: options.requestHash,
        responseStatus: 201,
      }),
    );
  });

  it('should return the cached response for the same request', async () => {
    limitMock.mockResolvedValue([existingRecord]);

    const handler = jest.fn(async () => result);

    const response = await executeIdempotent(
      tx,
      options,
      handler,
    );

    expect(response).toEqual({
      statusCode: 201,
      responseBody: { caseId: 'CASE-000001' },
    });

    expect(handler).not.toHaveBeenCalled();
    expect(insertValuesMock).not.toHaveBeenCalled();
  });

  it('should reject reuse with a different request hash', async () => {
    limitMock.mockResolvedValue([existingRecord]);

    const handler = jest.fn(async () => result);

    await expect(
      executeIdempotent(
        tx,
        { ...options, requestHash: 'different-hash' },
        handler,
      ),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(handler).not.toHaveBeenCalled();
  });

  it('should reject reuse with a different operation', async () => {
    limitMock.mockResolvedValue([existingRecord]);

    await expect(
      executeIdempotent(
        tx,
        { ...options, operation: 'cases.update' },
        jest.fn(async () => result),
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('should reject reuse by a different actor', async () => {
    limitMock.mockResolvedValue([existingRecord]);

    await expect(
      executeIdempotent(
        tx,
        { ...options, actorId: 'USR-006' },
        jest.fn(async () => result),
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('should delete an expired record and execute the request again', async () => {
    limitMock.mockResolvedValue([
      {
        ...existingRecord,
        expiresAt: new Date(Date.now() - 60_000),
      },
    ]);

    const handler = jest.fn(async () => result);

    const response = await executeIdempotent(
      tx,
      options,
      handler,
    );

    expect(deleteWhereMock).toHaveBeenCalled();
    expect(handler).toHaveBeenCalledTimes(1);
    expect(insertValuesMock).toHaveBeenCalled();
    expect(response).toEqual(result);
  });

  it('should acquire the advisory lock before checking the key', async () => {
    await executeIdempotent(
      tx,
      options,
      jest.fn(async () => result),
    );

    expect(executeMock).toHaveBeenCalledTimes(1);

    expect(
      executeMock.mock.invocationCallOrder[0],
    ).toBeLessThan(
      selectMock.mock.invocationCallOrder[0],
    );
  });

  it('should not save an idempotency record when the handler fails', async () => {
    const handler = jest.fn(async () => {
      throw new Error('Operation failed');
    });

    await expect(
      executeIdempotent(tx, options, handler),
    ).rejects.toThrow('Operation failed');

    expect(insertValuesMock).not.toHaveBeenCalled();
  });
});