
import { Transform } from 'class-transformer';
import {
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export const CATALOG_DISEASE_STATUSES = [
  'active',
  'draft',
  'inactive',
] as const;

export type CatalogDiseaseStatus =
  (typeof CATALOG_DISEASE_STATUSES)[number];

export const CATALOG_SEARCH_MAX_LENGTH = 100;

/** Validates optional filters for the disease catalogue endpoint. */
export class CatalogQueryDto {
  @IsOptional()
  @IsIn(CATALOG_DISEASE_STATUSES)
  status?: CatalogDiseaseStatus;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(CATALOG_SEARCH_MAX_LENGTH)
  search?: string;
}
