import {
  SecretsManagerClient,
  GetSecretValueCommand,
  GetSecretValueCommandOutput,
} from '@aws-sdk/client-secrets-manager';
import { getConfig } from '../config/environment';

export interface ApiKeyConfig {
  apiKeys: string[];
  testApiKeys?: string[];
}

let secretsManagerClient: SecretsManagerClient | null = null;
let cachedSecrets: Map<string, { value: string; expiry: number }> = new Map();

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

function getSecretsManagerClient(): SecretsManagerClient {
  if (!secretsManagerClient) {
    const config = getConfig();
    secretsManagerClient = new SecretsManagerClient({
      region: config.awsRegion,
      ...(config.awsAccessKeyId &&
        config.awsSecretAccessKey && {
          credentials: {
            accessKeyId: config.awsAccessKeyId,
            secretAccessKey: config.awsSecretAccessKey,
          },
        }),
    });
  }
  return secretsManagerClient;
}

export async function getSecret(secretName: string): Promise<string> {
  // Check cache first
  const cached = cachedSecrets.get(secretName);
  if (cached && cached.expiry > Date.now()) {
    return cached.value;
  }

  const client = getSecretsManagerClient();
  const command = new GetSecretValueCommand({ SecretId: secretName });

  try {
    const response: GetSecretValueCommandOutput = await client.send(command);

    if (response.SecretString) {
      // Cache the secret
      cachedSecrets.set(secretName, {
        value: response.SecretString,
        expiry: Date.now() + CACHE_TTL_MS,
      });
      return response.SecretString;
    }

    throw new Error(`Secret ${secretName} does not contain a string value`);
  } catch (error) {
    console.error(`Failed to retrieve secret ${secretName}:`, error);
    throw error;
  }
}

export async function getApiKeyConfig(): Promise<ApiKeyConfig> {
  const config = getConfig();

  try {
    const secretValue = await getSecret(config.secretsManagerSecretName);
    const parsed = JSON.parse(secretValue) as ApiKeyConfig;

    // Validate the structure
    if (!parsed.apiKeys || !Array.isArray(parsed.apiKeys)) {
      throw new Error('Invalid API key configuration: missing apiKeys array');
    }

    return parsed;
  } catch (error) {
    console.error('Failed to get API key configuration:', error);

    // Return default test configuration for development
    if (config.nodeEnv === 'development' || config.nodeEnv === 'test') {
      console.warn('Using default test API keys');
      return {
        apiKeys: ['test_api_key_live_xxxxxxxxxxxxxxxxxxxxxxxxxxxxx'],
        testApiKeys: ['test_api_key_test_xxxxxxxxxxxxxxxxxxxxxxxxxxxxx'],
      };
    }

    throw error;
  }
}

export function validateApiKey(apiKey: string, apiKeyConfig: ApiKeyConfig): boolean {
  const allKeys = [...apiKeyConfig.apiKeys, ...(apiKeyConfig.testApiKeys || [])];
  return allKeys.includes(apiKey);
}

export function isTestApiKey(apiKey: string, apiKeyConfig: ApiKeyConfig): boolean {
  return apiKeyConfig.testApiKeys?.includes(apiKey) || false;
}

export function clearSecretsCache(): void {
  cachedSecrets.clear();
}

export function resetSecretsManagerClient(): void {
  secretsManagerClient = null;
  cachedSecrets.clear();
}
