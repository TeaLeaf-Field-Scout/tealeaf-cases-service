
import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Get,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';

import { InternalServiceGuard } from './internal-service.guard.js';
import { IntegrationsService } from './integrations.service.js';
import {
  ReferralCreatedEventDto,
  RevisionAppliedEventDto,
} from './dto/integration-events.dto.js';

/**
 * Internal cross-service integration endpoints protected by InternalServiceGuard.
 * Exposes idempotent inbound event consumers and read-only transactional outbox polling.
 */
@Controller('integrations')
@UseGuards(InternalServiceGuard)
export class IntegrationsController {
  constructor(private readonly integrationsService: IntegrationsService) { }

  @Post('events/referral-created')
  @HttpCode(HttpStatus.OK)
  handleReferralCreated(@Body() dto: ReferralCreatedEventDto) {
    return this.integrationsService.handleReferralCreated(dto);
  }

  @Post('events/revision-applied')
  @HttpCode(HttpStatus.OK)
  handleRevisionApplied(@Body() dto: RevisionAppliedEventDto) {
    return this.integrationsService.handleRevisionApplied(dto);
  }

  @Get('outbox')
  pullOutbox(
    @Query('after') after?: string,
    @Query('limit') limit?: string,
  ) {
    return this.integrationsService.pullOutboxEvents(
      after,
      limit === undefined ? undefined : Number(limit),
    );
  }
}
