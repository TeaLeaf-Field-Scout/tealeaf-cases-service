import {
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';

import {
  ServiceUnavailableException,
} from '@nestjs/common';

import { Test, TestingModule } from '@nestjs/testing';

import { sql } from 'drizzle-orm';

import { HealthController } from './health.controller.js';

import { DRIZZLE_DB } from '../database/drizzle.provider.js';

describe('HealthController', () => {
  let controller: HealthController;

  const mockDatabase = {
    execute: jest.fn<(query: unknown) => Promise<unknown>>(),
  };

  beforeEach(async () => {
    mockDatabase.execute.mockReset();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        {
          provide: DRIZZLE_DB,
          useValue: mockDatabase,
        },
      ],
    }).compile();

    controller = module.get<HealthController>(HealthController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should return liveness status', () => {
    expect(controller.checkLiveness()).toEqual({
      status: 'ok',
      message: 'Application is running',
    });
  });

  it('should return readiness status when database is connected', async () => {
    mockDatabase.execute.mockResolvedValueOnce({ rows: [{ '?column?': 1 }] });

    await expect(controller.checkReadiness()).resolves.toEqual({
      status: 'ok',
      database: 'connected',
    });

    expect(mockDatabase.execute).toHaveBeenCalledWith(sql`SELECT 1`);
  });

  it('should throw 503 when database is disconnected', async () => {
    mockDatabase.execute.mockRejectedValueOnce(
      new Error('Database connection failed'),
    );

    await expect(controller.checkReadiness()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});

