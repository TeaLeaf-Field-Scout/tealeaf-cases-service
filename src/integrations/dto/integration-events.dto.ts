
import {
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class ReferralCreatedEventDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  eventId!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  referralId!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  observationId!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  estateId!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  divisionId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  suspectedDiseaseId?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  referredBy!: string;

  @IsDateString()
  referredAt!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
}

export class RevisionAppliedEventDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  eventId!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  observationId!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  revisionId!: string;

  @IsInt()
  @Min(1)
  revisionNumber!: number;

  @IsDateString()
  appliedAt!: string;
}

