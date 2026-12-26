
import { jest } from '@jest/globals';
import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { CasesController } from './cases.controller.js';
import { CasesService } from './cases.service.js';
import { AuthGuard } from '../auth/auth.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';

describe('CasesController', () => {
  let controller: CasesController;

  const mockUser = {
    userId: 'USER-001',
    role: 'DISEASE_EXPERT' as const,
    estateIds: ['EST-001'],
  };

  const mockRequest = {
    user: mockUser,
  };

  const mockService = {
    getWorkspace: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
    getHistory: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
    getReferral: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
    getCase: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
    linkReferral: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
    recordDiagnosis: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
    closeCase: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module = await Test.createTestingModule({
      controllers: [CasesController],
      providers: [
        {
          provide: CasesService,
          useValue: mockService,
        },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<CasesController>(CasesController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should get the cases workspace', async () => {
    const query = { page: 1, pageSize: 20 };
    mockService.getWorkspace.mockResolvedValue({ cases: [] });

    await controller.getWorkspace(query, mockRequest as never);

    expect(mockService.getWorkspace).toHaveBeenCalledWith(
      query,
      mockUser,
    );
  });

  it('should get case history', async () => {
    mockService.getHistory.mockResolvedValue({ cases: [] });

    await controller.getHistory(mockRequest as never);

    expect(mockService.getHistory).toHaveBeenCalledWith(mockUser);
  });

  it('should get a pending referral', async () => {
    mockService.getReferral.mockResolvedValue({
      referralId: 'REF-014',
    });

    await controller.getReferral('REF-014', mockRequest as never);

    expect(mockService.getReferral).toHaveBeenCalledWith(
      'REF-014',
      mockUser,
    );
  });

  it('should get a case by ID', async () => {
    mockService.getCase.mockResolvedValue({
      caseId: 'CASE-014',
    });

    await controller.getCase('CASE-014', mockRequest as never);

    expect(mockService.getCase).toHaveBeenCalledWith(
      'CASE-014',
      mockUser,
    );
  });

  it('should link a pending referral', async () => {
    const dto = {};
    const key = 'test-idempotency-key';

    mockService.linkReferral.mockResolvedValue({
      caseId: 'CASE-014',
    });

    await controller.linkReferral(
      'REF-014',
      dto,
      key,
      mockRequest as never,
    );

    expect(mockService.linkReferral).toHaveBeenCalledWith(
      'REF-014',
      dto,
      mockUser,
      key,
    );
  });

  it('should record a diagnosis', async () => {
    const dto = {
      diseaseId: 'DIS-001',
      severity: 'High',
      confirmedSymptomIds: ['SYM-001'],
      clinicalFindings: 'Test findings',
      recommendedAction: 'Test action',
      expectedVersion: 1,
    };

    const key = 'test-idempotency-key';

    mockService.recordDiagnosis.mockResolvedValue({
      diagnosisId: 'DIAG-001',
    });

    await controller.recordDiagnosis(
      'CASE-014',
      dto,
      key,
      mockRequest as never,
    );

    expect(mockService.recordDiagnosis).toHaveBeenCalledWith(
      'CASE-014',
      dto,
      mockUser,
      key,
    );
  });

  it('should close a case', async () => {
    const dto = { expectedVersion: 2 };
    const key = 'test-idempotency-key';

    mockService.closeCase.mockResolvedValue({
      status: 'closed',
    });

    await controller.closeCase(
      'CASE-014',
      dto,
      key,
      mockRequest as never,
    );

    expect(mockService.closeCase).toHaveBeenCalledWith(
      'CASE-014',
      dto,
      mockUser,
      key,
    );
  });

  it('should reject an empty idempotency key', async () => {
    await expect(
      controller.linkReferral(
        'REF-014',
        {},
        '',
        mockRequest as never,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('should reject an idempotency key longer than 128 characters', async () => {
    const longKey = 'a'.repeat(129);

    await expect(
      controller.linkReferral(
        'REF-014',
        {},
        longKey,
        mockRequest as never,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('should reject a whitespace-only idempotency key', async () => {
    await expect(
      controller.linkReferral(
        'REF-014',
        {},
        '   ',
        mockRequest as never,
      ),
    ).rejects.toThrow(BadRequestException);
  });
});
