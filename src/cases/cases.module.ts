
import { Module } from '@nestjs/common';

import { DatabaseModule } from '../infrastructure/database/database.module.js';
import { IntegrationsModule } from '../integrations/integrations.module.js';
import { AuthGuard } from '../auth/auth.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';

import { CasesController } from './cases.controller.js';
import { CasesService } from './cases.service.js';

@Module({
  imports: [
    DatabaseModule,
    IntegrationsModule,
  ],
  controllers: [CasesController],
  providers: [
    CasesService,
    AuthGuard,
    RolesGuard,
  ],
  exports: [CasesService],
})
export class CasesModule { }
