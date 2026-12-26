import { plainToInstance, Type } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsString,
  IsOptional,
  IsUrl,
  Max,
  Min,
  validateSync,
} from 'class-validator';

const MIN_PORT = 1;
const MAX_PORT = 65535;
const DEFAULT_PORT = 3004;

export enum AuthMode {
  DEV_HEADERS = 'dev_headers',
  JWT = 'jwt',
}

class EnvironmentVariables {
  @Type(() => Number)
  @IsInt()
  @Min(MIN_PORT)
  @Max(MAX_PORT)
  PORT = DEFAULT_PORT;

  @IsString()
  @IsNotEmpty()
  DATABASE_URL!: string;

  @IsUrl({ require_tld: false })
  WEB_ORIGIN!: string;

  @IsEnum(AuthMode)
  AUTH_MODE = AuthMode.DEV_HEADERS;

  @IsString()
  @IsNotEmpty()
  JWT_ISSUER!: string;

  @IsString()
  @IsNotEmpty()
  JWT_AUDIENCE!: string;

  @IsUrl({ require_tld: false })
  IDENTITY_JWKS_URL!: string;

  @IsOptional()
  @IsUrl({ require_tld: false })
  CAPTURE_API_URL?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(60000)
  CAPTURE_TIMEOUT_MS = 5000;

  @IsIn(['development', 'test', 'production'])
  NODE_ENV = 'development';

  @IsOptional()
  @IsString()
  INTERNAL_SERVICE_TOKEN?: string;


  @IsOptional()
  @IsString()
  GEMINI_API_KEY?: string;

  @IsOptional()
  @IsString()
  GEMINI_MODEL = 'gemini-2.5-flash';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(60000)
  AI_TIMEOUT_MS = 8000;

}

/**
 * Validates required runtime environment variables at startup so the service
 * fails fast on missing or malformed configuration.
 */
export function validateEnvironment(
  config: Record<string, unknown>,
): EnvironmentVariables {
  const validated = plainToInstance(EnvironmentVariables, config);
  const errors = validateSync(validated, { skipMissingProperties: false });

  if (errors.length > 0) {
    const messages = errors
      .map((error) => Object.values(error.constraints ?? {}).join(', '))
      .join('; ');
    throw new Error(`Environment validation failed: ${messages}`);
  }

  return validated;
}
