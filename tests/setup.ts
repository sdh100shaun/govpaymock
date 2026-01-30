import { mockDataStore } from '../src/store';
import { resetConfig } from '../src/config/environment';
import { resetSecretsManagerClient, clearSecretsCache } from '../src/services/secretsManager';
import { resetS3Client, clearSchemaCache } from '../src/services/s3SchemaService';

// Set test environment
process.env.NODE_ENV = 'test';
process.env.AWS_REGION = 'eu-west-2';
process.env.SECRETS_MANAGER_SECRET_NAME = 'test-secret';
process.env.S3_BUCKET_NAME = 'test-bucket';
process.env.S3_SCHEMA_PREFIX = 'schemas/';
process.env.ENABLE_VALIDATION = 'true';
process.env.MOCK_DELAY_MS = '0';
process.env.LOG_LEVEL = 'error';

// Reset all state before each test
beforeEach(() => {
  mockDataStore.clear();
  resetConfig();
  resetSecretsManagerClient();
  resetS3Client();
  clearSecretsCache();
  clearSchemaCache();
});

// Clean up after all tests
afterAll(() => {
  mockDataStore.clear();
});
