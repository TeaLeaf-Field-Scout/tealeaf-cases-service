
import { Module } from '@nestjs/common';

import { DatabaseModule } from '../infrastructure/database/database.module.js';
import { InternalServiceGuard } from './internal-service.guard.js';
import { IntegrationsController } from './integrations.controller.js';
import { IntegrationsService } from './integrations.service.js';
import { CaptureClientService } from './capture-client.service.js';

@Module({
  imports: [DatabaseModule],
  controllers: [IntegrationsController],
  providers: [
    IntegrationsService,
    InternalServiceGuard,
    CaptureClientService,
  ],
  exports: [CaptureClientService],
})
export class IntegrationsModule { }
