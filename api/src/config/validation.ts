import { plainToInstance } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Min,
  validateSync,
} from 'class-validator';

/**
 * Environment contract for local and containerized runs.
 * Required vars must be present; optional vars mirror api/.env.example.
 */
class EnvironmentVariables {
  @IsString()
  @IsNotEmpty()
  DATABASE_URL!: string;

  @IsString()
  @IsNotEmpty()
  JWT_ACCESS_SECRET!: string;

  @IsString()
  @IsNotEmpty()
  JWT_REFRESH_SECRET!: string;

  @IsOptional()
  @IsString()
  NODE_ENV?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  PORT?: number;

  @IsOptional()
  @IsString()
  APP_NAME?: string;

  @IsOptional()
  @IsString()
  APP_URL?: string;

  @IsOptional()
  @IsString()
  API_PREFIX?: string;

  @IsOptional()
  @IsString()
  LOG_LEVEL?: string;

  @IsOptional()
  @IsString()
  REDIS_HOST?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  REDIS_PORT?: number;

  @IsOptional()
  @IsString()
  REDIS_PASSWORD?: string;

  @IsOptional()
  @IsString()
  REDIS_URL?: string;

  @IsOptional()
  @IsString()
  JWT_ACCESS_EXPIRES_IN?: string;

  @IsOptional()
  @IsString()
  JWT_REFRESH_EXPIRES_IN?: string;

  @IsOptional()
  @IsInt()
  @Min(4)
  BCRYPT_ROUNDS?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  THROTTLE_TTL_MS?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  THROTTLE_LIMIT?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  AUTH_THROTTLE_LIMIT?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  ALIAS_LENGTH?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  MAX_URL_LENGTH?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  SOFT_DELETE_RETENTION_DAYS?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  CACHE_TTL_SECONDS?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  QUOTA_ACTIVE_LINKS?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  QUOTA_CREATES_PER_DAY?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  QUOTA_API_KEYS?: number;
}

export const validationSchema = {
  validate: (config: Record<string, unknown>) => {
    const validated = plainToInstance(EnvironmentVariables, config, {
      enableImplicitConversion: true,
    });
    const errors = validateSync(validated, { skipMissingProperties: false });
    if (errors.length > 0) {
      throw new Error(errors.toString());
    }
    return config;
  },
};
