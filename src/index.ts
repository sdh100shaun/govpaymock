import type {
  APIGatewayProxyEvent,
  APIGatewayProxyResult,
  Context,
} from 'aws-lambda';
import { getConfig } from './config/environment';
import { authenticateRequest } from './middleware/auth';
import {
  createPayment,
  getPayment,
  searchPayments,
  cancelPayment,
  capturePayment,
  getPaymentEvents,
  simulatePaymentCompletion,
} from './handlers/payments';
import {
  createRefund,
  getRefund,
  getPaymentRefunds,
  searchRefunds,
} from './handlers/refunds';
import {
  createAgreement,
  getAgreement,
  searchAgreements,
  cancelAgreement,
  activateAgreement,
} from './handlers/agreements';
import { searchDisputes } from './handlers/disputes';
import { authorisePayment, createOneTimeToken } from './handlers/moto';
import type {
  CreatePaymentRequest,
  CreateRefundRequest,
  CreateAgreementRequest,
  AuthorisationRequest,
  SearchPaymentsQuery,
  SearchRefundsQuery,
  SearchAgreementsQuery,
  SearchDisputesQuery,
} from './types';

interface RouteMatch {
  handler: string;
  params: Record<string, string>;
}

// Route definitions
const routes: {
  method: string;
  pattern: RegExp;
  handler: string;
  paramNames: string[];
}[] = [
  // Payments
  { method: 'POST', pattern: /^\/v1\/payments$/, handler: 'createPayment', paramNames: [] },
  { method: 'GET', pattern: /^\/v1\/payments$/, handler: 'searchPayments', paramNames: [] },
  {
    method: 'GET',
    pattern: /^\/v1\/payments\/([^/]+)$/,
    handler: 'getPayment',
    paramNames: ['paymentId'],
  },
  {
    method: 'POST',
    pattern: /^\/v1\/payments\/([^/]+)\/cancel$/,
    handler: 'cancelPayment',
    paramNames: ['paymentId'],
  },
  {
    method: 'POST',
    pattern: /^\/v1\/payments\/([^/]+)\/capture$/,
    handler: 'capturePayment',
    paramNames: ['paymentId'],
  },
  {
    method: 'GET',
    pattern: /^\/v1\/payments\/([^/]+)\/events$/,
    handler: 'getPaymentEvents',
    paramNames: ['paymentId'],
  },
  // Payment Refunds
  {
    method: 'POST',
    pattern: /^\/v1\/payments\/([^/]+)\/refunds$/,
    handler: 'createRefund',
    paramNames: ['paymentId'],
  },
  {
    method: 'GET',
    pattern: /^\/v1\/payments\/([^/]+)\/refunds$/,
    handler: 'getPaymentRefunds',
    paramNames: ['paymentId'],
  },
  {
    method: 'GET',
    pattern: /^\/v1\/payments\/([^/]+)\/refunds\/([^/]+)$/,
    handler: 'getRefund',
    paramNames: ['paymentId', 'refundId'],
  },
  // Refunds Search
  { method: 'GET', pattern: /^\/v1\/refunds$/, handler: 'searchRefunds', paramNames: [] },
  // Agreements
  {
    method: 'POST',
    pattern: /^\/v1\/agreements$/,
    handler: 'createAgreement',
    paramNames: [],
  },
  {
    method: 'GET',
    pattern: /^\/v1\/agreements$/,
    handler: 'searchAgreements',
    paramNames: [],
  },
  {
    method: 'GET',
    pattern: /^\/v1\/agreements\/([^/]+)$/,
    handler: 'getAgreement',
    paramNames: ['agreementId'],
  },
  {
    method: 'POST',
    pattern: /^\/v1\/agreements\/([^/]+)\/cancel$/,
    handler: 'cancelAgreement',
    paramNames: ['agreementId'],
  },
  // Disputes
  { method: 'GET', pattern: /^\/v1\/disputes$/, handler: 'searchDisputes', paramNames: [] },
  // MOTO
  { method: 'POST', pattern: /^\/v1\/auth$/, handler: 'authorisePayment', paramNames: [] },
  // Test/Mock endpoints (for testing purposes)
  {
    method: 'POST',
    pattern: /^\/v1\/mock\/payments\/([^/]+)\/complete$/,
    handler: 'simulatePaymentCompletion',
    paramNames: ['paymentId'],
  },
  {
    method: 'POST',
    pattern: /^\/v1\/mock\/payments\/([^/]+)\/token$/,
    handler: 'createToken',
    paramNames: ['paymentId'],
  },
  {
    method: 'POST',
    pattern: /^\/v1\/mock\/agreements\/([^/]+)\/activate$/,
    handler: 'activateAgreement',
    paramNames: ['agreementId'],
  },
];

function matchRoute(method: string, path: string): RouteMatch | null {
  for (const route of routes) {
    if (route.method !== method) continue;

    const match = path.match(route.pattern);
    if (match) {
      const params: Record<string, string> = {};
      route.paramNames.forEach((name, index) => {
        const value = match[index + 1];
        if (value) {
          params[name] = value;
        }
      });
      return { handler: route.handler, params };
    }
  }
  return null;
}

function parseBody<T>(body: string | null): T | null {
  if (!body) return null;
  try {
    return JSON.parse(body) as T;
  } catch {
    return null;
  }
}

function parseQueryParams<T>(params: Record<string, string | undefined> | null): T {
  if (!params) return {} as T;

  const result: Record<string, string | number | undefined> = {};
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined) continue;

    // Convert numeric fields
    if (['page', 'display_size', 'amount'].includes(key)) {
      const num = parseInt(value, 10);
      if (!isNaN(num)) {
        result[key] = num;
      }
    } else {
      result[key] = value;
    }
  }
  return result as T;
}

function createResponse(statusCode: number, body: unknown): APIGatewayProxyResult {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type,Authorization',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    },
    body: body === null ? '' : JSON.stringify(body),
  };
}

export async function handler(
  event: APIGatewayProxyEvent,
  _context: Context
): Promise<APIGatewayProxyResult> {
  // Initialize config
  getConfig();

  const method = event.httpMethod;
  const path = event.path;

  console.log(`${method} ${path}`);

  // Handle CORS preflight
  if (method === 'OPTIONS') {
    return createResponse(200, null);
  }

  // Authenticate request
  const authResult = await authenticateRequest(event);
  if (!authResult.success && authResult.error) {
    return createResponse(authResult.error.statusCode, authResult.error.body);
  }

  // Match route
  const routeMatch = matchRoute(method, path);
  if (!routeMatch) {
    return createResponse(404, {
      code: 'P0000',
      description: 'Not found',
    });
  }

  try {
    const { handler: handlerName, params } = routeMatch;

    // Execute handler
    let result;
    switch (handlerName) {
      // Payments
      case 'createPayment': {
        const body = parseBody<CreatePaymentRequest>(event.body);
        if (!body) {
          return createResponse(400, {
            code: 'P0100',
            description: 'Invalid request body',
          });
        }
        result = await createPayment(body);
        break;
      }
      case 'searchPayments': {
        const query = parseQueryParams<SearchPaymentsQuery>(event.queryStringParameters);
        result = await searchPayments(query);
        break;
      }
      case 'getPayment': {
        result = await getPayment(params['paymentId'] || '');
        break;
      }
      case 'cancelPayment': {
        result = await cancelPayment(params['paymentId'] || '');
        break;
      }
      case 'capturePayment': {
        result = await capturePayment(params['paymentId'] || '');
        break;
      }
      case 'getPaymentEvents': {
        result = await getPaymentEvents(params['paymentId'] || '');
        break;
      }
      // Refunds
      case 'createRefund': {
        const body = parseBody<CreateRefundRequest>(event.body);
        if (!body) {
          return createResponse(400, {
            code: 'P0600',
            description: 'Invalid request body',
          });
        }
        result = await createRefund(params['paymentId'] || '', body);
        break;
      }
      case 'getPaymentRefunds': {
        result = await getPaymentRefunds(params['paymentId'] || '');
        break;
      }
      case 'getRefund': {
        result = await getRefund(params['paymentId'] || '', params['refundId'] || '');
        break;
      }
      case 'searchRefunds': {
        const query = parseQueryParams<SearchRefundsQuery>(event.queryStringParameters);
        result = await searchRefunds(query);
        break;
      }
      // Agreements
      case 'createAgreement': {
        const body = parseBody<CreateAgreementRequest>(event.body);
        if (!body) {
          return createResponse(400, {
            code: 'P2000',
            description: 'Invalid request body',
          });
        }
        result = await createAgreement(body);
        break;
      }
      case 'searchAgreements': {
        const query = parseQueryParams<SearchAgreementsQuery>(event.queryStringParameters);
        result = await searchAgreements(query);
        break;
      }
      case 'getAgreement': {
        result = await getAgreement(params['agreementId'] || '');
        break;
      }
      case 'cancelAgreement': {
        result = await cancelAgreement(params['agreementId'] || '');
        break;
      }
      // Disputes
      case 'searchDisputes': {
        const query = parseQueryParams<SearchDisputesQuery>(event.queryStringParameters);
        result = await searchDisputes(query);
        break;
      }
      // MOTO
      case 'authorisePayment': {
        const body = parseBody<AuthorisationRequest>(event.body);
        if (!body) {
          return createResponse(400, {
            code: 'P0900',
            description: 'Invalid request body',
          });
        }
        result = await authorisePayment(body);
        break;
      }
      // Mock/Test endpoints
      case 'simulatePaymentCompletion': {
        const body = parseBody<{ success?: boolean }>(event.body) || {};
        result = await simulatePaymentCompletion(
          params['paymentId'] || '',
          body.success !== false
        );
        break;
      }
      case 'createToken': {
        const token = createOneTimeToken(params['paymentId'] || '');
        result = { statusCode: 200, body: { one_time_token: token } };
        break;
      }
      case 'activateAgreement': {
        result = await activateAgreement(params['agreementId'] || '');
        break;
      }
      default:
        return createResponse(404, {
          code: 'P0000',
          description: 'Not found',
        });
    }

    return createResponse(result.statusCode, result.body);
  } catch (error) {
    console.error('Handler error:', error);
    return createResponse(500, {
      code: 'P0999',
      description: 'Internal server error',
    });
  }
}

// Export for local testing
export { mockDataStore } from './store';
export { getConfig, resetConfig } from './config/environment';
