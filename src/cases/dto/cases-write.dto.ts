import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class LinkReferralDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  expectedVersion?: number;
}

export class FollowUpPlanInputDto {
  @IsIn(['Low', 'Medium', 'High'])
  priority!: string;

  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

export class RecordDiagnosisDto {
  @IsString()
  @IsNotEmpty()
  diseaseId!: string;

  @IsIn(['Low', 'Medium', 'High', 'Critical'])
  severity!: string;

  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  confirmedSymptomIds!: string[];

  @IsString()
  @IsNotEmpty()
  clinicalFindings!: string;

  @IsString()
  @IsNotEmpty()
  recommendedAction!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  expectedVersion!: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => FollowUpPlanInputDto)
  followUpPlan?: FollowUpPlanInputDto;

  @IsOptional()
  @IsBoolean()
  closeCase?: boolean;
}

export class CloseCaseDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  expectedVersion!: number;
}