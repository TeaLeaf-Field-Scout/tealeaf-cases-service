
import { jest } from '@jest/globals';
import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { CatalogService } from './catalog.service.js';
import { DRIZZLE_DB } from '../infrastructure/database/drizzle.provider.js';

describe('CatalogService', () => {
  let service: CatalogService;

  const mockDb = {
    select: jest.fn<() => ReturnType<typeof createQuery>>(),
  };

  const disease = {
    id: 'disease-uuid-1',
    diseaseId: 'DIS-001',
    name: 'Blister blight',
    pathogen: 'Exobasidium vexans',
    category: 'fungal',
    status: 'active',
    catalogVersion: 2,
    summary: 'A tea disease.',
    clinicalFindings: 'Lesions on leaves.',
    treatmentGuidance: 'Follow approved guidance.',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const symptom = {
    id: 'symptom-uuid-1',
    symptomId: 'SYM-001',
    name: 'Leaf lesions',
    plantPart: 'leaf',
    description: 'Visible leaf lesions.',
    progressionStage: 'early',
    status: 'active',
    createdAt: new Date(),
  };

  const version = {
    id: 'version-uuid-1',
    versionNumber: 2,
    status: 'Active',
    releaseNotes: 'Initial release.',
    publishedBy: 'admin',
    publishedAt: new Date(),
    createdAt: new Date(),
  };

  /**
   * Creates a mock Drizzle query supporting both
   * directly awaited queries and queries using limit().
   */
  function createQuery(result: unknown[]) {
    const query = Object.assign(Promise.resolve(result), {
      from: jest.fn(),
      where: jest.fn(),
      orderBy: jest.fn(),
      limit: jest.fn<() => Promise<unknown[]>>(),
      leftJoin: jest.fn(),
    });

    query.from.mockReturnValue(query);
    query.where.mockReturnValue(query);
    query.orderBy.mockReturnValue(query);
    query.limit.mockResolvedValue(result);
    query.leftJoin.mockReturnValue(query);

    return query;
  }

  beforeEach(async () => {
    jest.clearAllMocks();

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

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should return 404 when no active catalogue version exists', async () => {
    mockDb.select.mockReturnValue(createQuery([]));

    await expect(service.getActiveCatalog()).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('should return the active version, diseases and symptoms', async () => {
    const versionQuery = createQuery([version]);
    const diseaseQuery = createQuery([{ disease, symptom }]);

    mockDb.select
      .mockReturnValueOnce(versionQuery)
      .mockReturnValueOnce(diseaseQuery);

    const result = await service.getActiveCatalog();

    expect(result.activeVersion.versionNumber).toBe(2);
    expect(result.diseases).toHaveLength(1);
    expect(result.diseases[0].diseaseId).toBe('DIS-001');
    expect(result.diseases[0].symptoms[0].symptomId).toBe('SYM-001');
  });

  it('should list diseases with status and search filters', async () => {
    const query = createQuery([{ disease, symptom }]);

    mockDb.select.mockReturnValue(query);

    const result = await service.listDiseases({
      status: 'active',
      search: 'blister',
    });

    expect(result).toHaveLength(1);
    expect(result[0].name).toBe('Blister blight');
    expect(query.where).toHaveBeenCalled();
  });

  it('should return disease details and its latest staged draft', async () => {
    const draft = {
      id: 'draft-uuid-1',
      diseaseUuid: disease.id,
      targetVersion: 3,
      proposedPayload: {
        name: 'Updated blister blight',
      },
      note: 'Review update.',
      updatedBy: 'expert-1',
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const diseaseQuery = createQuery([disease]);
    const summaryQuery = createQuery([{ disease, symptom }]);
    const draftQuery = createQuery([draft]);

    mockDb.select
      .mockReturnValueOnce(diseaseQuery)
      .mockReturnValueOnce(summaryQuery)
      .mockReturnValueOnce(draftQuery);

    const result = await service.getDiseaseById('DIS-001');

    expect(result.diseaseId).toBe('DIS-001');
    expect(result.clinicalFindings).toBe('Lesions on leaves.');
    expect(result.symptoms).toHaveLength(1);
    expect(result.stagedDraft?.targetVersion).toBe(3);
    expect(result.stagedDraft?.proposedPayload).toEqual({
      name: 'Updated blister blight',
    });
  });

  it('should return 404 when the requested disease does not exist', async () => {
    mockDb.select.mockReturnValue(createQuery([]));

    await expect(
      service.getDiseaseById('DIS-999'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('should return catalogue versions in descending order', async () => {
    const olderVersion = {
      ...version,
      id: 'version-uuid-1',
      versionNumber: 1,
    };

    const newerVersion = {
      ...version,
      id: 'version-uuid-2',
      versionNumber: 2,
    };

    mockDb.select.mockReturnValue(
      createQuery([newerVersion, olderVersion]),
    );

    const result = await service.listVersions();

    expect(result).toHaveLength(2);
    expect(result[0].versionNumber).toBe(2);
    expect(result[1].versionNumber).toBe(1);
  });
});
