
import { jest } from '@jest/globals';
import { Test } from '@nestjs/testing';

import { CatalogService } from './catalog.service.js';
import { DRIZZLE_DB } from '../infrastructure/database/drizzle.provider.js';
import * as schema from '../infrastructure/database/schema.js';

describe('CatalogService — write operations', () => {
  let service: CatalogService;

  const expertUser = {
    userId: 'expert-001',
    role: 'DISEASE_EXPERT' as const,
    estateIds: [],
  };

  const activeVersion = {
    id: 'version-uuid-2',
    versionNumber: 2,
    status: 'Active',
    releaseNotes: 'Initial release',
    publishedBy: 'admin',
    publishedAt: new Date(),
    createdAt: new Date(),
  };

  const draftVersion = {
    id: 'version-uuid-3',
    versionNumber: 3,
    status: 'Draft',
    releaseNotes: null,
    publishedBy: null,
    publishedAt: null,
    createdAt: new Date(),
  };

  const activeSymptom = {
    id: 'symptom-uuid-1',
    symptomId: 'SYM-001',
  };

  const newDisease = {
    id: 'disease-uuid-2',
    diseaseId: 'DIS-005',
  };

  const stagedDraft = {
    id: 'draft-uuid-1',
    diseaseUuid: 'disease-uuid-2',
    targetVersion: 3,
    proposedPayload: {
      name: 'New tea disease',
      pathogen: 'Example pathogen',
      category: 'fungal',
      summary: 'Disease summary',
      clinicalFindings: 'Visible leaf symptoms',
      treatmentGuidance: 'Follow approved guidance',
      symptomIds: ['SYM-001'],
    },
    note: 'Initial draft',
    updatedBy: 'expert-001',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  function createMockDatabase() {
    const state = {
      activeVersion,
      draftVersion,
      matchingSymptoms: [activeSymptom],
      newDisease,

      existingDraft: undefined as
        | { id: string }
        | undefined,

      existingDisease: {
        id: 'disease-uuid-1',
        diseaseId: 'DIS-001',
        status: 'active',
        catalogVersion: 2,
      },

      drafts: [stagedDraft],

      selectScenario: 'saveDraft' as
        | 'saveDraft'
        | 'deactivate'
        | 'publish',

      insertedValues: [] as unknown[],
      updatedValues: [] as unknown[],

      writeTargets: [] as {
        operation: string;
        table: unknown;
      }[],
    };

    const query = (result: unknown[] = []) => {
      const promise = Promise.resolve(result);

      const builder: Record<string, jest.Mock> = {};

      for (const method of [
        'from',
        'where',
        'orderBy',
        'limit',
        'set',
        'values',
        'returning',
        'onConflictDoNothing',
      ]) {
        builder[method] = jest.fn(() => promise);
      }

      builder.limit = jest.fn(() =>
        Promise.resolve(result),
      );

      return Object.assign(promise, builder);
    };

    const tx = {
      execute: jest.fn(async () => undefined),

      select: jest.fn(() => query([])),

      insert: jest.fn((table: unknown) => {
        state.writeTargets.push({
          operation: 'insert',
          table,
        });

        const result = {
          from: jest.fn(),

          values: jest.fn((values: unknown) => {
            state.insertedValues.push(values);
            return result;
          }),

          onConflictDoNothing: jest.fn(() => result),

          returning: jest.fn(() =>
            Promise.resolve([state.newDisease]),
          ),
        };

        return result;
      }),

      update: jest.fn((table: unknown) => {
        state.writeTargets.push({
          operation: 'update',
          table,
        });

        const result = {
          set: jest.fn((values: unknown) => {
            state.updatedValues.push(values);
            return result;
          }),

          where: jest.fn(() =>
            Promise.resolve([]),
          ),
        };

        return result;
      }),

      delete: jest.fn((table: unknown) => {
        state.writeTargets.push({
          operation: 'delete',
          table,
        });

        return {
          where: jest.fn(() =>
            Promise.resolve([]),
          ),
        };
      }),
    };

    let selectCount = 0;

    tx.select.mockImplementation(() => {
      selectCount += 1;

      // First query: existing idempotency key.
      if (selectCount === 1) {
        return query([]);
      }

      // Second query: active catalogue version.
      if (selectCount === 2) {
        return query([state.activeVersion]);
      }

      // Third query:
      // - Save draft: active symptoms.
      // - Deactivate: existing disease.
      // - Publish: draft catalogue version.
      if (selectCount === 3) {
        if (state.selectScenario === 'deactivate') {
          return query([state.existingDisease]);
        }

        if (state.selectScenario === 'publish') {
          return query([state.draftVersion]);
        }

        return query(state.matchingSymptoms);
      }

      // Fourth query:
      // - Save draft: existing disease draft.
      // - Publish: staged catalogue changes.
      if (selectCount === 4) {
        if (state.selectScenario === 'publish') {
          return query(state.drafts);
        }

        return query(
          state.existingDraft
            ? [state.existingDraft]
            : [],
        );
      }

      // Fifth query: symptoms selected by a staged draft.
      if (
        state.selectScenario === 'publish' &&
        selectCount === 5
      ) {
        return query(state.matchingSymptoms);
      }

      return query([]);
    });

    return {
      state,
      tx,

      transaction: jest.fn(
        async (
          callback: (transaction: typeof tx) => Promise<unknown>,
        ) => callback(tx),
      ),
    };
  }

  let mockDb: ReturnType<typeof createMockDatabase>;

  beforeEach(async () => {
    mockDb = createMockDatabase();

    const module = await Test.createTestingModule({
      providers: [
        CatalogService,
        {
          provide: DRIZZLE_DB,
          useValue: mockDb,
        },
      ],
    }).compile();

    service = module.get(CatalogService);
  });

  // TEST 1: SAVE A NEW DISEASE DRAFT

  it('should save a new disease draft', async () => {
    const dto = {
      name: 'New tea disease',
      pathogen: 'Example pathogen',
      category: 'fungal',
      summary: 'Disease summary',
      clinicalFindings: 'Visible leaf symptoms',
      treatmentGuidance: 'Follow approved guidance',
      symptomIds: ['SYM-001'],
      note: 'Initial draft',
    };

    const result = await service.saveDraft(
      dto,
      expertUser,
      'test-save-draft-001',
    );

    expect(result.statusCode).toBe(201);

    expect(result.responseBody).toEqual({
      diseaseId: 'DIS-005',
      targetVersion: 3,
      status: 'Draft',
    });

    expect(mockDb.transaction).toHaveBeenCalledTimes(1);
    expect(mockDb.tx.execute).toHaveBeenCalledTimes(1);

    expect(mockDb.state.insertedValues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          diseaseUuid: 'disease-uuid-2',
          targetVersion: 3,
          updatedBy: 'expert-001',
        }),
      ]),
    );

    expect(mockDb.tx.insert).toHaveBeenCalled();
  });

  // TEST 2: DEACTIVATE AN ACTIVE DISEASE

  it('should deactivate an active disease', async () => {
    mockDb.state.selectScenario = 'deactivate';

    const dto = {
      reason: 'Incorrect disease information',
    };

    const result = await service.deactivateDisease(
      'DIS-001',
      dto,
      expertUser,
      'test-deactivate-001',
    );

    expect(result.statusCode).toBe(200);

    expect(result.responseBody).toEqual({
      diseaseId: 'DIS-001',
      status: 'inactive',
      reason: 'Incorrect disease information',
    });

    expect(mockDb.tx.update).toHaveBeenCalled();

    expect(mockDb.state.updatedValues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          status: 'inactive',
        }),
      ]),
    );
  });

  // TEST 3: PUBLISH A CATALOGUE VERSION

  it('should publish a catalogue version without modifying historical diagnoses', async () => {
    mockDb.state.selectScenario = 'publish';

    const dto = {
      releaseNotes: 'Added a new tea disease',
      confirmPinnedUnchanged: true,
      expectedVersion: 2,
    };

    const result = await service.publishVersion(
      dto,
      expertUser,
      'test-publish-version-001',
    );

    // Verify the publication response.
    expect(result.statusCode).toBe(200);

    expect(result.responseBody).toEqual(
      expect.objectContaining({
        versionNumber: 3,
        status: 'Active',
        diseaseCount: 1,
        publishedAt: expect.any(Date),
      }),
    );

    // Verify the old catalogue version becomes Published.
    expect(mockDb.state.updatedValues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          status: 'Published',
        }),
      ]),
    );

    // Verify the new catalogue version becomes Active.
    expect(mockDb.state.updatedValues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          status: 'Active',
          releaseNotes: 'Added a new tea disease',
          publishedBy: 'expert-001',
        }),
      ]),
    );

    // Verify the disease is activated in version 3.
    expect(mockDb.state.updatedValues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          status: 'active',
          catalogVersion: 3,
          name: 'New tea disease',
        }),
      ]),
    );

    // Verify unchanged active diseases are carried forward.
    expect(mockDb.state.updatedValues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          catalogVersion: 3,
        }),
      ]),
    );

    // Verify the publication event is recorded in the outbox.
    expect(mockDb.state.insertedValues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          aggregateType: 'catalog_version',
          aggregateId: '3',
          eventType: 'CatalogVersionPublished',
        }),
      ]),
    );

    // Verify no write operation targets historical diagnoses.
    const diagnosisWrites =
      mockDb.state.writeTargets.filter(
        (write) => write.table === schema.diagnoses,
      );

    expect(diagnosisWrites).toHaveLength(0);

    // Verify the database transaction was used.
    expect(mockDb.transaction).toHaveBeenCalledTimes(1);
    expect(mockDb.tx.execute).toHaveBeenCalledTimes(1);
  });
});
