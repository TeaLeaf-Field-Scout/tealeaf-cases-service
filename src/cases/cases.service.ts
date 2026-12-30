
import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  and,
  desc,
  eq,
  ilike,
  inArray,
  or,
  sql,
} from 'drizzle-orm';

import { createHash } from 'node:crypto';

import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import * as schema from '../infrastructure/database/schema.js';
import { DRIZZLE_DB } from '../infrastructure/database/drizzle.provider.js';

import type { AuthenticatedUser } from '../auth/auth.types.js';
import { assertEstateInScope } from '../auth/estate-scope.util.js';

import { CasesQueryDto } from './dto/cases-query.dto.js';

import {
  CloseCaseDto,
  LinkReferralDto,
  RecordDiagnosisDto,
} from './dto/cases-write.dto.js';

import { executeIdempotent } from '../common/utils/idempotency.util.js';

import { CaptureClientService } from '../integrations/capture-client.service.js';

const ACTIVE_CATALOG_STATUSES = ['Active', 'Published', 'published'] as const;

@Injectable()
export class CasesService {
  constructor(
    @Inject(DRIZZLE_DB)
    private readonly db: NodePgDatabase<typeof schema>,
    private readonly captureClient: CaptureClientService,
  ) { }

  // GET 1: Cases workspace
  async getWorkspace(
    query: CasesQueryDto,
    user: AuthenticatedUser,
  ) {
    if (user.estateIds.length === 0) {
      return {
        cases: [],
        pendingReferrals: [],
        kpi: {
          totalCases: 0,
          pendingLinkCount: 0,
          awaitingDiagnosisCount: 0,
          diagnosedCount: 0,
          closedCount: 0,
        },
        pagination: {
          page: query.page,
          pageSize: query.pageSize,
          total: 0,
          totalPages: 0,
        },
      };
    }

    const filters = [
      inArray(schema.cases.estateId, [...user.estateIds]),
    ];

    if (query.status) {
      filters.push(eq(schema.cases.status, query.status));
    }

    if (query.estateId) {
      assertEstateInScope(user, query.estateId);
      filters.push(eq(schema.cases.estateId, query.estateId));
    }

    if (query.search) {
      const pattern = `%${query.search}%`;

      filters.push(
        or(
          ilike(schema.cases.caseId, pattern),
          ilike(schema.cases.referralId, pattern),
          ilike(schema.cases.observationId, pattern),
        )!,
      );
    }

    const where = and(...filters);
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const offset = (page - 1) * pageSize;

    const [caseRows, countRows, pendingRows, kpiRows] =
      await Promise.all([
        this.db
          .select()
          .from(schema.cases)
          .where(where)
          .orderBy(desc(schema.cases.createdAt))
          .limit(pageSize)
          .offset(offset),

        this.db
          .select({ total: sql<number>`count(*)::int` })
          .from(schema.cases)
          .where(where),

        this.db
          .select()
          .from(schema.pendingReferrals)
          .where(
            and(
              inArray(
                schema.pendingReferrals.estateId,
                [...user.estateIds],
              ),
              eq(
                schema.pendingReferrals.linkStatus,
                'pending_case_link',
              ),
            ),
          )
          .orderBy(desc(schema.pendingReferrals.createdAt)),

        this.db
          .select({
            status: schema.cases.status,
            count: sql<number>`count(*)::int`,
          })
          .from(schema.cases)
          .where(
            inArray(schema.cases.estateId, [...user.estateIds]),
          )
          .groupBy(schema.cases.status),
      ]);

    const total = countRows[0]?.total ?? 0;

    const statusCounts = new Map(
      kpiRows.map((row) => [row.status, row.count]),
    );

    return {
      cases: caseRows,
      pendingReferrals: pendingRows,
      kpi: {
        totalCases: [...statusCounts.values()].reduce(
          (sum, count) => sum + count,
          0,
        ),
        pendingLinkCount: pendingRows.length,
        awaitingDiagnosisCount:
          statusCounts.get('awaiting_diagnosis') ?? 0,
        diagnosedCount: statusCounts.get('diagnosed') ?? 0,
        closedCount: statusCounts.get('closed') ?? 0,
      },
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  }

  // GET 2: Case history
  async getHistory(user: AuthenticatedUser) {
    if (user.estateIds.length === 0) {
      return [];
    }

    return this.db
      .select({
        case: schema.cases,
        diagnosis: schema.diagnoses,
        disease: schema.diseases,
      })
      .from(schema.cases)
      .innerJoin(
        schema.diagnoses,
        eq(schema.diagnoses.caseUuid, schema.cases.id),
      )
      .innerJoin(
        schema.diseases,
        eq(
          schema.diagnoses.confirmedDiseaseUuid,
          schema.diseases.id,
        ),
      )
      .where(
        and(
          inArray(schema.cases.estateId, [...user.estateIds]),
          inArray(schema.cases.status, ['diagnosed', 'closed']),
        ),
      )
      .orderBy(desc(schema.cases.updatedAt));
  }

  // GET 3: Pending referral details
  async getReferral(
    referralId: string,
    user: AuthenticatedUser,
  ) {
    const [referral] = await this.db
      .select()
      .from(schema.pendingReferrals)
      .where(eq(schema.pendingReferrals.referralId, referralId))
      .limit(1);

    if (!referral) {
      throw new NotFoundException({
        code: 'cases.referral_not_found',
        message: 'Referral was not found.',
      });
    }

    assertEstateInScope(user, referral.estateId);

    return referral;
  }

  // GET 4: Single case details
  async getCase(
    caseId: string,
    user: AuthenticatedUser,
  ) {
    const [caseRecord] = await this.db
      .select()
      .from(schema.cases)
      .where(eq(schema.cases.caseId, caseId))
      .limit(1);

    if (!caseRecord) {
      throw new NotFoundException({
        code: 'cases.case_not_found',
        message: 'Case was not found.',
      });
    }

    assertEstateInScope(user, caseRecord.estateId);

    const [diagnosisRows, timeline] = await Promise.all([
      this.db
        .select({
          diagnosis: schema.diagnoses,
          disease: schema.diseases,
          followUpPlan: schema.followUpPlans,
        })
        .from(schema.diagnoses)
        .innerJoin(
          schema.diseases,
          eq(
            schema.diagnoses.confirmedDiseaseUuid,
            schema.diseases.id,
          ),
        )
        .leftJoin(
          schema.followUpPlans,
          eq(
            schema.followUpPlans.diagnosisUuid,
            schema.diagnoses.id,
          ),
        )
        .where(eq(schema.diagnoses.caseUuid, caseRecord.id))
        .limit(1),

      this.db
        .select()
        .from(schema.caseTimelineEvents)
        .where(
          eq(schema.caseTimelineEvents.caseUuid, caseRecord.id),
        )
        .orderBy(desc(schema.caseTimelineEvents.occurredAt)),
    ]);

    return {
      ...caseRecord,
      diagnosis: diagnosisRows[0]?.diagnosis ?? null,
      disease: diagnosisRows[0]?.disease ?? null,
      followUpPlan: diagnosisRows[0]?.followUpPlan ?? null,
      timeline,
    };
  }

  // POST 1: Link pending referral
  async linkReferral(
    referralId: string,
    dto: LinkReferralDto,
    user: AuthenticatedUser,
    idempotencyKey: string,
  ) {
    const requestHash = createHash('sha256')
      .update(JSON.stringify({ referralId, ...dto }))
      .digest('hex');

    const result = await this.db.transaction(async (tx) => {
      return executeIdempotent(
        tx,
        {
          key: idempotencyKey,
          operation: 'cases.linkReferral',
          actorId: user.userId,
          requestHash,
        },
        async (transaction) => {
          const [referral] = await transaction
            .select()
            .from(schema.pendingReferrals)
            .where(
              eq(schema.pendingReferrals.referralId, referralId),
            )
            .for('update')
            .limit(1);

          if (!referral) {
            throw new NotFoundException({
              code: 'cases.referral_not_found',
              message: 'Referral was not found.',
            });
          }

          assertEstateInScope(user, referral.estateId);

          if (referral.linkStatus !== 'pending_case_link') {
            throw new ConflictException({
              code: 'cases.referral_already_linked',
              message: 'Referral has already been linked.',
            });
          }

          const [caseRecord] = await transaction
            .insert(schema.cases)
            .values({
              referralId: referral.referralId,
              observationId: referral.observationId,
              estateId: referral.estateId,
              divisionId: referral.divisionId,
              suspectedDiseaseId: referral.suspectedDiseaseId,
              status: 'awaiting_diagnosis',
            })
            .returning();

          if (!caseRecord) {
            throw new Error('Failed to create case.');
          }

          await transaction
            .update(schema.pendingReferrals)
            .set({
              linkStatus: 'linked',
              linkedCaseId: caseRecord.caseId,
              updatedAt: new Date(),
            })
            .where(
              eq(schema.pendingReferrals.id, referral.id),
            );

          await transaction
            .insert(schema.caseTimelineEvents)
            .values({
              caseUuid: caseRecord.id,
              eventType: 'referral_linked',
              actorId: user.userId,
              summary: `Referral ${referral.referralId} linked to ${caseRecord.caseId}.`,
            });

          await transaction
            .insert(schema.outboxEvents)
            .values({
              aggregateType: 'case',
              aggregateId: caseRecord.caseId,
              eventType: 'CaseLinked',
              payload: {
                caseId: caseRecord.caseId,
                referralId: referral.referralId,
                observationId: referral.observationId,
                estateId: referral.estateId,
                divisionId: referral.divisionId,
                linkedBy: user.userId,
                linkedAt: caseRecord.createdAt.toISOString(),
                aggregateVersion: caseRecord.version,
              },
            });

          return {
            statusCode: 201,
            responseBody: {
              message: 'Referral linked successfully.',
              case: caseRecord,
            },
          };
        },
      );
    });

    return result.responseBody;
  }

  // GET: Case evidence from Capture service
  async getCaseEvidence(
    caseId: string,
    user: AuthenticatedUser,
  ) {
    const caseRecord = await this.getCase(caseId, user);

    const evidence = await this.captureClient.getObservationEvidence(
      caseRecord.observationId,
    );

    return {
      caseId: caseRecord.caseId,
      observationId: caseRecord.observationId,
      ...evidence,
    };
  }

  // POST 2: Record diagnosis
  async recordDiagnosis(
    caseId: string,
    dto: RecordDiagnosisDto,
    user: AuthenticatedUser,
    idempotencyKey: string,
  ) {
    const requestHash = createHash('sha256')
      .update(JSON.stringify({ caseId, ...dto }))
      .digest('hex');

    const result = await this.db.transaction(async (tx) => {
      return executeIdempotent(
        tx,
        {
          key: idempotencyKey,
          operation: 'cases.recordDiagnosis',
          actorId: user.userId,
          requestHash,
        },
        async (transaction) => {
          const [caseRecord] = await transaction
            .select()
            .from(schema.cases)
            .where(eq(schema.cases.caseId, caseId))
            .for('update')
            .limit(1);

          if (!caseRecord) {
            throw new NotFoundException({
              code: 'cases.case_not_found',
              message: 'Case was not found.',
            });
          }

          assertEstateInScope(user, caseRecord.estateId);

          if (caseRecord.version !== dto.expectedVersion) {
            throw new ConflictException({
              code: 'cases.version_conflict',
              message: 'Case has been modified. Refresh and try again.',
            });
          }

          if (caseRecord.status !== 'awaiting_diagnosis') {
            throw new ConflictException({
              code: 'cases.invalid_status',
              message: 'Only cases awaiting diagnosis can be diagnosed.',
            });
          }

          const [existingDiagnosis] = await transaction
            .select()
            .from(schema.diagnoses)
            .where(eq(schema.diagnoses.caseUuid, caseRecord.id))
            .limit(1);

          if (existingDiagnosis) {
            throw new ConflictException({
              code: 'cases.diagnosis_already_exists',
              message: 'This case already has a diagnosis.',
            });
          }

          const [disease] = await transaction
            .select()
            .from(schema.diseases)
            .where(eq(schema.diseases.diseaseId, dto.diseaseId))
            .limit(1);

          if (!disease) {
            throw new NotFoundException({
              code: 'catalog.disease_not_found',
              message: 'Disease was not found.',
            });
          }

          if (disease.status !== 'active') {
            throw new ConflictException({
              code: 'catalog.disease_inactive',
              message: 'Cannot diagnose using an inactive disease.',
            });
          }

          const [activeVersion] = await transaction
            .select()
            .from(schema.catalogVersions)
            .where(
              inArray(schema.catalogVersions.status, [...ACTIVE_CATALOG_STATUSES]),
            )
            .orderBy(desc(schema.catalogVersions.versionNumber))
            .limit(1);

          if (!activeVersion) {
            throw new ConflictException({
              code: 'catalog.no_active_version',
              message: 'No published catalogue version is available.',
            });
          }

          const [diagnosis] = await transaction
            .insert(schema.diagnoses)
            .values({
              caseUuid: caseRecord.id,
              confirmedDiseaseUuid: disease.id,
              catalogVersionPinned: activeVersion.versionNumber,
              severity: dto.severity,
              confirmedSymptomIds: dto.confirmedSymptomIds,
              clinicalFindings: dto.clinicalFindings,
              recommendedAction: dto.recommendedAction,
              recordedBy: user.userId,
            })
            .returning();

          if (!diagnosis) {
            throw new Error('Failed to record diagnosis.');
          }

          if (dto.followUpPlan) {
            await transaction
              .insert(schema.followUpPlans)
              .values({
                diagnosisUuid: diagnosis.id,
                priority: dto.followUpPlan.priority,
                dueDate: dto.followUpPlan.dueDate
                  ? new Date(dto.followUpPlan.dueDate)
                  : null,
                monitoringWindow: 'To be determined',
                inspectionFocus:
                  dto.followUpPlan.notes ??
                  'Follow-up inspection required.',
                notes: dto.followUpPlan.notes ?? null,
              });
          }

          const now = new Date();

          const [updatedCase] = await transaction
            .update(schema.cases)
            .set({
              status: dto.closeCase ? 'closed' : 'diagnosed',
              version: caseRecord.version + 1,
              closedAt: dto.closeCase ? now : null,
              updatedAt: now,
            })
            .where(eq(schema.cases.id, caseRecord.id))
            .returning();

          await transaction
            .insert(schema.caseTimelineEvents)
            .values({
              caseUuid: caseRecord.id,
              eventType: 'diagnosis_recorded',
              actorId: user.userId,
              summary: `Diagnosis ${diagnosis.diagnosisId} recorded for ${caseRecord.caseId}.`,
            });

          await transaction
            .insert(schema.outboxEvents)
            .values({
              aggregateType: 'case',
              aggregateId: caseRecord.caseId,
              eventType: 'DiagnosisConfirmed',
              payload: {
                caseId: caseRecord.caseId,
                diagnosisId: diagnosis.diagnosisId,
                diseaseId: disease.diseaseId,
                referralId: caseRecord.referralId,
                observationId: caseRecord.observationId,
                estateId: caseRecord.estateId,
                divisionId: caseRecord.divisionId,
                catalogVersionPinned: activeVersion.versionNumber,
                severity: dto.severity,
                recordedBy: user.userId,
                confirmedAt: diagnosis.diagnosedAt.toISOString(),
                aggregateVersion: updatedCase.version,
              },
            });

          return {
            statusCode: 201,
            responseBody: {
              message: 'Diagnosis recorded successfully.',
              case: updatedCase,
              diagnosis,
              catalogVersionPinned: activeVersion.versionNumber,
            },
          };
        },
      );
    });

    return result.responseBody;
  }

  // POST 3: Close case
  async closeCase(
    caseId: string,
    dto: CloseCaseDto,
    user: AuthenticatedUser,
    idempotencyKey: string,
  ) {
    const requestHash = createHash('sha256')
      .update(JSON.stringify({ caseId, ...dto }))
      .digest('hex');

    const result = await this.db.transaction(async (tx) => {
      return executeIdempotent(
        tx,
        {
          key: idempotencyKey,
          operation: 'cases.closeCase',
          actorId: user.userId,
          requestHash,
        },
        async (transaction) => {
          const [caseRecord] = await transaction
            .select()
            .from(schema.cases)
            .where(eq(schema.cases.caseId, caseId))
            .for('update')
            .limit(1);

          if (!caseRecord) {
            throw new NotFoundException({
              code: 'cases.case_not_found',
              message: 'Case was not found.',
            });
          }

          assertEstateInScope(user, caseRecord.estateId);

          if (caseRecord.version !== dto.expectedVersion) {
            throw new ConflictException({
              code: 'cases.version_conflict',
              message: 'Case has been modified. Refresh and try again.',
            });
          }

          if (caseRecord.status !== 'diagnosed') {
            throw new ConflictException({
              code: 'cases.invalid_status',
              message: 'Only diagnosed cases can be closed.',
            });
          }

          const now = new Date();

          const [updatedCase] = await transaction
            .update(schema.cases)
            .set({
              status: 'closed',
              closedAt: now,
              version: caseRecord.version + 1,
              updatedAt: now,
            })
            .where(eq(schema.cases.id, caseRecord.id))
            .returning();

          if (!updatedCase) {
            throw new Error('Failed to close case.');
          }

          await transaction
            .insert(schema.caseTimelineEvents)
            .values({
              caseUuid: caseRecord.id,
              eventType: 'case_closed',
              actorId: user.userId,
              summary: `Case ${caseRecord.caseId} closed.`,
              occurredAt: now,
            });

          await transaction
            .insert(schema.outboxEvents)
            .values({
              aggregateType: 'case',
              aggregateId: caseRecord.caseId,
              eventType: 'CaseClosed',
              payload: {
                caseId: caseRecord.caseId,
                estateId: caseRecord.estateId,
                closedBy: user.userId,
                closedAt: now.toISOString(),
                aggregateVersion: updatedCase.version,
              },
            });

          return {
            statusCode: 200,
            responseBody: {
              message: 'Case closed successfully.',
              case: updatedCase,
            },
          };
        },
      );
    });

    return result.responseBody;
  }
}
