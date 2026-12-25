
import {
  Controller,
  Get,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';

import { AuthGuard } from '../auth/auth.guard.js';
import {
  Roles,
  RolesGuard,
} from '../auth/roles.guard.js';

import { CatalogService } from './catalog.service.js';
import { CatalogQueryDto } from './dto/catalog-query.dto.js';

@Controller('catalog')
@UseGuards(AuthGuard, RolesGuard)
@Roles(
  'DISEASE_EXPERT',
  'SUPERVISOR',
  'FIELD_WORKER',
  'REPORTING_USER',
  'ADMINISTRATOR',
)
export class CatalogController {
  constructor(
    private readonly catalogService: CatalogService,
  ) { }

  /**
   * Returns the active catalogue and its diseases.
   */
  @Get('active')
  getActiveCatalog() {
    return this.catalogService.getActiveCatalog();
  }

  /**
   * Lists diseases with optional status and search filters.
   */
  @Get('diseases')
  listDiseases(@Query() query: CatalogQueryDto) {
    return this.catalogService.listDiseases(query);
  }

  /**
   * Returns detailed information for one disease.
   */
  @Get('diseases/:diseaseId')
  getDiseaseById(
    @Param('diseaseId') diseaseId: string,
  ) {
    return this.catalogService.getDiseaseById(diseaseId);
  }

  /**
   * Returns catalogue version history.
   */
  @Get('versions')
  listVersions() {
    return this.catalogService.listVersions();
  }
}
