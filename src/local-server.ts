/**
 * Local development server that simulates API Gateway for the Lambda handler.
 * Run with: npm run dev
 */

import express, { Request, Response, NextFunction } from 'express';
import { handler } from './index';
import type { APIGatewayProxyEvent, Context } from 'aws-lambda';
import { getConfig } from './config/environment';

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware to parse JSON bodies
app.use(express.json());

// Request logging middleware
app.use((req: Request, _res: Response, next: NextFunction) => {
  console.log(`${new Date().toISOString()} ${req.method} ${req.path}`);
  next();
});

// Convert Express request to API Gateway event format
function createApiGatewayEvent(req: Request): APIGatewayProxyEvent {
  return {
    httpMethod: req.method,
    path: req.path,
    body: req.body ? JSON.stringify(req.body) : null,
    headers: req.headers as Record<string, string>,
    multiValueHeaders: {},
    queryStringParameters: req.query as Record<string, string> | null,
    multiValueQueryStringParameters: null,
    pathParameters: null,
    stageVariables: null,
    requestContext: {
      accountId: 'local',
      apiId: 'local',
      authorizer: null,
      protocol: 'HTTP/1.1',
      httpMethod: req.method,
      identity: {
        accessKey: null,
        accountId: null,
        apiKey: null,
        apiKeyId: null,
        caller: null,
        clientCert: null,
        cognitoAuthenticationProvider: null,
        cognitoAuthenticationType: null,
        cognitoIdentityId: null,
        cognitoIdentityPoolId: null,
        principalOrgId: null,
        sourceIp: req.ip || '127.0.0.1',
        user: null,
        userAgent: req.get('User-Agent') || null,
        userArn: null,
      },
      path: req.path,
      stage: 'local',
      requestId: `local-${Date.now()}`,
      requestTimeEpoch: Date.now(),
      resourceId: 'local',
      resourcePath: req.path,
    },
    resource: req.path,
    isBase64Encoded: false,
  };
}

// Create mock Lambda context
function createLambdaContext(): Context {
  return {
    callbackWaitsForEmptyEventLoop: false,
    functionName: 'govuk-pay-mock-local',
    functionVersion: '1',
    invokedFunctionArn: 'arn:aws:lambda:local:000000000000:function:govuk-pay-mock-local',
    memoryLimitInMB: '256',
    awsRequestId: `local-${Date.now()}`,
    logGroupName: '/aws/lambda/govuk-pay-mock-local',
    logStreamName: 'local',
    getRemainingTimeInMillis: (): number => 30000,
    done: (): void => {},
    fail: (): void => {},
    succeed: (): void => {},
  };
}

// Route all requests through the Lambda handler
app.all('*', async (req: Request, res: Response) => {
  try {
    const event = createApiGatewayEvent(req);
    const context = createLambdaContext();

    const result = await handler(event, context);

    // Set response headers
    if (result.headers) {
      Object.entries(result.headers).forEach(([key, value]) => {
        if (value !== undefined) {
          res.setHeader(key, value.toString());
        }
      });
    }

    // Send response
    res.status(result.statusCode);
    if (result.body) {
      res.send(result.body);
    } else {
      res.end();
    }
  } catch (error) {
    console.error('Error handling request:', error);
    res.status(500).json({
      code: 'P0999',
      description: 'Internal server error',
    });
  }
});

// Start the server
app.listen(PORT, () => {
  const config = getConfig();
  console.log('');
  console.log('='.repeat(60));
  console.log('  GOV.UK Pay Mock API Server');
  console.log('='.repeat(60));
  console.log('');
  console.log(`  Server running at: http://localhost:${PORT}`);
  console.log(`  Environment: ${config.nodeEnv}`);
  console.log(`  Validation: ${config.enableValidation ? 'enabled' : 'disabled'}`);
  console.log('');
  console.log('  Available endpoints:');
  console.log('  ─────────────────────────────────────────────────────────');
  console.log('  Payments:');
  console.log('    POST   /v1/payments              Create a payment');
  console.log('    GET    /v1/payments              Search payments');
  console.log('    GET    /v1/payments/:id          Get payment');
  console.log('    POST   /v1/payments/:id/cancel   Cancel payment');
  console.log('    POST   /v1/payments/:id/capture  Capture payment');
  console.log('    GET    /v1/payments/:id/events   Get payment events');
  console.log('');
  console.log('  Refunds:');
  console.log('    POST   /v1/payments/:id/refunds        Create refund');
  console.log('    GET    /v1/payments/:id/refunds        Get payment refunds');
  console.log('    GET    /v1/payments/:id/refunds/:rid   Get refund');
  console.log('    GET    /v1/refunds                     Search refunds');
  console.log('');
  console.log('  Agreements:');
  console.log('    POST   /v1/agreements              Create agreement');
  console.log('    GET    /v1/agreements              Search agreements');
  console.log('    GET    /v1/agreements/:id          Get agreement');
  console.log('    POST   /v1/agreements/:id/cancel   Cancel agreement');
  console.log('');
  console.log('  Other:');
  console.log('    GET    /v1/disputes                Search disputes');
  console.log('    POST   /v1/auth                    MOTO authorisation');
  console.log('');
  console.log('  Mock/Test endpoints:');
  console.log('    POST   /v1/mock/payments/:id/complete   Simulate payment');
  console.log('    POST   /v1/mock/payments/:id/token      Create MOTO token');
  console.log('    POST   /v1/mock/agreements/:id/activate Activate agreement');
  console.log('');
  console.log('  Test API key: test_api_key_test_xxxxxxxxxxxxxxxxxxxxxxxxxxxxx');
  console.log('');
  console.log('='.repeat(60));
  console.log('');
});
