
import {
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { AuthenticatedUser } from '../auth/auth.types.js';
import { CasesService } from '../cases/cases.service.js';
import { CatalogService } from '../catalog/catalog.service.js';
import type { ActiveCatalogDto } from '../catalog/dto/catalog-response.dto.js';

import {
  AiAdvisoryResponseDto,
  SendAiPromptDto,
} from './dto/assistant.dto.js';
import { GeminiAiProvider } from './gemini-ai.provider.js';
import { buildDeterministicFallback } from './deterministic-fallback.util.js';

@Injectable()
export class AssistantService {
  private readonly logger = new Logger(AssistantService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly casesService: CasesService,
    private readonly catalogService: CatalogService,
    private readonly geminiProvider: GeminiAiProvider,
  ) { }

  async sendPrompt(
    dto: SendAiPromptDto,
    user: AuthenticatedUser,
  ): Promise<AiAdvisoryResponseDto> {
    // Retrieve the case only when a case ID was supplied.
    // CasesService performs the not-found and estate-scope checks.
    let caseContext: string | undefined;

    if (dto.caseId) {
      const caseRecord = await this.casesService.getCase(
        dto.caseId,
        user,
      );

      caseContext =
        `Case ID: ${caseRecord.caseId}. ` +
        `Current status: ${caseRecord.status}.`;
    }

    // Always ground the advisory in the active catalogue.
    const activeCatalog = await this.catalogService.getActiveCatalog();

    // If a disease was selected, restrict the supplied catalogue
    // to that active disease.
    let advisoryCatalog: ActiveCatalogDto = activeCatalog;

    if (dto.diseaseId) {
      const selectedDisease = activeCatalog.diseases.find(
        (disease) => disease.diseaseId === dto.diseaseId,
      );

      if (!selectedDisease) {
        throw new NotFoundException({
          code: 'catalog.disease_not_found',
          message: 'The requested disease is not in the active catalogue.',
        });
      }

      advisoryCatalog = {
        ...activeCatalog,
        diseases: [selectedDisease],
      };
    }

    // Without an API key, use the deterministic fallback.
    const apiKey = this.configService
      .get<string>('geminiApiKey')
      ?.trim();

    if (!apiKey) {
      return buildDeterministicFallback(
        dto.prompt,
        advisoryCatalog,
        caseContext,
      );
    }

    // If Gemini fails or times out, safely fall back to the catalogue.
    try {
      return await this.geminiProvider.generateAdvisory(
        dto.prompt,
        advisoryCatalog,
        caseContext,
      );
    } catch (error: unknown) {
      this.logger.warn(
        `Gemini unavailable; using deterministic fallback: ${error instanceof Error ? error.message : 'Unknown error'
        }`,
      );

      return buildDeterministicFallback(
        dto.prompt,
        advisoryCatalog,
        caseContext,
      );
    }
  }
}
