import { S3Client, GetObjectCommand, ListObjectsV2Command } from '@aws-sdk/client-s3';
import { getConfig } from '../config/environment';

export interface SchemaTemplate {
  name: string;
  version: string;
  schema: Record<string, unknown>;
}

let s3Client: S3Client | null = null;
let cachedSchemas: Map<string, { value: SchemaTemplate; expiry: number }> = new Map();

const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes

function getS3Client(): S3Client {
  if (!s3Client) {
    const config = getConfig();
    s3Client = new S3Client({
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
  return s3Client;
}

async function streamToString(stream: NodeJS.ReadableStream): Promise<string> {
  const chunks: Uint8Array[] = [];
  for await (const chunk of stream) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  return Buffer.concat(chunks).toString('utf-8');
}

export async function getSchemaTemplate(schemaName: string): Promise<SchemaTemplate> {
  const cacheKey = schemaName;

  // Check cache first
  const cached = cachedSchemas.get(cacheKey);
  if (cached && cached.expiry > Date.now()) {
    return cached.value;
  }

  const config = getConfig();
  const client = getS3Client();
  const key = `${config.s3SchemaPrefix}${schemaName}.json`;

  try {
    const command = new GetObjectCommand({
      Bucket: config.s3BucketName,
      Key: key,
    });

    const response = await client.send(command);

    if (!response.Body) {
      throw new Error(`Schema ${schemaName} has no content`);
    }

    const bodyString = await streamToString(response.Body as NodeJS.ReadableStream);
    const schema = JSON.parse(bodyString) as SchemaTemplate;

    // Cache the schema
    cachedSchemas.set(cacheKey, {
      value: schema,
      expiry: Date.now() + CACHE_TTL_MS,
    });

    return schema;
  } catch (error) {
    console.error(`Failed to retrieve schema ${schemaName}:`, error);
    throw error;
  }
}

export async function listSchemaTemplates(): Promise<string[]> {
  const config = getConfig();
  const client = getS3Client();

  try {
    const command = new ListObjectsV2Command({
      Bucket: config.s3BucketName,
      Prefix: config.s3SchemaPrefix,
    });

    const response = await client.send(command);

    if (!response.Contents) {
      return [];
    }

    return response.Contents.filter((obj) => obj.Key?.endsWith('.json'))
      .map((obj) => {
        const key = obj.Key || '';
        // Remove prefix and .json extension
        return key
          .replace(config.s3SchemaPrefix, '')
          .replace('.json', '');
      })
      .filter((name) => name.length > 0);
  } catch (error) {
    console.error('Failed to list schema templates:', error);
    throw error;
  }
}

// Default schemas for when S3 is not available
export function getDefaultSchemas(): Record<string, SchemaTemplate> {
  return {
    payment: {
      name: 'payment',
      version: '1.0.0',
      schema: {
        type: 'object',
        required: ['amount', 'reference', 'description', 'return_url'],
        properties: {
          amount: { type: 'integer', minimum: 1, maximum: 10000000 },
          reference: { type: 'string', maxLength: 255 },
          description: { type: 'string', maxLength: 255 },
          return_url: { type: 'string', maxLength: 2000, format: 'uri' },
          email: { type: 'string', format: 'email' },
          language: { type: 'string', enum: ['en', 'cy'] },
          delayed_capture: { type: 'boolean' },
          moto: { type: 'boolean' },
          metadata: { type: 'object' },
        },
      },
    },
    refund: {
      name: 'refund',
      version: '1.0.0',
      schema: {
        type: 'object',
        required: ['amount'],
        properties: {
          amount: { type: 'integer', minimum: 1, maximum: 10000000 },
          refund_amount_available: { type: 'integer', minimum: 0 },
        },
      },
    },
    agreement: {
      name: 'agreement',
      version: '1.0.0',
      schema: {
        type: 'object',
        required: ['reference', 'description', 'user_identifier'],
        properties: {
          reference: { type: 'string', maxLength: 255 },
          description: { type: 'string', maxLength: 255 },
          user_identifier: { type: 'string', maxLength: 255 },
        },
      },
    },
    authorisation: {
      name: 'authorisation',
      version: '1.0.0',
      schema: {
        type: 'object',
        required: ['one_time_token', 'card_number', 'cvc', 'expiry_date', 'cardholder_name'],
        properties: {
          one_time_token: { type: 'string' },
          card_number: { type: 'string', pattern: '^[0-9]{12,19}$' },
          cvc: { type: 'string', pattern: '^[0-9]{3,4}$' },
          expiry_date: { type: 'string', pattern: '^(0[1-9]|1[0-2])/[0-9]{2}$' },
          cardholder_name: { type: 'string', maxLength: 255 },
        },
      },
    },
  };
}

export function clearSchemaCache(): void {
  cachedSchemas.clear();
}

export function resetS3Client(): void {
  s3Client = null;
  cachedSchemas.clear();
}
