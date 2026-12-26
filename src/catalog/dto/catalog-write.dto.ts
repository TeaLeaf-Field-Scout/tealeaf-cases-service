
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Equals,
  MaxLength,
  Min,
} from 'class-validator';

/** Input for creating a new disease or staging changes to an existing disease. */
export class SaveCatalogDraftDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  diseaseId?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  pathogen!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(24)
  category!: string;

  @IsString()
  @IsNotEmpty()
  summary!: string;

  @IsString()
  @IsNotEmpty()
  clinicalFindings!: string;

  @IsString()
  @IsNotEmpty()
  treatmentGuidance!: string;

  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  symptomIds!: string[];

  @IsOptional()
  @IsString()
  note?: string;
}

/** Input for publishing the currently staged catalogue version. */
export class PublishCatalogVersionDto {
  @IsString()
  @IsNotEmpty()
  releaseNotes!: string;

  @IsBoolean()
  @Equals(true)
  confirmPinnedUnchanged!: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  expectedVersion?: number;
}

/** Input for deactivating a disease from the catalogue. */
export class DeactivateDiseaseDto {
  @IsString()
  @IsNotEmpty()
  reason!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  expectedVersion?: number;
}
