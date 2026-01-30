import type { APIGatewayProxyEvent, Context } from 'aws-lambda';
import { handler } from '../../src/index';
import * as authModule from '../../src/middleware/auth';

// Mock the auth module
jest.mock('../../src/middleware/auth');

const mockedAuth = authModule as jest.Mocked<typeof authModule>;

const createMockEvent = (
  method: string,
  path: string,
  body?: unknown,
  queryStringParameters?: Record<string, string>
): APIGatewayProxyEvent => ({
  httpMethod: method,
  path,
  body: body ? JSON.stringify(body) : null,
  queryStringParameters: queryStringParameters || null,
  headers: {
    Authorization: 'Bearer test_api_key',
    'Content-Type': 'application/json',
  },
  multiValueHeaders: {},
  isBase64Encoded: false,
  pathParameters: null,
  multiValueQueryStringParameters: null,
  stageVariables: null,
  requestContext: {} as APIGatewayProxyEvent['requestContext'],
  resource: '',
});

const mockContext: Context = {
  callbackWaitsForEmptyEventLoop: false,
  functionName: 'test',
  functionVersion: '1',
  invokedFunctionArn: 'arn:aws:lambda:eu-west-2:123456789:function:test',
  memoryLimitInMB: '128',
  awsRequestId: 'test-request-id',
  logGroupName: '/aws/lambda/test',
  logStreamName: 'test-stream',
  getRemainingTimeInMillis: () => 30000,
  done: () => {},
  fail: () => {},
  succeed: () => {},
};

describe('Lambda Handler', () => {
  beforeEach(() => {
    // Reset and setup mock before each test
    mockedAuth.authenticateRequest.mockResolvedValue({
      success: true,
      context: {
        apiKey: 'test_api_key',
        isTestKey: true,
      },
    });
  });

  describe('CORS', () => {
    it('should handle OPTIONS preflight request', async () => {
      const event = createMockEvent('OPTIONS', '/v1/payments');

      const result = await handler(event, mockContext);

      expect(result.statusCode).toBe(200);
      expect(result.headers).toHaveProperty('Access-Control-Allow-Origin', '*');
      expect(result.headers).toHaveProperty('Access-Control-Allow-Methods');
    });
  });

  describe('Routing', () => {
    it('should return 404 for unknown routes', async () => {
      const event = createMockEvent('GET', '/v1/unknown');

      const result = await handler(event, mockContext);

      expect(result.statusCode).toBe(404);
      const body = JSON.parse(result.body);
      expect(body).toHaveProperty('code', 'P0000');
    });

    it('should route to createPayment handler', async () => {
      const event = createMockEvent('POST', '/v1/payments', {
        amount: 10000,
        reference: 'TEST-REF',
        description: 'Test payment',
        return_url: 'https://example.com/return',
      });

      const result = await handler(event, mockContext);

      expect(result.statusCode).toBe(201);
      const body = JSON.parse(result.body);
      expect(body).toHaveProperty('payment_id');
    });

    it('should route to searchPayments handler', async () => {
      const event = createMockEvent('GET', '/v1/payments');

      const result = await handler(event, mockContext);

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.body);
      expect(body).toHaveProperty('total');
      expect(body).toHaveProperty('results');
    });

    it('should route to getPayment handler with path parameter', async () => {
      // First create a payment
      const createEvent = createMockEvent('POST', '/v1/payments', {
        amount: 10000,
        reference: 'TEST-REF',
        description: 'Test payment',
        return_url: 'https://example.com/return',
      });
      const createResult = await handler(createEvent, mockContext);
      const paymentId = JSON.parse(createResult.body).payment_id;

      // Then get it
      const getEvent = createMockEvent('GET', `/v1/payments/${paymentId}`);
      const result = await handler(getEvent, mockContext);

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.body);
      expect(body).toHaveProperty('payment_id', paymentId);
    });

    it('should route to cancelPayment handler', async () => {
      // First create a payment
      const createEvent = createMockEvent('POST', '/v1/payments', {
        amount: 10000,
        reference: 'TEST-REF',
        description: 'Test payment',
        return_url: 'https://example.com/return',
      });
      const createResult = await handler(createEvent, mockContext);
      const paymentId = JSON.parse(createResult.body).payment_id;

      // Then cancel it
      const cancelEvent = createMockEvent('POST', `/v1/payments/${paymentId}/cancel`);
      const result = await handler(cancelEvent, mockContext);

      expect(result.statusCode).toBe(204);
    });

    it('should route to createAgreement handler', async () => {
      const event = createMockEvent('POST', '/v1/agreements', {
        reference: 'AGREEMENT-REF',
        description: 'Test agreement',
        user_identifier: 'user-123',
      });

      const result = await handler(event, mockContext);

      expect(result.statusCode).toBe(201);
      const body = JSON.parse(result.body);
      expect(body).toHaveProperty('agreement_id');
    });

    it('should route to searchDisputes handler', async () => {
      const event = createMockEvent('GET', '/v1/disputes');

      const result = await handler(event, mockContext);

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.body);
      expect(body).toHaveProperty('total');
      expect(body).toHaveProperty('results');
    });

    it('should route to searchRefunds handler', async () => {
      const event = createMockEvent('GET', '/v1/refunds');

      const result = await handler(event, mockContext);

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.body);
      expect(body).toHaveProperty('total');
    });
  });

  describe('Query Parameters', () => {
    it('should parse query parameters for search', async () => {
      // Create payments first
      await handler(
        createMockEvent('POST', '/v1/payments', {
          amount: 10000,
          reference: 'SPECIFIC-REF',
          description: 'Test payment',
          return_url: 'https://example.com/return',
        }),
        mockContext
      );

      const event = createMockEvent('GET', '/v1/payments', undefined, {
        reference: 'SPECIFIC-REF',
      });

      const result = await handler(event, mockContext);

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.body);
      expect(body.total).toBe(1);
    });

    it('should handle pagination parameters', async () => {
      // Create multiple payments
      for (let i = 0; i < 5; i++) {
        await handler(
          createMockEvent('POST', '/v1/payments', {
            amount: 10000,
            reference: `REF-${i}`,
            description: 'Test payment',
            return_url: 'https://example.com/return',
          }),
          mockContext
        );
      }

      const event = createMockEvent('GET', '/v1/payments', undefined, {
        page: '1',
        display_size: '2',
      });

      const result = await handler(event, mockContext);

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.body);
      expect(body.count).toBe(2);
      expect(body.page).toBe(1);
    });
  });

  describe('Error Handling', () => {
    it('should return 400 for invalid JSON body', async () => {
      const event: APIGatewayProxyEvent = {
        ...createMockEvent('POST', '/v1/payments'),
        body: 'not-valid-json',
      };

      const result = await handler(event, mockContext);

      expect(result.statusCode).toBe(400);
    });

    it('should return validation errors for invalid request', async () => {
      const event = createMockEvent('POST', '/v1/payments', {
        // Missing required fields
        amount: -100,
      });

      const result = await handler(event, mockContext);

      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body).toHaveProperty('errors');
    });
  });

  describe('Mock Endpoints', () => {
    it('should simulate payment completion via mock endpoint', async () => {
      // Create a payment
      const createEvent = createMockEvent('POST', '/v1/payments', {
        amount: 10000,
        reference: 'TEST-REF',
        description: 'Test payment',
        return_url: 'https://example.com/return',
      });
      const createResult = await handler(createEvent, mockContext);
      const paymentId = JSON.parse(createResult.body).payment_id;

      // Simulate completion
      const completeEvent = createMockEvent(
        'POST',
        `/v1/mock/payments/${paymentId}/complete`,
        { success: true }
      );
      const result = await handler(completeEvent, mockContext);

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.body);
      expect(body.state.status).toBe('success');
    });
  });
});
