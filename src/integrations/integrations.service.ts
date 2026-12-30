
import {
  BadRequestException,
  Inject,
  Injectable,
} from '@nestjs/common';

import {
  and,
  asc,
  eq,
  gt,
  isNull,
  lt,
  or,
} from 'drizzle-orm';

import {
  buildMasterEventEnvelope,
} from './event-envelope.util.js';

import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import * as schema from '../infrastructure/database/schema.js';
import { DRIZZLE_DB } from '../infrastructure/database/drizzle.provider.js';

import type { ReferralCreatedEventDto, RevisionAppliedEventDto } from './dto/integration-events.dto.js';

const REFERRAL_CONSUMER = 'cases-referral-created';
const REVISION_CONSUMER = 'cases-revision-applied';
const CAPTURE_ACTOR = 'capture-service';
const PENDING_LINK_STATUS = 'pending_case_link';
const REVISION_EVENT_TYPE = 'revision_applied';
const DEFAULT_OUTBOX_LIMIT = 50;
const MAX_OUTBOX_LIMIT = 100;
const MIN_OUTBOX_LIMIT = 1;
const BASE64URL_CURSOR_PATTERN = /^[A-Za-z0-9_-]+$/;

// Legacy rows created before aggregateVersion was added to event payloads.
const LEGACY_FALLBACK_AGGREGATE_VERSION = 1;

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
          linkStatus: PENDING_LINK_STATUS,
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
            eventType: REVISION_EVENT_TYPE,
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

  /**
   * Reads outbox events in stable append order.
   * This operation is read-only and does not modify outbox records.
   */
  async pullOutboxEvents(after?: string, limit?: number) {
    let effectiveLimit = DEFAULT_OUTBOX_LIMIT;

    if (limit !== undefined) {
      if (!Number.isFinite(limit) || !Number.isInteger(limit)) {
        throw new BadRequestException('Invalid outbox limit.');
      }

      effectiveLimit = Math.min(
        Math.max(limit, MIN_OUTBOX_LIMIT),
        MAX_OUTBOX_LIMIT,
      );
    }

    const cursor = after
      ? this.decodeOutboxCursor(after)
      : undefined;

    const rows = cursor
      ? await this.db
        .select()
        .from(schema.outboxEvents)
        .where(
          or(
            gt(
              schema.outboxEvents.createdAt,
              cursor.createdAt,
            ),
            and(
              eq(
                schema.outboxEvents.createdAt,
                cursor.createdAt,
              ),
              gt(
                schema.outboxEvents.eventId,
                cursor.eventId,
              ),
            ),
          ),
        )
        .orderBy(
          asc(schema.outboxEvents.createdAt),
          asc(schema.outboxEvents.eventId),
        )
        .limit(effectiveLimit + 1)
      : await this.db
        .select()
        .from(schema.outboxEvents)
        .orderBy(
          asc(schema.outboxEvents.createdAt),
          asc(schema.outboxEvents.eventId),
        )
        .limit(effectiveLimit + 1);

    const hasMore = rows.length > effectiveLimit;
    const selectedRows = rows.slice(0, effectiveLimit);

    const items = selectedRows.map((row) => {
      const payload =
        row.payload !== null &&
          typeof row.payload === 'object' &&
          !Array.isArray(row.payload)
          ? row.payload as Record<string, unknown>
          : {};

      const payloadVersion = payload.aggregateVersion;

      const aggregateVersion =
        typeof payloadVersion === 'number' &&
          Number.isInteger(payloadVersion) &&
          payloadVersion >= 1
          ? payloadVersion
          : LEGACY_FALLBACK_AGGREGATE_VERSION;

      const correlationId =
        typeof payload.correlationId === 'string'
          ? payload.correlationId
          : null;

      return buildMasterEventEnvelope({
        eventId: row.eventId,
        eventType: row.eventType,
        occurredAt: row.createdAt,
        correlationId,
        aggregateId: row.aggregateId,
        aggregateVersion,
        payload: row.payload,
      });
    });

    const lastRow = selectedRows[selectedRows.length - 1];

    const nextCursor =
      hasMore && lastRow
        ? Buffer.from(
          JSON.stringify({
            createdAt: lastRow.createdAt.toISOString(),
            eventId: lastRow.eventId,
          }),
        ).toString('base64url')
        : null;

    return {
      items,
      nextCursor,
      hasMore,
    };
  }

  /**
   * Decodes and validates a base64url outbox cursor.
   */
  private decodeOutboxCursor(
    value: string,
  ): { createdAt: Date; eventId: string } {
    try {
      if (!BASE64URL_CURSOR_PATTERN.test(value)) {
        throw new Error('Invalid cursor encoding.');
      }

      const decoded = JSON.parse(
        Buffer.from(value, 'base64url').toString('utf8'),
      ) as Record<string, unknown>;

      if (
        decoded === null ||
        typeof decoded !== 'object' ||
        typeof decoded.createdAt !== 'string' ||
        typeof decoded.eventId !== 'string' ||
        decoded.eventId.trim().length === 0
      ) {
        throw new Error('Invalid cursor fields.');
      }

      const createdAt = new Date(decoded.createdAt);

      if (Number.isNaN(createdAt.getTime())) {
        throw new Error('Invalid cursor date.');
      }

      return {
        createdAt,
        eventId: decoded.eventId,
      };
    } catch {
      throw new BadRequestException('Invalid outbox cursor.');
    }
  }

}
