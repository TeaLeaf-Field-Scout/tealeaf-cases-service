
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { AuthGuard } from '../auth/auth.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { CasesModule } from '../cases/cases.module.js';
import { CatalogModule } from '../catalog/catalog.module.js';

import { AssistantController } from './assistant.controller.js';
import { AssistantService } from './assistant.service.js';
import { GeminiAiProvider } from './gemini-ai.provider.js';

@Module({
  imports: [
    ConfigModule,
    CasesModule,
    CatalogModule,
  ],
  controllers: [AssistantController],
  providers: [
    AssistantService,
    GeminiAiProvider,
    AuthGuard,
    RolesGuard,
  ],
})
export class AssistantModule { }
