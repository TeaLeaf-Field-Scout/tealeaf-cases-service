import { Reflector } from '@nestjs/core';
import { jest } from '@jest/globals';
import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { CatalogController } from './catalog.controller.js';
import { CatalogService } from './catalog.service.js';
import { AuthGuard } from '../auth/auth.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';

describe('CatalogController', () => {
  let controller: CatalogController;

  const mockCatalogService = {
    getActiveCatalog: jest.fn<() => Promise<unknown>>(),
    listDiseases: jest.fn<(query: unknown) => Promise<unknown>>(),
    getDiseaseById: jest.fn<(diseaseId: string) => Promise<unknown>>(),
    listVersions: jest.fn<() => Promise<unknown>>(),

    saveDraft: jest.fn<(...args: unknown[]) => Promise<any>>(),
    publishVersion: jest.fn<(...args: unknown[]) => Promise<any>>(),
    deactivateDisease: jest.fn<(...args: unknown[]) => Promise<any>>(),
  };

  const user = {
    userId: 'expert-001',
    role: 'DISEASE_EXPERT' as const,
    estateIds: [],
  };

  const idempotencyKey = 'test-idempotency-key';

  beforeEach(async () => {
    jest.clearAllMocks();

    const module = await Test.createTestingModule({
      controllers: [CatalogController],
      providers: [
        {
          provide: CatalogService,
          useValue: mockCatalogService,
        },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get(CatalogController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });


  describe('FIELD_WORKER role metadata', () => {
    const reflector = new Reflector();

    it('should allow FIELD_WORKER on getActiveCatalog', () => {
      const roles = reflector.get<string[]>(
        'roles',
        CatalogController.prototype.getActiveCatalog,
      );

      expect(roles).toContain('FIELD_WORKER');
    });

    it('should not allow FIELD_WORKER on listDiseases', () => {
      const roles = reflector.get<string[]>(
        'roles',
        CatalogController.prototype.listDiseases,
      );

      expect(roles).toBeUndefined();
    });

    it('should not allow FIELD_WORKER on getDiseaseById', () => {
      const roles = reflector.get<string[]>(
        'roles',
        CatalogController.prototype.getDiseaseById,
      );

      expect(roles).toBeUndefined();
    });

    it('should not allow FIELD_WORKER on listVersions', () => {
      const roles = reflector.get<string[]>(
        'roles',
        CatalogController.prototype.listVersions,
      );

      expect(roles).toBeUndefined();
    });
  });


  // READ ENDPOINT TESTS

  it('should delegate active catalogue requests to the service', async () => {
    const expected = { activeVersion: {}, diseases: [] };

    mockCatalogService.getActiveCatalog.mockResolvedValue(expected);

    await expect(controller.getActiveCatalog()).resolves.toBe(expected);

    expect(mockCatalogService.getActiveCatalog).toHaveBeenCalledTimes(1);
  });

  it('should delegate disease list requests with query filters', async () => {
    const query = {
      status: 'active' as const,
      search: 'blister',
    };
    const expected = [{ diseaseId: 'DIS-001' }];

    mockCatalogService.listDiseases.mockResolvedValue(expected);

    await expect(controller.listDiseases(query)).resolves.toBe(expected);

    expect(mockCatalogService.listDiseases).toHaveBeenCalledWith(query);
  });

  it('should delegate disease detail requests with the disease ID', async () => {
    const expected = { diseaseId: 'DIS-001' };

    mockCatalogService.getDiseaseById.mockResolvedValue(expected);

    await expect(controller.getDiseaseById('DIS-001')).resolves.toBe(
      expected,
    );

    expect(mockCatalogService.getDiseaseById).toHaveBeenCalledWith('DIS-001');
  });

  it('should delegate catalogue version requests to the service', async () => {
    const expected = [{ versionNumber: 2 }];

    mockCatalogService.listVersions.mockResolvedValue(expected);

    await expect(controller.listVersions()).resolves.toBe(expected);

    expect(mockCatalogService.listVersions).toHaveBeenCalledTimes(1);
  });

  // WRITE ENDPOINT TESTS

  it('should save a catalogue draft', async () => {
    const dto = {
      name: 'Grey blight',
      pathogen: 'Pestalotiopsis',
      category: 'fungal',
      summary: 'Grey blight summary.',
      clinicalFindings: 'Leaf symptoms.',
      treatmentGuidance: 'Approved guidance.',
      symptomIds: ['SYM-001'],
    };

    const responseBody = {
      diseaseId: 'DIS-005',
      targetVersion: 3,
      status: 'Draft',
    };

    mockCatalogService.saveDraft.mockResolvedValue({
      statusCode: 201,
      responseBody,
    });

    await expect(
      controller.saveDraft(dto, user, idempotencyKey),
    ).resolves.toEqual(responseBody);

    expect(mockCatalogService.saveDraft).toHaveBeenCalledWith(
      dto,
      user,
      idempotencyKey,
    );
  });

  it('should publish a catalogue version', async () => {
    const dto = {
      releaseNotes: 'Updated disease catalogue.',
      confirmPinnedUnchanged: true,
      expectedVersion: 2,
    };

    const responseBody = {
      versionNumber: 3,
      status: 'Active',
    };

    mockCatalogService.publishVersion.mockResolvedValue({
      statusCode: 200,
      responseBody,
    });

    await expect(
      controller.publishVersion(dto, user, idempotencyKey),
    ).resolves.toEqual(responseBody);

    expect(mockCatalogService.publishVersion).toHaveBeenCalledWith(
      dto,
      user,
      idempotencyKey,
    );
  });

  it('should deactivate a disease', async () => {
    const dto = {
      reason: 'Disease information is outdated.',
      expectedVersion: 2,
    };

    const responseBody = {
      diseaseId: 'DIS-001',
      status: 'inactive',
      reason: dto.reason,
    };

    mockCatalogService.deactivateDisease.mockResolvedValue({
      statusCode: 200,
      responseBody,
    });

    await expect(
      controller.deactivateDisease(
        'DIS-001',
        dto,
        user,
        idempotencyKey,
      ),
    ).resolves.toEqual(responseBody);

    expect(mockCatalogService.deactivateDisease).toHaveBeenCalledWith(
      'DIS-001',
      dto,
      user,
      idempotencyKey,
    );
  });

  // IDEMPOTENCY HEADER VALIDATION

  it('should reject a missing idempotency key when saving a draft', () => {
    expect(() =>
      controller.saveDraft(
        {} as never,
        user,
        undefined,
      ),
    ).toThrow(BadRequestException);
  });

  it('should reject an empty idempotency key when publishing', () => {
    expect(() =>
      controller.publishVersion(
        {} as never,
        user,
        '   ',
      ),
    ).toThrow(BadRequestException);
  });

  it('should reject an excessively long idempotency key when deactivating', () => {
    expect(() =>
      controller.deactivateDisease(
        'DIS-001',
        {} as never,
        user,
        'a'.repeat(129),
      ),
    ).toThrow(BadRequestException);
  });
});
