
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';

import { AuthGuard } from '../auth/auth.guard.js';

import {
  CurrentUser,
  type AuthenticatedUser,
} from '../auth/auth.types.js';

import {
  Roles,
  RolesGuard,
} from '../auth/roles.guard.js';

import { CatalogService } from './catalog.service.js';

import { CatalogQueryDto } from './dto/catalog-query.dto.js';

import {
  DeactivateDiseaseDto,
  PublishCatalogVersionDto,
  SaveCatalogDraftDto,
} from './dto/catalog-write.dto.js';

@Controller('catalog')
@UseGuards(AuthGuard, RolesGuard)
@Roles(
  'DISEASE_EXPERT',
  'SUPERVISOR',
  'REPORTING_USER',
  'ADMINISTRATOR',
)
export class CatalogController {
  constructor(
    private readonly catalogService: CatalogService,
  ) { }

  // GET /api/v1/catalog/active
  @Get('active')
  @Roles(
    'DISEASE_EXPERT',
    'SUPERVISOR',
    'FIELD_WORKER',
    'REPORTING_USER',
    'ADMINISTRATOR',
  )
  getActiveCatalog() {
    return this.catalogService.getActiveCatalog();
  }

  // GET /api/v1/catalog/diseases
  @Get('diseases')
  listDiseases(
    @Query() query: CatalogQueryDto,
  ) {
    return this.catalogService.listDiseases(query);
  }

  // GET /api/v1/catalog/diseases/:diseaseId
  @Get('diseases/:diseaseId')
  getDiseaseById(
    @Param('diseaseId') diseaseId: string,
  ) {
    return this.catalogService.getDiseaseById(diseaseId);
  }

  // GET /api/v1/catalog/versions
  @Get('versions')
  listVersions() {
    return this.catalogService.listVersions();
  }

  // POST /api/v1/catalog/drafts
  @Post('drafts')
  @HttpCode(HttpStatus.CREATED)
  @Roles('DISEASE_EXPERT')
  saveDraft(
    @Body() dto: SaveCatalogDraftDto,
    @CurrentUser() user: AuthenticatedUser,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    this.validateIdempotencyKey(idempotencyKey);

    return this.catalogService
      .saveDraft(dto, user, idempotencyKey!.trim())
      .then((result) => result.responseBody);
  }

  // POST /api/v1/catalog/versions/publish
  @Post('versions/publish')
  @HttpCode(HttpStatus.OK)
  @Roles('DISEASE_EXPERT')
  publishVersion(
    @Body() dto: PublishCatalogVersionDto,
    @CurrentUser() user: AuthenticatedUser,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    this.validateIdempotencyKey(idempotencyKey);

    return this.catalogService
      .publishVersion(dto, user, idempotencyKey!.trim())
      .then((result) => result.responseBody);
  }

  // POST /api/v1/catalog/diseases/:diseaseId/deactivate
  @Post('diseases/:diseaseId/deactivate')
  @HttpCode(HttpStatus.OK)
  @Roles('DISEASE_EXPERT')
  deactivateDisease(
    @Param('diseaseId') diseaseId: string,
    @Body() dto: DeactivateDiseaseDto,
    @CurrentUser() user: AuthenticatedUser,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    this.validateIdempotencyKey(idempotencyKey);

    return this.catalogService
      .deactivateDisease(
        diseaseId,
        dto,
        user,
        idempotencyKey!.trim(),
      )
      .then((result) => result.responseBody);
  }

  /**
   * Ensures every write request has a valid Idempotency-Key.
   */
  private validateIdempotencyKey(
    idempotencyKey?: string,
  ): void {
    if (
      !idempotencyKey ||
      !idempotencyKey.trim() ||
      idempotencyKey.length > 128
    ) {
      throw new BadRequestException({
        code: 'catalog.idempotency_key_required',
        message: 'A valid Idempotency-Key header is required.',
        details: {},
      });
    }
  }
}
