
import {
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  and,
  desc,
  eq,
  ilike,
  or,
  type SQL,
} from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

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
