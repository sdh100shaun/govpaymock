import dotenv from 'dotenv';
import path from 'path';

// Load environment variables from .env file
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

export interface EnvironmentConfig {
  // AWS Configuration
  awsRegion: string;
  awsAccessKeyId?: string;
  awsSecretAccessKey?: string;

  // Secrets Manager
  secretsManagerSecretName: string;

  // S3 Configuration
  s3BucketName: string;
  s3SchemaPrefix: string;

  // Application Configuration
  nodeEnv: string;
  logLevel: string;

  // Mock Configuration
  mockDelayMs: number;
  enableValidation: boolean;
}

function getEnvVar(key: string, defaultValue?: string): string {
  const value = process.env[key];
  if (value === undefined) {
    if (defaultValue !== undefined) {
      return defaultValue;
    }
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

function getEnvVarOptional(key: string): string | undefined {
  return process.env[key];
}

function getEnvVarAsNumber(key: string, defaultValue: number): number {
  const value = process.env[key];
  if (value === undefined) {
    return defaultValue;
  }
  const parsed = parseInt(value, 10);
  if (isNaN(parsed)) {
    throw new Error(`Environment variable ${key} must be a number`);
  }
  return parsed;
}

function getEnvVarAsBoolean(key: string, defaultValue: boolean): boolean {
  const value = process.env[key];
  if (value === undefined) {
    return defaultValue;
  }
  return value.toLowerCase() === 'true' || value === '1';
}

export function loadConfig(): EnvironmentConfig {
  return {
    // AWS Configuration
    awsRegion: getEnvVar('AWS_REGION', 'eu-west-2'),
    awsAccessKeyId: getEnvVarOptional('AWS_ACCESS_KEY_ID'),
    awsSecretAccessKey: getEnvVarOptional('AWS_SECRET_ACCESS_KEY'),

    // Secrets Manager
    secretsManagerSecretName: getEnvVar(
      'SECRETS_MANAGER_SECRET_NAME',
      'govuk-pay-mock/api-keys'
    ),

    // S3 Configuration
    s3BucketName: getEnvVar('S3_BUCKET_NAME', 'govuk-pay-mock-schemas'),
    s3SchemaPrefix: getEnvVar('S3_SCHEMA_PREFIX', 'schemas/'),

    // Application Configuration
    nodeEnv: getEnvVar('NODE_ENV', 'development'),
    logLevel: getEnvVar('LOG_LEVEL', 'info'),

    // Mock Configuration
    mockDelayMs: getEnvVarAsNumber('MOCK_DELAY_MS', 0),
    enableValidation: getEnvVarAsBoolean('ENABLE_VALIDATION', true),
  };
}

// Singleton config instance
let configInstance: EnvironmentConfig | null = null;

export function getConfig(): EnvironmentConfig {
  if (!configInstance) {
    configInstance = loadConfig();
  }
  return configInstance;
}

export function resetConfig(): void {
  configInstance = null;
}
