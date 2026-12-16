import { plainToInstance, Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
  MinLength,
  validateSync,
} from 'class-validator';

enum Environment {
  Development = 'development',
  Production = 'production',
  Test = 'test',
}

class EnvironmentVariables {
  @IsOptional()
  @IsEnum(Environment)
  NODE_ENV?: Environment;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT?: number;

  @IsString()
  @IsNotEmpty()
  MONGODB_URI!: string;

  @IsString()
  @IsNotEmpty()
  TYPESAFE_API_KEY!: string;

  @IsString()
  @IsNotEmpty()
  JEV_MODEL!: string;

  @IsString()
  @IsNotEmpty()
  GOOGLE_API_KEY!: string;

  @IsString()
  @IsNotEmpty()
  GEMINI_MODEL!: string;

  @IsString()
  @IsNotEmpty()
  AGENT_MODEL!: string;

  @IsString()
  @IsNotEmpty()
  PRODUCT_SEARCH_MODEL!: string;

  @IsOptional()
  @IsBoolean()
  LANGSMITH_TRACING?: boolean;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  LANGSMITH_ENDPOINT?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  LANGSMITH_API_KEY?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  LANGSMITH_PROJECT?: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(32)
  JWT_SECRET!: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  JWT_EXPIRES_IN?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  APP_URL?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(168)
  EMAIL_VERIFICATION_TTL_HOURS?: number;

  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(1440)
  PASSWORD_RESET_TTL_MINUTES?: number;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  SMTP_HOST?: string;

  @IsOptional()
  @Transform(({ value }) => (value === '' || value === undefined ? undefined : Number(value)))
  @IsInt()
  @Min(1)
  @Max(65535)
  SMTP_PORT?: number;

  @IsOptional()
  @IsBoolean()
  SMTP_SECURE?: boolean;

  @IsOptional()
  @IsString()
  SMTP_USER?: string;

  @IsOptional()
  @IsString()
  SMTP_PASS?: string;

  @IsOptional()
  @IsString()
  SMTP_FROM?: string;
}

export function validateEnv(config: Record<string, unknown>) {
  const validated = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });
  const errors = validateSync(validated);
  if (errors.length > 0) {
    throw new Error(errors.toString());
  }
  return validated;
}