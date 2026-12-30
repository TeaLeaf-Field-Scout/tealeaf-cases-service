import { jest } from '@jest/globals';
import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { DRIZZLE_DB } from '../infrastructure/database/drizzle.provider.js';
import * as schema from '../infrastructure/database/schema.js';
import { IntegrationsService } from './integrations.service.js';

describe('IntegrationsService', () => {
  const referralEvent = {
    eventId: 'evt-ref-001',
    referralId: 'REF-014',
    observationId: 'OBS-014',
    estateId: 'EST-001',
    divisionId: 'DIV-002',
    suspectedDiseaseId: 'DIS-001',
    referredBy: 'USR-003',
    referredAt: '2026-12-26T09:00:00Z',
  };

  const revisionEvent = {
    eventId: 'evt-rev-001',
    observationId: 'OBS-014',
    revisionId: 'rev-uuid-002',
    revisionNumber: 2,
    appliedAt: '2026-12-26T10:00:00Z',
  };

  function createOutboxRow(
    eventId: string,
    createdAt: string,
    payload: Record<string, unknown> = {},
  ) {
    return {
      eventId,
      aggregateType: 'case',
      aggregateId: 'CASE-000001',
      eventType: 'CaseLinked',
      payload,
      status: 'pending',
      createdAt: new Date(createdAt),
      publishedAt: null,
    };
  }

  function createMockDb(options: {
    processedReturned: unknown[];
    updatedCases?: { id: string; caseId: string }[];
    outboxRows?: ReturnType<typeof createOutboxRow>[];
  }) {
    const insertedTables: unknown[] = [];
    const selectedTables: unknown[] = [];

    const tx = {
      insert: jest.fn((table: unknown) => {
        insertedTables.push(table);

        const returning = jest
          .fn<() => Promise<unknown[]>>()
          .mockResolvedValue(
            table === schema.processedEvents
              ? options.processedReturned
              : [],
          );

        const onConflictDoNothing = jest.fn(() => ({ returning }));
        const values = jest.fn(() => ({ onConflictDoNothing }));

        return { values };
      }),

      update: jest.fn(() => {
        const returning = jest
          .fn<() => Promise<{ id: string; caseId: string }[]>>()
          .mockResolvedValue(options.updatedCases ?? []);

        const where = jest.fn(() => ({ returning }));
        const set = jest.fn(() => ({ where }));

        return { set };
      }),
    };

    const outboxQuery: {
      where: ReturnType<typeof jest.fn>;
      orderBy: ReturnType<typeof jest.fn>;
      limit: ReturnType<typeof jest.fn>;
    } = {
      where: jest.fn(),
      orderBy: jest.fn(),
      limit: jest.fn((requestedLimit: number) =>
        Promise.resolve(
          (options.outboxRows ?? []).slice(0, requestedLimit),
        ),
      ),
    };

    outboxQuery.where.mockReturnValue(outboxQuery);
    outboxQuery.orderBy.mockReturnValue(outboxQuery);

    const db = {
      transaction: jest.fn(
        async (callback: (trx: typeof tx) => Promise<unknown>) =>
          callback(tx),
      ),

      select: jest.fn(() => ({
        from: jest.fn((table: unknown) => {
          selectedTables.push(table);
          return outboxQuery;
        }),
      })),
    };

    return {
      db,
      tx,
      insertedTables,
      selectedTables,
      outboxQuery,
    };
  }

  async function buildService(mockDb: unknown) {
    const module = await Test.createTestingModule({
      providers: [
        IntegrationsService,
        { provide: DRIZZLE_DB, useValue: mockDb },
      ],
    }).compile();

    return module.get(IntegrationsService);
  }

  // Existing integration tests

  it('processes a new ReferralCreated event and inserts pending_referrals', async () => {
    const { db, insertedTables } = createMockDb({
      processedReturned: [{ eventId: referralEvent.eventId }],
    });

    const service = await buildService(db);
    const result = await service.handleReferralCreated(referralEvent);

    expect(result).toEqual({
      processed: true,
      duplicate: false,
      message: 'Referral event processed.',
    });

    expect(insertedTables).toEqual([
      schema.processedEvents,
      schema.pendingReferrals,
    ]);
  });

  it('ignores duplicate ReferralCreated event IDs without inserting pending_referrals', async () => {
    const { db, insertedTables } = createMockDb({
      processedReturned: [],
    });

    const service = await buildService(db);
    const result = await service.handleReferralCreated(referralEvent);

    expect(result).toEqual({
      processed: false,
      duplicate: true,
      message: 'Event has already been processed.',
    });

    expect(insertedTables).toEqual([schema.processedEvents]);
  });

  it('updates matching cases and appends timeline events for a newer RevisionApplied event', async () => {
    const { db, insertedTables } = createMockDb({
      processedReturned: [{ eventId: revisionEvent.eventId }],
      updatedCases: [
        { id: 'case-uuid-014', caseId: 'CASE-000014' },
      ],
    });

    const service = await buildService(db);
    const result = await service.handleRevisionApplied(revisionEvent);

    expect(result).toEqual({
      processed: true,
      duplicate: false,
      updatedCases: 1,
      message: 'Revision event processed.',
    });

    expect(insertedTables).toEqual([
      schema.processedEvents,
      schema.caseTimelineEvents,
    ]);
  });

  it('ignores duplicate RevisionApplied event IDs without updating cases', async () => {
    const { db, tx } = createMockDb({
      processedReturned: [],
    });

    const service = await buildService(db);
    const result = await service.handleRevisionApplied(revisionEvent);

    expect(result).toEqual({
      processed: false,
      duplicate: true,
      updatedCases: 0,
      message: 'Event has already been processed.',
    });

    expect(tx.update).not.toHaveBeenCalled();
  });

  // New outbox tests

  it('replays outbox events from the beginning and uses the legacy version fallback', async () => {
    const rows = [
      createOutboxRow(
        'evt-out-001',
        '2026-12-30T10:00:00.000Z',
        {
          aggregateVersion: 2,
          correlationId: 'corr-001',
          caseId: 'CASE-000001',
        },
      ),
      createOutboxRow(
        'evt-out-002',
        '2026-12-30T10:01:00.000Z',
        {
          caseId: 'CASE-000002',
        },
      ),
    ];

    const {
      db,
      outboxQuery,
      selectedTables,
    } = createMockDb({
      processedReturned: [],
      outboxRows: rows,
    });

    const service = await buildService(db);
    const result = await service.pullOutboxEvents();

    expect(result.items).toHaveLength(2);
    expect(result.hasMore).toBe(false);
    expect(result.nextCursor).toBeNull();

    expect(result.items[0]).toMatchObject({
      eventId: 'evt-out-001',
      eventType: 'CaseLinked',
      eventVersion: 1,
      aggregateId: 'CASE-000001',
      aggregateVersion: 2,
      correlationId: 'corr-001',
    });

    expect(result.items[1]).toMatchObject({
      eventId: 'evt-out-002',
      aggregateVersion: 1,
      correlationId: null,
    });

    expect(outboxQuery.limit).toHaveBeenCalledWith(51);
    expect(outboxQuery.where).not.toHaveBeenCalled();
    expect(selectedTables).toEqual([schema.outboxEvents]);
  });

  it('supports hasMore and nextCursor pagination', async () => {
    const rows = [
      createOutboxRow(
        'evt-page-001',
        '2026-12-30T10:00:00.000Z',
        { aggregateVersion: 1 },
      ),
      createOutboxRow(
        'evt-page-002',
        '2026-12-30T10:01:00.000Z',
        { aggregateVersion: 2 },
      ),
      createOutboxRow(
        'evt-page-003',
        '2026-12-30T10:02:00.000Z',
        { aggregateVersion: 3 },
      ),
    ];

    const firstPageMock = createMockDb({
      processedReturned: [],
      outboxRows: rows,
    });

    const firstService = await buildService(firstPageMock.db);
    const firstPage = await firstService.pullOutboxEvents(undefined, 2);

    expect(firstPage.items).toHaveLength(2);
    expect(firstPage.hasMore).toBe(true);
    expect(firstPage.nextCursor).toBeTruthy();

    const decodedCursor = JSON.parse(
      Buffer.from(firstPage.nextCursor!, 'base64url').toString('utf8'),
    ) as { createdAt: string; eventId: string };

    expect(decodedCursor).toEqual({
      createdAt: rows[1].createdAt.toISOString(),
      eventId: rows[1].eventId,
    });

    const secondPageMock = createMockDb({
      processedReturned: [],
      outboxRows: [rows[2]],
    });

    const secondService = await buildService(secondPageMock.db);
    const secondPage = await secondService.pullOutboxEvents(
      firstPage.nextCursor!,
      2,
    );

    expect(secondPageMock.outboxQuery.where).toHaveBeenCalledTimes(1);
    expect(secondPage.items).toHaveLength(1);
    expect(secondPage.items[0].eventId).toBe('evt-page-003');
    expect(secondPage.hasMore).toBe(false);
    expect(secondPage.nextCursor).toBeNull();
  });

  it('rejects a malformed outbox cursor', async () => {
    const { db } = createMockDb({
      processedReturned: [],
    });

    const service = await buildService(db);

    await expect(
      service.pullOutboxEvents('this-is-not-a-valid-cursor'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('caps the requested outbox limit at 100 events', async () => {
    const rows = Array.from(
      { length: 101 },
      (_, index) =>
        createOutboxRow(
          `evt-limit-${index + 1}`,
          new Date(
            Date.UTC(2026, 11, 30, 10, 0, index),
          ).toISOString(),
          { aggregateVersion: 1 },
        ),
    );

    const {
      db,
      outboxQuery,
    } = createMockDb({
      processedReturned: [],
      outboxRows: rows,
    });

    const service = await buildService(db);
    const result = await service.pullOutboxEvents(undefined, 500);

    expect(result.items).toHaveLength(100);
    expect(result.hasMore).toBe(true);
    expect(result.nextCursor).toBeTruthy();
    expect(outboxQuery.limit).toHaveBeenCalledWith(101);
  });
});