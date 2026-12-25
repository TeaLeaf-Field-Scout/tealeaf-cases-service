
/** Public representation of a published or staged catalogue version. */
export class CatalogVersionDto {
  versionNumber!: number;
  status!: string;
  releaseNotes!: string | null;
  publishedBy!: string | null;
  publishedAt!: Date | null;
  createdAt!: Date;
}

/** Standardized symptom information associated with a disease. */
export class CatalogSymptomDto {
  symptomId!: string;
  name!: string;
  plantPart!: string | null;
  description!: string | null;
  progressionStage!: string | null;
}

/** Disease information returned in catalogue lists. */
export class DiseaseSummaryDto {
  diseaseId!: string;
  name!: string;
  pathogen!: string | null;
  category!: string;
  status!: string;
  catalogVersion!: number;
  summary!: string | null;
  symptoms!: CatalogSymptomDto[];
}

/** Draft information staged for a disease. */
export class CatalogDraftDto {
  targetVersion!: number;
  proposedPayload!: Record<string, unknown>;
  note!: string | null;
  updatedBy!: string;
  updatedAt!: Date;
}

/** Full disease information returned by the disease-detail endpoint. */
export class DiseaseDetailDto extends DiseaseSummaryDto {
  clinicalFindings!: string | null;
  treatmentGuidance!: string | null;
  stagedDraft!: CatalogDraftDto | null;
}

/** Response returned by GET /catalog/active. */
export class ActiveCatalogDto {
  activeVersion!: CatalogVersionDto;
  diseases!: DiseaseSummaryDto[];
}

