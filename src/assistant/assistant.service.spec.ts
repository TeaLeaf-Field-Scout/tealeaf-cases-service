
import { describe, expect, it, jest, beforeEach } from '@jest/globals';
import {
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { AuthenticatedUser } from '../auth/auth.types.js';
import type { ActiveCatalogDto } from '../catalog/dto/catalog-response.dto.js';
import { CasesService } from '../cases/cases.service.js';
import { CatalogService } from '../catalog/catalog.service.js';

import { AssistantService } from './assistant.service.js';
import { GeminiAiProvider } from './gemini-ai.provider.js';


const activeCatalog: ActiveCatalogDto = {
  activeVersion: {
    versionNumber: 2,
    status: 'published',
    releaseNotes: null,
    publishedBy: 'test-user',
    publishedAt: new Date('2026-12-01T00:00:00.000Z'),
    createdAt: new Date('2026-12-01T00:00:00.000Z'),
  },
  diseases: [
    {
      diseaseId: 'DIS-001',
      name: 'Blister blight',
      pathogen: 'Exobasidium vexans',
      category: 'Fungal',
      status: 'active',
      catalogVersion: 2,
      summary: 'A fungal disease affecting tea leaves.',
      symptoms: [
        {
          symptomId: 'SYM-001',
          name: 'Translucent spots',
          plantPart: 'Leaf',
          description: 'Small translucent spots on young leaves.',
          progressionStage: 'Early',
        },
      ],
    },
  ],
};

const expertUser: AuthenticatedUser = {
  userId: 'USER-001',
  role: 'DISEASE_EXPERT',
  estateIds: ['EST-001', 'EST-002'],
};

describe('AssistantService', () => {
  let service: AssistantService;

  let configService: {
    get: jest.Mock<(key: string) => string | undefined>;
  };

  let casesService: {
    getCase: jest.Mock<
      (caseId: string, user: AuthenticatedUser) => Promise<{
        caseId: string;
        status: string;
        estateId: string;
      }>
    >;
  };

  let catalogService: {
    getActiveCatalog: jest.Mock<
      () => Promise<ActiveCatalogDto>
    >;
  };

  let geminiProvider: {
    generateAdvisory: jest.Mock<
      (
        prompt: string,
        catalog: ActiveCatalogDto,
        caseContext?: string,
      ) => Promise<{
        answer: string;
        citations: string[];
        degraded: false;
      }>
    >;
  };

  beforeEach(() => {
    configService = {
      get: jest.fn<(key: string) => string | undefined>(),
    };

    casesService = {
      getCase: jest.fn<
        (caseId: string, user: AuthenticatedUser) => Promise<{
          caseId: string;
          status: string;
          estateId: string;
        }>
      >(),
    };

    catalogService = {
      getActiveCatalog: jest.fn<() => Promise<ActiveCatalogDto>>(),
    };

    geminiProvider = {
      generateAdvisory: jest.fn<
        (
          prompt: string,
          catalog: ActiveCatalogDto,
          caseContext?: string,
        ) => Promise<{
          answer: string;
          citations: string[];
          degraded: false;
        }>
      >(),
    };

    catalogService.getActiveCatalog.mockResolvedValue(activeCatalog);

    service = new AssistantService(
      configService as unknown as ConfigService,
      casesService as unknown as CasesService,
      catalogService as unknown as CatalogService,
      geminiProvider as unknown as GeminiAiProvider,
    );
  });

  it('returns 404 when the requested case does not exist', async () => {
    casesService.getCase.mockRejectedValue(
      new NotFoundException({
        code: 'cases.case_not_found',
        message: 'Case was not found.',
      }),
    );

    await expect(
      service.sendPrompt(
        { prompt: 'What disease could this be?', caseId: 'CASE-999' },
        expertUser,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(catalogService.getActiveCatalog).not.toHaveBeenCalled();
    expect(geminiProvider.generateAdvisory).not.toHaveBeenCalled();
  });

  it('returns 403 when the requested case is outside estate scope', async () => {
    casesService.getCase.mockRejectedValue(
      new ForbiddenException({
        code: 'auth.forbidden_scope',
        message: 'You do not have permission to access this estate.',
      }),
    );

    await expect(
      service.sendPrompt(
        { prompt: 'What disease could this be?', caseId: 'CASE-003' },
        expertUser,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(catalogService.getActiveCatalog).not.toHaveBeenCalled();
    expect(geminiProvider.generateAdvisory).not.toHaveBeenCalled();
  });

  it('returns the Gemini advisory when Gemini succeeds', async () => {
    configService.get.mockReturnValue('test-api-key');

    geminiProvider.generateAdvisory.mockResolvedValue({
      answer: 'Blister blight may be relevant. DIS-001 SYM-001.',
      citations: ['DIS-001', 'SYM-001'],
      degraded: false,
    });

    const result = await service.sendPrompt(
      { prompt: 'I can see translucent spots on leaves.' },
      expertUser,
    );

    expect(result.degraded).toBe(false);
    expect(result.citations).toContain('DIS-001');
    expect(geminiProvider.generateAdvisory).toHaveBeenCalledTimes(1);
  });

  it('uses deterministic fallback when the API key is missing', async () => {
    configService.get.mockReturnValue(undefined);

    const result = await service.sendPrompt(
      { prompt: 'I can see small translucent spots on young leaves.' },
      expertUser,
    );

    expect(result.degraded).toBe(true);
    expect(result.answer).toContain('Blister blight');
    expect(result.citations).toContain('DIS-001');
    expect(geminiProvider.generateAdvisory).not.toHaveBeenCalled();
  });

  it('uses deterministic fallback when Gemini throws an error', async () => {
    configService.get.mockReturnValue('test-api-key');

    geminiProvider.generateAdvisory.mockRejectedValue(
      new Error('Gemini unavailable'),
    );

    const result = await service.sendPrompt(
      { prompt: 'I can see small translucent spots on young leaves.' },
      expertUser,
    );

    expect(result.degraded).toBe(true);
    expect(result.answer).toContain('Blister blight');
    expect(result.citations).toContain('DIS-001');
  });

  it('checks the case before generating an advisory', async () => {
    configService.get.mockReturnValue('test-api-key');

    casesService.getCase.mockResolvedValue({
      caseId: 'CASE-001',
      status: 'awaiting_diagnosis',
      estateId: 'EST-001',
    });

    geminiProvider.generateAdvisory.mockResolvedValue({
      answer: 'Preliminary advisory. DIS-001.',
      citations: ['DIS-001'],
      degraded: false,
    });

    await service.sendPrompt(
      {
        prompt: 'Please review this case.',
        caseId: 'CASE-001',
      },
      expertUser,
    );

    expect(casesService.getCase).toHaveBeenCalledWith(
      'CASE-001',
      expertUser,
    );

    expect(geminiProvider.generateAdvisory).toHaveBeenCalledTimes(1);
  });

  it('does not call any database write methods', async () => {
    configService.get.mockReturnValue(undefined);

    const result = await service.sendPrompt(
      { prompt: 'I can see translucent spots on leaves.' },
      expertUser,
    );

    expect(result.degraded).toBe(true);

    // Only the read-only catalogue and case retrieval methods
    // are exposed to this service.
    expect(catalogService.getActiveCatalog).toHaveBeenCalledTimes(1);
    expect(casesService.getCase).not.toHaveBeenCalled();
  });

  it('rejects a disease that is not in the active catalogue', async () => {
    await expect(
      service.sendPrompt(
        {
          prompt: 'Explain this disease.',
          diseaseId: 'DIS-999',
        },
        expertUser,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(geminiProvider.generateAdvisory).not.toHaveBeenCalled();
  });
});
