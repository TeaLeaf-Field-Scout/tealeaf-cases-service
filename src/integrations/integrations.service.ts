
import {
  Inject,
  Injectable,
} from '@nestjs/common';

import { eq, and, or, isNull, lt } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import * as schema from '../infrastructure/database/schema.js';
import { DRIZZLE_DB } from '../infrastructure/database/drizzle.provider.js';

import type { ReferralCreatedEventDto, RevisionAppliedEventDto } from './dto/integration-events.dto.js';

const REFERRAL_CONSUMER = 'cases-referral-created';
const REVISION_CONSUMER = 'cases-revision-applied';
const CAPTURE_ACTOR = 'capture-service';

@Injectable()
export class IntegrationsService {
  constructor(
    @Inject(DRIZZLE_DB)
    private readonly db: NodePgDatabase<typeof schema>,
  ) { }

  /**
   * Processes a referral event once.
   * Duplicate event IDs are ignored.
   * Existing referral IDs are never overwritten.
   */
  async handleReferralCreated(dto: ReferralCreatedEventDto) {
    return this.db.transaction(async (tx) => {
      const [processed] = await tx
        .insert(schema.processedEvents)
        .values({
          eventId: dto.eventId,
          consumer: REFERRAL_CONSUMER,
        })
        .onConflictDoNothing()
        .returning();

      if (!processed) {
        return {
          processed: false,
          duplicate: true,
          message: 'Event has already been processed.',
        };
      }

      await tx
        .insert(schema.pendingReferrals)
        .values({
          referralId: dto.referralId,
          observationId: dto.observationId,
          estateId: dto.estateId,
          divisionId: dto.divisionId,
          suspectedDiseaseId: dto.suspectedDiseaseId ?? null,
          linkStatus: 'pending_case_link',
          linkedCaseId: null,
        })
        .onConflictDoNothing({
          target: schema.pendingReferrals.referralId,
        });

      return {
        processed: true,
        duplicate: false,
        message: 'Referral event processed.',
      };
    });
  }

  /**
   * Updates cases when a newer observation revision is applied.
   * Existing case diagnoses are not modified.
   */
  async handleRevisionApplied(dto: RevisionAppliedEventDto) {
    return this.db.transaction(async (tx) => {
      const [processed] = await tx
        .insert(schema.processedEvents)
        .values({
          eventId: dto.eventId,
          consumer: REVISION_CONSUMER,
        })
        .onConflictDoNothing()
        .returning();

      if (!processed) {
        return {
          processed: false,
          duplicate: true,
          updatedCases: 0,
          message: 'Event has already been processed.',
        };
      }

      const updatedCases = await tx
        .update(schema.cases)
        .set({
          latestRevisionId: dto.revisionId,
          latestRevisionNumber: dto.revisionNumber,
          version: schema.cases.version,
          updatedAt: new Date(dto.appliedAt),
        })
        .where(
          and(
            eq(schema.cases.observationId, dto.observationId),
            or(
              isNull(schema.cases.latestRevisionNumber),
              lt(
                schema.cases.latestRevisionNumber,
                dto.revisionNumber,
              ),
            ),
          ),
        )
        .returning({
          id: schema.cases.id,
          caseId: schema.cases.caseId,
        });

      for (const caseRecord of updatedCases) {
        await tx
          .insert(schema.caseTimelineEvents)
          .values({
            caseUuid: caseRecord.id,
            eventType: 'revision_applied',
            actorId: CAPTURE_ACTOR,
            summary:
              `Observation revision ${dto.revisionNumber} ` +
              `applied to ${caseRecord.caseId}.`,
            occurredAt: new Date(dto.appliedAt),
          });
      }

      return {
        processed: true,
        duplicate: false,
        updatedCases: updatedCases.length,
        message: 'Revision event processed.',
      };
    });
  }
}
