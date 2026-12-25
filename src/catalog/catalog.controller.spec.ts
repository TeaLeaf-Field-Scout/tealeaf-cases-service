
import { jest } from '@jest/globals';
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
  };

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

    expect(mockCatalogService.getDiseaseById).toHaveBeenCalledWith(
      'DIS-001',
    );
  });

  it('should delegate catalogue version requests to the service', async () => {
    const expected = [{ versionNumber: 2 }];

    mockCatalogService.listVersions.mockResolvedValue(expected);

    await expect(controller.listVersions()).resolves.toBe(expected);

    expect(mockCatalogService.listVersions).toHaveBeenCalledTimes(1);
  });
});
