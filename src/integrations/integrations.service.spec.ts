import { jest } from '@jest/globals';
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

  function createMockDb(options: {
    processedReturned: unknown[];
    updatedCases?: { id: string; caseId: string }[];
  }) {
    const insertedTables: unknown[] = [];

    const tx = {
      insert: jest.fn((table: unknown) => {
        insertedTables.push(table);
        const returning = jest.fn<() => Promise<unknown[]>>().mockResolvedValue(
          table === schema.processedEvents ? options.processedReturned : [],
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

    const db = {
      transaction: jest.fn(async (callback: (trx: typeof tx) => Promise<unknown>) =>
        callback(tx),
      ),
    };

    return { db, tx, insertedTables };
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
      updatedCases: [{ id: 'case-uuid-014', caseId: 'CASE-000014' }],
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
});
