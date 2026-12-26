
import {
  Body,
  Controller,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';

import { AuthGuard } from '../auth/auth.guard.js';
import { Roles, RolesGuard } from '../auth/roles.guard.js';
import type {
  AuthenticatedUser,
  RequestWithUser,
} from '../auth/auth.types.js';

import { AssistantService } from './assistant.service.js';
import { SendAiPromptDto } from './dto/assistant.dto.js';

@Controller('assistant')
@UseGuards(AuthGuard, RolesGuard)
@Roles('DISEASE_EXPERT')
export class AssistantController {
  constructor(
    private readonly assistantService: AssistantService,
  ) { }

  @Post('prompt')
  sendPrompt(
    @Body() dto: SendAiPromptDto,
    @Req() request: RequestWithUser,
  ) {
    return this.assistantService.sendPrompt(
      dto,
      request.user as AuthenticatedUser,
    );
  }
}
