
import { jest } from '@jest/globals';
import {
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { CasesService } from './cases.service.js';
import { DRIZZLE_DB } from '../infrastructure/database/drizzle.provider.js';
import { CaptureClientService } from '../integrations/capture-client.service.js';
import * as schema from '../infrastructure/database/schema.js';

describe('CasesService', () => {
  let service: CasesService;

  const expertUser = {
    userId: 'expert-001',
    role: 'DISEASE_EXPERT' as const,
    estateIds: ['EST-001'],
  };

  const caseRecord = {
    id: 'case-uuid-001',
    caseId: 'CASE-000001',
    referralId: 'REF-001',
    observationId: 'OBS-001',
    estateId: 'EST-001',
    divisionId: 'DIV-001',
    status: 'diagnosed',
    version: 1,
    suspectedDiseaseId: 'DIS-001',
    latestRevisionId: null,
    latestRevisionNumber: null,
    closedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const awaitingCase = {
    ...caseRecord,
    status: 'awaiting_diagnosis',
  };

  const referral = {
    id: 'referral-uuid-001',
    referralId: 'REF-001',
    observationId: 'OBS-001',
    estateId: 'EST-001',
    divisionId: 'DIV-001',
    suspectedDiseaseId: 'DIS-001',
    linkStatus: 'pending_case_link',
    linkedCaseId: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const disease = {
    id: 'disease-uuid-001',
    diseaseId: 'DIS-001',
    name: 'Blister blight',
    status: 'active',
    catalogVersion: 2,
  };

  const diagnosis = {
    id: 'diagnosis-uuid-001',
    diagnosisId: 'DIAG-000001',
    caseUuid: caseRecord.id,
    confirmedDiseaseUuid: disease.id,
    catalogVersionPinned: 2,
    severity: 'Medium',
    confirmedSymptomIds: ['SYM-001'],
    clinicalFindings: 'Visible symptoms',
    recommendedAction: 'Follow approved guidance',
    recordedBy: expertUser.userId,
    diagnosedAt: new Date(),
  };

  const activeVersion = {
    id: 'version-uuid-002',
    versionNumber: 2,
    status: 'published',
  };

  const updatedClosedCase = {
    ...caseRecord,
    status: 'closed',
    version: 2,
    closedAt: new Date(),
  };

  const mockCaptureClient = {
    getObservationEvidence: jest.fn<
      (observationId: string) => Promise<{
        availability: 'available';
        revisions: {
          revisionId: string;
          revisionNumber: number;
          appliedAt: string;
        }[];
        imageIds: string[];
      }>
    >().mockResolvedValue({
      availability: 'available',
      revisions: [
        {
          revisionId: 'REV-001',
          revisionNumber: 1,
          appliedAt: '2026-12-26T10:00:00.000Z',
        },
      ],
      imageIds: ['IMG-001', 'IMG-002'],
    }),
  };

  function createMockDatabase(
    selectResults: unknown[][] = [],
  ) {
    const state = {
      insertedValues: [] as {
        table: unknown;
        values: unknown;
      }[],

      updatedValues: [] as {
        table: unknown;
        values: unknown;
      }[],

      writeTargets: [] as {
        operation: string;
        table: unknown;
      }[],

      selectResults: [...selectResults],
    };

    function query(
      result: unknown[] = [],
    ): Promise<unknown[]> & {
      from: jest.Mock;
      innerJoin: jest.Mock;
      leftJoin: jest.Mock;
      where: jest.Mock;
      orderBy: jest.Mock;
      limit: jest.Mock;
      for: jest.Mock;
    } {
      const promise = Promise.resolve(result);

      return Object.assign(promise, {
        from: jest.fn(() => query(result)),
        innerJoin: jest.fn(() => query(result)),
        leftJoin: jest.fn(() => query(result)),
        where: jest.fn(() => query(result)),
        orderBy: jest.fn(() => query(result)),
        limit: jest.fn(() => query(result)),
        for: jest.fn(() => query(result)),
      });
    }
    const select = jest.fn(() => {
      return query(state.selectResults.shift() ?? []);
    });

    const tx = {
      execute: jest.fn(async () => undefined),

      select,

      insert: jest.fn((table: unknown) => {
        state.writeTargets.push({
          operation: 'insert',
          table,
        });

        return {
          values: jest.fn((values: unknown) => {
            state.insertedValues.push({
              table,
              values,
            });

            const returningRows =
              table === schema.cases
                ? [caseRecord]
                : table === schema.diagnoses
                  ? [diagnosis]
                  : [];

            const promise = Promise.resolve([]);

            return Object.assign(promise, {
              returning: jest.fn(() =>
                Promise.resolve(returningRows),
              ),
            });
          }),
        };
      }),

      update: jest.fn((table: unknown) => {
        state.writeTargets.push({
          operation: 'update',
          table,
        });

        return {
          set: jest.fn((values: unknown) => {
            state.updatedValues.push({
              table,
              values,
            });

            const promise = Promise.resolve([]);

            return Object.assign(promise, {
              where: jest.fn(() => promise),
              returning: jest.fn(() =>
                Promise.resolve(
                  table === schema.cases
                    ? [updatedClosedCase]
                    : [],
                ),
              ),
            });
          }),
        };
      }),

      delete: jest.fn((table: unknown) => {
        state.writeTargets.push({
          operation: 'delete',
          table,
        });

        const promise = Promise.resolve([]);

        return {
          where: jest.fn(() => promise),
        };
      }),
    };

    return {
      state,
      tx,
      select,

      transaction: jest.fn(
        async (
          callback: (transaction: typeof tx) => Promise<unknown>,
        ) => callback(tx),
      ),
    };
  }

  let mockDb: ReturnType<typeof createMockDatabase>;

  async function createService(
    selectResults: unknown[][] = [],
  ) {
    mockDb = createMockDatabase(selectResults);

    const module = await Test.createTestingModule({
      providers: [
        CasesService,
        {
          provide: DRIZZLE_DB,
          useValue: mockDb,
        },
        {
          provide: CaptureClientService,
          useValue: mockCaptureClient,
        },
      ],
    }).compile();

    service = module.get(CasesService);
  }

  beforeEach(async () => {
    jest.clearAllMocks();
    await createService();
  });

  // TEST 1: ESTATE SCOPE ON READ

  it('should reject access to a case outside the user estate scope', async () => {
    await createService([
      [
        {
          ...caseRecord,
          estateId: 'EST-003',
        },
      ],
    ]);

    await expect(
      service.getCase('CASE-000001', expertUser),
    ).rejects.toThrow(ForbiddenException);
  });

  // TEST 2: ESTATE SCOPE ON WRITE

  it('should reject linking a referral outside the user estate scope', async () => {
    await createService([
      [],
      [
        {
          ...referral,
          estateId: 'EST-003',
        },
      ],
    ]);

    await expect(
      service.linkReferral(
        'REF-001',
        {},
        expertUser,
        'test-link-scope-001',
      ),
    ).rejects.toThrow(ForbiddenException);

    expect(mockDb.tx.insert).not.toHaveBeenCalled();
  });

  // TEST 3: LINK A PENDING REFERRAL

  it('should create a case and record a CaseLinked outbox event', async () => {
    await createService([
      [],
      [referral],
    ]);

    const result = await service.linkReferral(
      'REF-001',
      {},
      expertUser,
      'test-link-001',
    );

    expect(result).toEqual(
      expect.objectContaining({
        message: 'Referral linked successfully.',
      }),
    );

    expect(mockDb.transaction).toHaveBeenCalledTimes(1);
    expect(mockDb.tx.execute).toHaveBeenCalledTimes(1);

    expect(mockDb.state.insertedValues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          table: schema.cases,
          values: expect.objectContaining({
            status: 'awaiting_diagnosis',
            referralId: 'REF-001',
          }),
        }),

        expect.objectContaining({
          table: schema.outboxEvents,
          values: expect.objectContaining({
            eventType: 'CaseLinked',
          }),
        }),

        expect.objectContaining({
          table: schema.caseTimelineEvents,
          values: expect.objectContaining({
            eventType: 'referral_linked',
          }),
        }),
      ]),
    );
  });

  // TEST 4: REJECT ALREADY LINKED REFERRAL

  it('should reject an already linked referral', async () => {
    await createService([
      [],
      [
        {
          ...referral,
          linkStatus: 'linked',
        },
      ],
    ]);

    await expect(
      service.linkReferral(
        'REF-001',
        {},
        expertUser,
        'test-link-002',
      ),
    ).rejects.toThrow(ConflictException);
  });

  // TEST 5: RECORD DIAGNOSIS

  it('should record diagnosis and pin the active catalogue version', async () => {
    await createService([
      [],
      [awaitingCase],
      [],
      [disease],
      [activeVersion],
    ]);

    const dto = {
      diseaseId: 'DIS-001',
      severity: 'Medium' as const,
      confirmedSymptomIds: ['SYM-001'],
      clinicalFindings: 'Visible symptoms',
      recommendedAction: 'Follow approved guidance',
      expectedVersion: 1,
    };

    const result = await service.recordDiagnosis(
      'CASE-000001',
      dto,
      expertUser,
      'test-diagnosis-001',
    );

    expect(result).toEqual(
      expect.objectContaining({
        message: 'Diagnosis recorded successfully.',
        catalogVersionPinned: 2,
      }),
    );

    expect(mockDb.state.insertedValues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          table: schema.diagnoses,
          values: expect.objectContaining({
            catalogVersionPinned: 2,
            confirmedDiseaseUuid: disease.id,
            recordedBy: expertUser.userId,
          }),
        }),

        expect.objectContaining({
          table: schema.outboxEvents,
          values: expect.objectContaining({
            eventType: 'DiagnosisConfirmed',
          }),
        }),
      ]),
    );
  });

  // TEST 6: REJECT INACTIVE DISEASE

  it('should reject diagnosis using an inactive disease', async () => {
    await createService([
      [],
      [awaitingCase],
      [],
      [
        {
          ...disease,
          status: 'inactive',
        },
      ],
    ]);

    const dto = {
      diseaseId: 'DIS-001',
      severity: 'Medium' as const,
      confirmedSymptomIds: ['SYM-001'],
      clinicalFindings: 'Visible symptoms',
      recommendedAction: 'Follow approved guidance',
      expectedVersion: 1,
    };

    await expect(
      service.recordDiagnosis(
        'CASE-000001',
        dto,
        expertUser,
        'test-diagnosis-002',
      ),
    ).rejects.toThrow(ConflictException);
  });

  // TEST 7: REJECT STALE CASE VERSION

  it('should reject diagnosis when expectedVersion is outdated', async () => {
    await createService([
      [],
      [
        {
          ...awaitingCase,
          version: 2,
        },
      ],
    ]);

    const dto = {
      diseaseId: 'DIS-001',
      severity: 'Medium' as const,
      confirmedSymptomIds: ['SYM-001'],
      clinicalFindings: 'Visible symptoms',
      recommendedAction: 'Follow approved guidance',
      expectedVersion: 1,
    };

    await expect(
      service.recordDiagnosis(
        'CASE-000001',
        dto,
        expertUser,
        'test-diagnosis-003',
      ),
    ).rejects.toThrow(ConflictException);
  });

  // TEST 8: REJECT DUPLICATE DIAGNOSIS

  it('should reject a case that already has a diagnosis', async () => {
    await createService([
      [],
      [awaitingCase],
      [diagnosis],
    ]);

    const dto = {
      diseaseId: 'DIS-001',
      severity: 'Medium' as const,
      confirmedSymptomIds: ['SYM-001'],
      clinicalFindings: 'Visible symptoms',
      recommendedAction: 'Follow approved guidance',
      expectedVersion: 1,
    };

    await expect(
      service.recordDiagnosis(
        'CASE-000001',
        dto,
        expertUser,
        'test-diagnosis-004',
      ),
    ).rejects.toThrow(ConflictException);
  });

  // TEST 9: CLOSE A DIAGNOSED CASE

  it('should close a diagnosed case and record a CaseClosed event', async () => {
    await createService([
      [],
      [caseRecord],
    ]);

    const result = await service.closeCase(
      'CASE-000001',
      {
        expectedVersion: 1,
      },
      expertUser,
      'test-close-001',
    );

    expect(result).toEqual(
      expect.objectContaining({
        message: 'Case closed successfully.',
      }),
    );

    expect(mockDb.transaction).toHaveBeenCalledTimes(1);
    expect(mockDb.tx.execute).toHaveBeenCalledTimes(1);

    expect(mockDb.state.updatedValues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          table: schema.cases,
          values: expect.objectContaining({
            status: 'closed',
            version: 2,
          }),
        }),
      ]),
    );

    expect(mockDb.state.insertedValues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          table: schema.caseTimelineEvents,
          values: expect.objectContaining({
            eventType: 'case_closed',
          }),
        }),

        expect.objectContaining({
          table: schema.outboxEvents,
          values: expect.objectContaining({
            eventType: 'CaseClosed',
          }),
        }),
      ]),
    );
  });

  // TEST 10: REJECT CLOSING A CASE THAT IS NOT DIAGNOSED

  it('should reject closing a case that is awaiting diagnosis', async () => {
    await createService([
      [],
      [awaitingCase],
    ]);

    await expect(
      service.closeCase(
        'CASE-000001',
        {
          expectedVersion: 1,
        },
        expertUser,
        'test-close-002',
      ),
    ).rejects.toThrow(ConflictException);

    expect(mockDb.tx.update).not.toHaveBeenCalled();
  });

  // TEST 11: REJECT CLOSING WITH AN OUTDATED VERSION

  it('should reject closing a case with an outdated expectedVersion', async () => {
    await createService([
      [],
      [
        {
          ...caseRecord,
          version: 2,
        },
      ],
    ]);

    await expect(
      service.closeCase(
        'CASE-000001',
        {
          expectedVersion: 1,
        },
        expertUser,
        'test-close-003',
      ),
    ).rejects.toThrow(ConflictException);

    expect(mockDb.tx.update).not.toHaveBeenCalled();
  });

  // TEST 12: GET CASE EVIDENCE

  it('should retrieve evidence from the Capture service for an accessible case', async () => {
    await createService([
      [caseRecord],
    ]);

    const result = await service.getCaseEvidence(
      'CASE-000001',
      expertUser,
    );

    expect(mockCaptureClient.getObservationEvidence)
      .toHaveBeenCalledWith('OBS-001');

    expect(result).toEqual({
      caseId: 'CASE-000001',
      observationId: 'OBS-001',
      availability: 'available',
      revisions: [
        {
          revisionId: 'REV-001',
          revisionNumber: 1,
          appliedAt: '2026-12-26T10:00:00.000Z',
        },
      ],
      imageIds: ['IMG-001', 'IMG-002'],
    });
  });
});
