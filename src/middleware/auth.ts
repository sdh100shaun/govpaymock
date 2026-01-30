import type { APIGatewayProxyEvent } from 'aws-lambda';
import { getApiKeyConfig, validateApiKey, isTestApiKey } from '../services/secretsManager';
import type { ApiErrorResponse } from '../types';

export interface AuthContext {
  apiKey: string;
  isTestKey: boolean;
}

export interface AuthResult {
  success: boolean;
  context?: AuthContext;
  error?: {
    statusCode: number;
    body: ApiErrorResponse;
  };
}

export async function authenticateRequest(event: APIGatewayProxyEvent): Promise<AuthResult> {
  const authHeader = event.headers['Authorization'] || event.headers['authorization'];

  if (!authHeader) {
    return {
      success: false,
      error: {
        statusCode: 401,
        body: {
          code: 'P0401',
          description: 'Credentials are required to access this resource',
        },
      },
    };
  }

  // Check for Bearer token format
  if (!authHeader.startsWith('Bearer ')) {
    return {
      success: false,
      error: {
        statusCode: 401,
        body: {
          code: 'P0401',
          description: 'Invalid Authorization header format. Expected: Bearer <api_key>',
        },
      },
    };
  }

  const apiKey = authHeader.slice(7); // Remove 'Bearer ' prefix

  if (!apiKey) {
    return {
      success: false,
      error: {
        statusCode: 401,
        body: {
          code: 'P0401',
          description: 'API key is missing',
        },
      },
    };
  }

  try {
    const apiKeyConfig = await getApiKeyConfig();

    if (!validateApiKey(apiKey, apiKeyConfig)) {
      return {
        success: false,
        error: {
          statusCode: 401,
          body: {
            code: 'P0401',
            description: 'Invalid API key',
          },
        },
      };
    }

    return {
      success: true,
      context: {
        apiKey,
        isTestKey: isTestApiKey(apiKey, apiKeyConfig),
      },
    };
  } catch (error) {
    console.error('Authentication error:', error);
    return {
      success: false,
      error: {
        statusCode: 500,
        body: {
          code: 'P0999',
          description: 'Internal server error during authentication',
        },
      },
    };
  }
}
