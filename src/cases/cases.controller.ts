
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';

import { CasesService } from './cases.service.js';
import { CasesQueryDto } from './dto/cases-query.dto.js';
import {
  CloseCaseDto,
  LinkReferralDto,
  RecordDiagnosisDto,
} from './dto/cases-write.dto.js';

import { AuthGuard } from '../auth/auth.guard.js';
import { RolesGuard, Roles } from '../auth/roles.guard.js';

import type {
  AuthenticatedUser,
  RequestWithUser,
} from '../auth/auth.types.js';

@Controller('cases')
@UseGuards(AuthGuard, RolesGuard)
@Roles(
  'DISEASE_EXPERT',
  'SUPERVISOR',
  'FIELD_WORKER',
  'REPORTING_USER',
  'ADMINISTRATOR',
)
export class CasesController {
  constructor(
    private readonly casesService: CasesService,
  ) { }

  // GET 1: Cases workspace
  @Get()
  getWorkspace(
    @Query() query: CasesQueryDto,
    @Req() request: RequestWithUser,
  ) {
    return this.casesService.getWorkspace(
      query,
      request.user as AuthenticatedUser,
    );
  }

  // GET 2: Case history
  @Get('history')
  getHistory(
    @Req() request: RequestWithUser,
  ) {
    return this.casesService.getHistory(
      request.user as AuthenticatedUser,
    );
  }

  // GET 3: Pending referral details
  @Get('referrals/:referralId')
  getReferral(
    @Param('referralId') referralId: string,
    @Req() request: RequestWithUser,
  ) {
    return this.casesService.getReferral(
      referralId,
      request.user as AuthenticatedUser,
    );
  }

  // GET 4: Single case details
  @Get(':caseId')
  getCase(
    @Param('caseId') caseId: string,
    @Req() request: RequestWithUser,
  ) {
    return this.casesService.getCase(
      caseId,
      request.user as AuthenticatedUser,
    );
  }

  // GET 5: Case evidence from Capture service
  @Get(':caseId/evidence')
  getCaseEvidence(
    @Param('caseId') caseId: string,
    @Req() request: RequestWithUser,
  ) {
    return this.casesService.getCaseEvidence(
      caseId,
      request.user as AuthenticatedUser,
    );
  }

  // POST 1: Link pending referral
  @Post('referrals/:referralId/link')
  @Roles('DISEASE_EXPERT')
  async linkReferral(
    @Param('referralId') referralId: string,
    @Body() dto: LinkReferralDto,
    @Headers('idempotency-key')
    idempotencyKey: string | undefined,
    @Req() request: RequestWithUser,
  ) {
    this.validateIdempotencyKey(idempotencyKey);

    return this.casesService.linkReferral(
      referralId,
      dto,
      request.user as AuthenticatedUser,
      idempotencyKey!.trim(),
    );
  }

  // POST 2: Record diagnosis
  @Post(':caseId/diagnose')
  @Roles('DISEASE_EXPERT')
  async recordDiagnosis(
    @Param('caseId') caseId: string,
    @Body() dto: RecordDiagnosisDto,
    @Headers('idempotency-key')
    idempotencyKey: string | undefined,
    @Req() request: RequestWithUser,
  ) {
    this.validateIdempotencyKey(idempotencyKey);

    return this.casesService.recordDiagnosis(
      caseId,
      dto,
      request.user as AuthenticatedUser,
      idempotencyKey!.trim(),
    );
  }

  // POST 7: Close case
  @Post(':caseId/close')
  @Roles('DISEASE_EXPERT')
  async closeCase(
    @Param('caseId') caseId: string,
    @Body() dto: CloseCaseDto,
    @Headers('idempotency-key')
    idempotencyKey: string | undefined,
    @Req() request: RequestWithUser,
  ) {
    this.validateIdempotencyKey(idempotencyKey);

    return this.casesService.closeCase(
      caseId,
      dto,
      request.user as AuthenticatedUser,
      idempotencyKey!.trim(),
    );
  }

  private validateIdempotencyKey(
    key: string | undefined,
  ): void {
    if (!key?.trim() || key.length > 128) {
      throw new BadRequestException({
        code: 'cases.invalid_idempotency_key',
        message: 'A valid Idempotency-Key header is required.',
      });
    }
  }
}
