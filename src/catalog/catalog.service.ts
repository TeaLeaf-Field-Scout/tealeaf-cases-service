import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import {
  and,
  desc,
  eq,
  ilike,
  inArray,
  or,
  type SQL,
} from 'drizzle-orm';

import { createHash } from 'node:crypto';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import {
  executeIdempotent,
} from '../common/utils/idempotency.util.js';

import type { AuthenticatedUser } from '../auth/auth.types.js';

import type {
  DeactivateDiseaseDto,
  PublishCatalogVersionDto,
  SaveCatalogDraftDto,
} from './dto/catalog-write.dto.js';

import * as schema from '../infrastructure/database/schema.js';
import { DRIZZLE_DB } from '../infrastructure/database/drizzle.provider.js';

import {
  ActiveCatalogDto,
  CatalogDraftDto,
  CatalogSymptomDto,
  CatalogVersionDto,
  DiseaseDetailDto,
  DiseaseSummaryDto,
} from './dto/catalog-response.dto.js';

import type { CatalogQueryDto } from './dto/catalog-query.dto.js';

const CATALOG_ERROR_CODES = {
  ACTIVE_VERSION_NOT_FOUND: 'catalog.active_version_not_found',
  DISEASE_NOT_FOUND: 'catalog.disease_not_found',
  INVALID_SYMPTOMS: 'catalog.invalid_symptoms',
  INACTIVE_DISEASE: 'catalog.inactive_disease',
  DRAFT_VERSION_NOT_FOUND: 'catalog.draft_version_not_found',
  VERSION_CONFLICT: 'catalog.version_conflict',
  INVALID_PUBLISH_CONFIRMATION: 'catalog.invalid_publish_confirmation',
  INVALID_DRAFT_PAYLOAD: 'catalog.invalid_draft_payload',
  DISEASE_ALREADY_INACTIVE: 'catalog.disease_already_inactive',
} as const;

const ACTIVE_CATALOG_STATUS = 'Active';
const ACTIVE_DISEASE_STATUS = 'active';
const ACTIVE_SYMPTOM_STATUS = 'active';

type CatalogDatabase = NodePgDatabase<typeof schema>;

@Injectable()
export class CatalogService {
  constructor(
    @Inject(DRIZZLE_DB)
    private readonly db: CatalogDatabase,
  ) { }

  /**
   * Returns the active catalogue version and its active diseases.
   */
  async getActiveCatalog(): Promise<ActiveCatalogDto> {
    const [version] = await this.db
      .select()
      .from(schema.catalogVersions)
      .where(eq(schema.catalogVersions.status, ACTIVE_CATALOG_STATUS))
      .orderBy(desc(schema.catalogVersions.versionNumber))
      .limit(1);

    if (!version) {
      throw new NotFoundException({
        code: CATALOG_ERROR_CODES.ACTIVE_VERSION_NOT_FOUND,
        message: 'No active catalogue version was found.',
      });
    }

    const diseases = await this.loadDiseaseSummaries(
      and(
        eq(schema.diseases.status, ACTIVE_DISEASE_STATUS),
        eq(schema.diseases.catalogVersion, version.versionNumber),
      )!,
    );

    return {
      activeVersion: this.toVersionDto(version),
      diseases,
    };
  }

  /**
 * Publishes the next catalogue version and applies all staged changes.
 * Existing diagnosis records remain unchanged.
 */
  async publishVersion(
    dto: PublishCatalogVersionDto,
    user: AuthenticatedUser,
    idempotencyKey: string,
  ) {
    const requestHash = createHash('sha256')
      .update(JSON.stringify(dto))
      .digest('hex');

    return this.db.transaction(async (tx) =>
      executeIdempotent(
        tx,
        {
          key: idempotencyKey,
          operation: 'catalog.publish_version',
          actorId: user.userId,
          requestHash,
        },
        async (transaction) => {
          if (dto.confirmPinnedUnchanged !== true) {
            throw new BadRequestException(
              CATALOG_ERROR_CODES.INVALID_PUBLISH_CONFIRMATION,
            );
          }

          // 1. Find the currently active version.
          const [activeVersion] = await transaction
            .select()
            .from(schema.catalogVersions)
            .where(
              eq(
                schema.catalogVersions.status,
                ACTIVE_CATALOG_STATUS,
              ),
            )
            .orderBy(
              desc(schema.catalogVersions.versionNumber),
            )
            .limit(1);

          if (!activeVersion) {
            throw new NotFoundException(
              CATALOG_ERROR_CODES.ACTIVE_VERSION_NOT_FOUND,
            );
          }

          if (
            dto.expectedVersion !== undefined &&
            dto.expectedVersion !== activeVersion.versionNumber
          ) {
            throw new ConflictException(
              CATALOG_ERROR_CODES.VERSION_CONFLICT,
            );
          }

          const targetVersion =
            activeVersion.versionNumber + 1;

          // 2. Find the next Draft version.
          const [draftVersion] = await transaction
            .select()
            .from(schema.catalogVersions)
            .where(
              and(
                eq(
                  schema.catalogVersions.versionNumber,
                  targetVersion,
                ),
                eq(
                  schema.catalogVersions.status,
                  'Draft',
                ),
              ),
            )
            .limit(1);

          if (!draftVersion) {
            throw new NotFoundException(
              CATALOG_ERROR_CODES.DRAFT_VERSION_NOT_FOUND,
            );
          }

          // 3. Load all staged disease changes.
          const drafts = await transaction
            .select()
            .from(schema.catalogDrafts)
            .where(
              eq(
                schema.catalogDrafts.targetVersion,
                targetVersion,
              ),
            );

          // 4. Apply each staged disease change.
          for (const draft of drafts) {
            const payload = this.toJsonObject(
              draft.proposedPayload,
            );

            const {
              name,
              pathogen,
              category,
              summary,
              clinicalFindings,
              treatmentGuidance,
              symptomIds,
            } = payload;

            if (
              typeof name !== 'string' ||
              typeof pathogen !== 'string' ||
              typeof category !== 'string' ||
              typeof summary !== 'string' ||
              typeof clinicalFindings !== 'string' ||
              typeof treatmentGuidance !== 'string' ||
              !Array.isArray(symptomIds) ||
              !symptomIds.every(
                (id): id is string => typeof id === 'string',
              )
            ) {
              throw new InternalServerErrorException(
                CATALOG_ERROR_CODES.INVALID_DRAFT_PAYLOAD,
              );
            }

            // Resolve symptom business IDs to database UUIDs.
            const selectedSymptoms = await transaction
              .select({
                id: schema.symptoms.id,
                symptomId: schema.symptoms.symptomId,
              })
              .from(schema.symptoms)
              .where(
                and(
                  inArray(
                    schema.symptoms.symptomId,
                    symptomIds,
                  ),
                  eq(
                    schema.symptoms.status,
                    ACTIVE_SYMPTOM_STATUS,
                  ),
                ),
              );

            if (selectedSymptoms.length !== symptomIds.length) {
              throw new ConflictException(
                CATALOG_ERROR_CODES.INVALID_SYMPTOMS,
              );
            }

            // Apply the proposed disease information.
            await transaction
              .update(schema.diseases)
              .set({
                name,
                pathogen,
                category,
                summary,
                clinicalFindings,
                treatmentGuidance,
                status: ACTIVE_DISEASE_STATUS,
                catalogVersion: targetVersion,
                updatedAt: new Date(),
              })
              .where(
                eq(
                  schema.diseases.id,
                  draft.diseaseUuid,
                ),
              );

            // Replace the disease's symptom relationships.
            await transaction
              .delete(schema.diseaseSymptoms)
              .where(
                eq(
                  schema.diseaseSymptoms.diseaseUuid,
                  draft.diseaseUuid,
                ),
              );

            if (selectedSymptoms.length > 0) {
              await transaction
                .insert(schema.diseaseSymptoms)
                .values(
                  selectedSymptoms.map((symptom) => ({
                    diseaseUuid: draft.diseaseUuid,
                    symptomUuid: symptom.id,
                  })),
                );
            }
          }

          // Carry forward unchanged active diseases to the new version.
          await transaction
            .update(schema.diseases)
            .set({
              catalogVersion: targetVersion,
              updatedAt: new Date(),
            })
            .where(
              and(
                eq(schema.diseases.status, ACTIVE_DISEASE_STATUS),
                eq(
                  schema.diseases.catalogVersion,
                  activeVersion.versionNumber,
                ),
              ),
            );

          // 5. Move the old active version to Published.
          await transaction
            .update(schema.catalogVersions)
            .set({
              status: 'Published',
            })
            .where(
              eq(
                schema.catalogVersions.id,
                activeVersion.id,
              ),
            );

          // 6. Activate the new catalogue version.
          const publishedAt = new Date();

          await transaction
            .update(schema.catalogVersions)
            .set({
              status: ACTIVE_CATALOG_STATUS,
              releaseNotes: dto.releaseNotes,
              publishedBy: user.userId,
              publishedAt,
            })
            .where(
              eq(
                schema.catalogVersions.id,
                draftVersion.id,
              ),
            );

          // 7. Remove the staged draft records.
          await transaction
            .delete(schema.catalogDrafts)
            .where(
              eq(
                schema.catalogDrafts.targetVersion,
                targetVersion,
              ),
            );

          // 8. Record the publication event in the outbox.
          await transaction
            .insert(schema.outboxEvents)
            .values({
              aggregateType: 'catalog_version',
              aggregateId: String(targetVersion),
              eventType: 'CatalogVersionPublished',
              payload: {
                versionNumber: targetVersion,
                previousVersion: activeVersion.versionNumber,
                publishedBy: user.userId,
                releaseNotes: dto.releaseNotes,
                diseaseCount: drafts.length,
                aggregateVersion: targetVersion,
              },
            });

          return {
            statusCode: 200,
            responseBody: {
              versionNumber: targetVersion,
              status: ACTIVE_CATALOG_STATUS,
              publishedAt,
              diseaseCount: drafts.length,
            },
          };
        },
      ),
    );
  }

  /**
 * Deactivates a disease without changing historical diagnoses.
 */
  async deactivateDisease(
    diseaseId: string,
    dto: DeactivateDiseaseDto,
    user: AuthenticatedUser,
    idempotencyKey: string,
  ) {
    const requestHash = createHash('sha256')
      .update(JSON.stringify({ diseaseId, ...dto }))
      .digest('hex');

    return this.db.transaction(async (tx) =>
      executeIdempotent(
        tx,
        {
          key: idempotencyKey,
          operation: 'catalog.deactivate_disease',
          actorId: user.userId,
          requestHash,
        },
        async (transaction) => {
          // 1. Find the active catalogue version.
          const [activeVersion] = await transaction
            .select()
            .from(schema.catalogVersions)
            .where(
              eq(schema.catalogVersions.status, ACTIVE_CATALOG_STATUS),
            )
            .orderBy(desc(schema.catalogVersions.versionNumber))
            .limit(1);

          if (!activeVersion) {
            throw new NotFoundException(
              CATALOG_ERROR_CODES.ACTIVE_VERSION_NOT_FOUND,
            );
          }

          // 2. Check whether the expected version is still current.
          if (
            dto.expectedVersion !== undefined &&
            dto.expectedVersion !== activeVersion.versionNumber
          ) {
            throw new ConflictException(
              CATALOG_ERROR_CODES.VERSION_CONFLICT,
            );
          }

          // 3. Find the disease.
          const [disease] = await transaction
            .select()
            .from(schema.diseases)
            .where(eq(schema.diseases.diseaseId, diseaseId))
            .limit(1);

          if (!disease) {
            throw new NotFoundException(
              CATALOG_ERROR_CODES.DISEASE_NOT_FOUND,
            );
          }

          if (disease.status === 'inactive') {
            throw new ConflictException(
              CATALOG_ERROR_CODES.DISEASE_ALREADY_INACTIVE,
            );
          }

          if (
            disease.status !== ACTIVE_DISEASE_STATUS ||
            disease.catalogVersion !== activeVersion.versionNumber
          ) {
            throw new ConflictException(
              CATALOG_ERROR_CODES.VERSION_CONFLICT,
            );
          }

          // 4. Deactivate the disease.
          await transaction
            .update(schema.diseases)
            .set({
              status: 'inactive',
              updatedAt: new Date(),
            })
            .where(eq(schema.diseases.id, disease.id));

          // Historical diagnosis records are deliberately untouched.
          return {
            statusCode: 200,
            responseBody: {
              diseaseId: disease.diseaseId,
              status: 'inactive',
              reason: dto.reason,
            },
          };
        },
      ),
    );
  }

  async saveDraft(
    dto: SaveCatalogDraftDto,
    user: AuthenticatedUser,
    idempotencyKey: string,
  ) {
    const requestHash = createHash('sha256')
      .update(JSON.stringify(dto))
      .digest('hex');

    return this.db.transaction(async (tx) =>
      executeIdempotent(
        tx,
        {
          key: idempotencyKey,
          operation: 'catalog.save_draft',
          actorId: user.userId,
          requestHash,
        },
        async (transaction) => {
          // 1. Find the currently active catalogue version.
          const [activeVersion] = await transaction
            .select()
            .from(schema.catalogVersions)
            .where(
              eq(
                schema.catalogVersions.status,
                ACTIVE_CATALOG_STATUS,
              ),
            )
            .orderBy(
              desc(schema.catalogVersions.versionNumber),
            )
            .limit(1);

          if (!activeVersion) {
            throw new NotFoundException(
              CATALOG_ERROR_CODES.ACTIVE_VERSION_NOT_FOUND,
            );
          }

          const targetVersion =
            activeVersion.versionNumber + 1;

          // 2. Create the next Draft catalogue version if missing.
          await transaction
            .insert(schema.catalogVersions)
            .values({
              versionNumber: targetVersion,
              status: 'Draft',
            })
            .onConflictDoNothing({
              target: schema.catalogVersions.versionNumber,
            });

          // 3. Reject duplicate symptom IDs.
          const uniqueSymptomIds = [
            ...new Set(dto.symptomIds),
          ];

          if (uniqueSymptomIds.length !== dto.symptomIds.length) {
            throw new BadRequestException(
              CATALOG_ERROR_CODES.INVALID_SYMPTOMS,
            );
          }

          // 4. Verify that every selected symptom exists and is active.
          const matchingSymptoms = await transaction
            .select({
              id: schema.symptoms.id,
              symptomId: schema.symptoms.symptomId,
            })
            .from(schema.symptoms)
            .where(
              and(
                inArray(
                  schema.symptoms.symptomId,
                  uniqueSymptomIds,
                ),
                eq(
                  schema.symptoms.status,
                  ACTIVE_SYMPTOM_STATUS,
                ),
              ),
            );

          if (matchingSymptoms.length !== uniqueSymptomIds.length) {
            throw new BadRequestException(
              CATALOG_ERROR_CODES.INVALID_SYMPTOMS,
            );
          }

          // 5. Find an existing disease or create a new draft disease.
          let diseaseUuid: string;
          let diseaseId: string;

          if (dto.diseaseId) {
            const [existingDisease] = await transaction
              .select()
              .from(schema.diseases)
              .where(
                eq(
                  schema.diseases.diseaseId,
                  dto.diseaseId,
                ),
              )
              .limit(1);

            if (!existingDisease) {
              throw new NotFoundException(
                CATALOG_ERROR_CODES.DISEASE_NOT_FOUND,
              );
            }

            if (
              existingDisease.status === 'inactive'
            ) {
              throw new ConflictException(
                CATALOG_ERROR_CODES.INACTIVE_DISEASE,
              );
            }

            diseaseUuid = existingDisease.id;
            diseaseId = existingDisease.diseaseId;
          } else {
            const [newDisease] = await transaction
              .insert(schema.diseases)
              .values({
                name: dto.name,
                pathogen: dto.pathogen,
                category: dto.category,
                status: 'draft',
                catalogVersion: targetVersion,
                summary: dto.summary,
                clinicalFindings: dto.clinicalFindings,
                treatmentGuidance: dto.treatmentGuidance,
              })
              .returning({
                id: schema.diseases.id,
                diseaseId: schema.diseases.diseaseId,
              });

            if (!newDisease) {
              throw new Error(
                'Failed to create draft disease.',
              );
            }

            diseaseUuid = newDisease.id;
            diseaseId = newDisease.diseaseId;
          }

          // 6. Prepare the proposed disease information.
          const proposedPayload = {
            name: dto.name,
            pathogen: dto.pathogen,
            category: dto.category,
            summary: dto.summary,
            clinicalFindings: dto.clinicalFindings,
            treatmentGuidance: dto.treatmentGuidance,
            symptomIds: uniqueSymptomIds,
          };

          // 7. Find an existing draft for this disease and version.
          const [existingDraft] = await transaction
            .select()
            .from(schema.catalogDrafts)
            .where(
              and(
                eq(
                  schema.catalogDrafts.diseaseUuid,
                  diseaseUuid,
                ),
                eq(
                  schema.catalogDrafts.targetVersion,
                  targetVersion,
                ),
              ),
            )
            .limit(1);

          if (existingDraft) {
            // Update the existing draft instead of creating duplicates.
            await transaction
              .update(schema.catalogDrafts)
              .set({
                proposedPayload,
                note: dto.note ?? null,
                updatedBy: user.userId,
                updatedAt: new Date(),
              })
              .where(
                eq(
                  schema.catalogDrafts.id,
                  existingDraft.id,
                ),
              );
          } else {
            // Create a new draft record.
            await transaction
              .insert(schema.catalogDrafts)
              .values({
                diseaseUuid,
                targetVersion,
                proposedPayload,
                note: dto.note ?? null,
                updatedBy: user.userId,
              });
          }

          // 8. Return the saved draft information.
          return {
            statusCode: 201,
            responseBody: {
              diseaseId,
              targetVersion,
              status: 'Draft',
            },
          };
        },
      ),
    );
  }

  /**
   * Lists diseases with optional status and case-insensitive search filters.
   */
  async listDiseases(
    query: CatalogQueryDto,
  ): Promise<DiseaseSummaryDto[]> {
    const conditions: SQL[] = [];

    if (query.status) {
      conditions.push(eq(schema.diseases.status, query.status));
    }

    if (query.search) {
      const searchPattern = `%${query.search}%`;

      conditions.push(
        or(
          ilike(schema.diseases.diseaseId, searchPattern),
          ilike(schema.diseases.name, searchPattern),
          ilike(schema.diseases.pathogen, searchPattern),
        )!,
      );
    }

    const condition =
      conditions.length > 0 ? and(...conditions) : undefined;

    return this.loadDiseaseSummaries(condition);
  }

  /**
   * Returns disease details, mapped symptoms, and its latest staged draft.
   */
  async getDiseaseById(
    diseaseId: string,
  ): Promise<DiseaseDetailDto> {
    const [disease] = await this.db
      .select()
      .from(schema.diseases)
      .where(eq(schema.diseases.diseaseId, diseaseId))
      .limit(1);

    if (!disease) {
      throw new NotFoundException({
        code: CATALOG_ERROR_CODES.DISEASE_NOT_FOUND,
        message: `Disease ${diseaseId} was not found.`,
      });
    }

    const [summary] = await this.loadDiseaseSummaries(
      eq(schema.diseases.id, disease.id),
    );

    const [draft] = await this.db
      .select()
      .from(schema.catalogDrafts)
      .where(eq(schema.catalogDrafts.diseaseUuid, disease.id))
      .orderBy(desc(schema.catalogDrafts.updatedAt))
      .limit(1);

    return {
      ...summary,
      clinicalFindings: disease.clinicalFindings,
      treatmentGuidance: disease.treatmentGuidance,
      stagedDraft: draft
        ? this.toDraftDto(draft)
        : null,
    };
  }

  /**
   * Returns catalogue versions from newest to oldest.
   */
  async listVersions(): Promise<CatalogVersionDto[]> {
    const versions = await this.db
      .select()
      .from(schema.catalogVersions)
      .orderBy(desc(schema.catalogVersions.versionNumber));

    return versions.map((version) => this.toVersionDto(version));
  }

  /**
   * Loads diseases and their active symptoms through the join table.
   */
  private async loadDiseaseSummaries(
    condition?: SQL,
  ): Promise<DiseaseSummaryDto[]> {
    const query = this.db
      .select({
        disease: schema.diseases,
        symptom: schema.symptoms,
      })
      .from(schema.diseases)
      .leftJoin(
        schema.diseaseSymptoms,
        eq(
          schema.diseaseSymptoms.diseaseUuid,
          schema.diseases.id,
        ),
      )
      .leftJoin(
        schema.symptoms,
        and(
          eq(
            schema.symptoms.id,
            schema.diseaseSymptoms.symptomUuid,
          ),
          eq(schema.symptoms.status, ACTIVE_SYMPTOM_STATUS),
        ),
      );

    const rows = condition
      ? await query.where(condition)
      : await query;

    const diseaseMap = new Map<string, DiseaseSummaryDto>();

    for (const row of rows) {
      const disease = row.disease;

      let summary = diseaseMap.get(disease.id);

      if (!summary) {
        summary = {
          diseaseId: disease.diseaseId,
          name: disease.name,
          pathogen: disease.pathogen,
          category: disease.category,
          status: disease.status,
          catalogVersion: disease.catalogVersion,
          summary: disease.summary,
          symptoms: [],
        };

        diseaseMap.set(disease.id, summary);
      }

      if (row.symptom) {
        const symptom: CatalogSymptomDto = {
          symptomId: row.symptom.symptomId,
          name: row.symptom.name,
          plantPart: row.symptom.plantPart,
          description: row.symptom.description,
          progressionStage: row.symptom.progressionStage,
        };

        summary.symptoms.push(symptom);
      }
    }

    return Array.from(diseaseMap.values());
  }

  private toVersionDto(
    version: typeof schema.catalogVersions.$inferSelect,
  ): CatalogVersionDto {
    return {
      versionNumber: version.versionNumber,
      status: version.status,
      releaseNotes: version.releaseNotes,
      publishedBy: version.publishedBy,
      publishedAt: version.publishedAt,
      createdAt: version.createdAt,
    };
  }

  private toDraftDto(
    draft: typeof schema.catalogDrafts.$inferSelect,
  ): CatalogDraftDto {
    return {
      targetVersion: draft.targetVersion,
      proposedPayload: this.toJsonObject(draft.proposedPayload),
      note: draft.note,
      updatedBy: draft.updatedBy,
      updatedAt: draft.updatedAt,
    };
  }

  /**
   * Ensures the JSONB draft payload is represented as an object.
   */
  private toJsonObject(value: unknown): Record<string, unknown> {
    if (
      typeof value === 'object' &&
      value !== null &&
      !Array.isArray(value)
    ) {
      return value as Record<string, unknown>;
    }

    return {};
  }
}
