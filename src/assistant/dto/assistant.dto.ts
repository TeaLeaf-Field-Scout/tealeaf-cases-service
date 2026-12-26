
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class SendAiPromptDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  prompt!: string;

  @IsOptional()
  @IsString()
  caseId?: string;

  @IsOptional()
  @IsString()
  diseaseId?: string;
}

export class AiAdvisoryResponseDto {
  answer!: string;
  citations!: string[];
  degraded!: boolean;
}
