
import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';

import { InternalServiceGuard } from './internal-service.guard.js';
import { IntegrationsService } from './integrations.service.js';
import {
  ReferralCreatedEventDto,
  RevisionAppliedEventDto,
} from './dto/integration-events.dto.js';

@Controller('integrations/events')
@UseGuards(InternalServiceGuard)
export class IntegrationsController {
  constructor(private readonly integrationsService: IntegrationsService) { }

  @Post('referral-created')
  @HttpCode(HttpStatus.OK)
  handleReferralCreated(@Body() dto: ReferralCreatedEventDto) {
    return this.integrationsService.handleReferralCreated(dto);
  }

  @Post('revision-applied')
  @HttpCode(HttpStatus.OK)
  handleRevisionApplied(@Body() dto: RevisionAppliedEventDto) {
    return this.integrationsService.handleRevisionApplied(dto);
  }
}
