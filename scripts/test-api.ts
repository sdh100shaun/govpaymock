/**
 * API Test Script
 *
 * This script tests all the main API endpoints against the local server.
 * Make sure the server is running first: npm run dev
 *
 * Run with: npm run test:api
 */

const BASE_URL = process.env.API_URL || 'http://localhost:3000';
const API_KEY = process.env.API_KEY || 'test_api_key_test_xxxxxxxxxxxxxxxxxxxxxxxxxxxxx';

interface ApiResponse<T> {
  status: number;
  data: T;
}

async function request<T>(
  method: string,
  path: string,
  body?: unknown
): Promise<ApiResponse<T>> {
  const url = `${BASE_URL}${path}`;

  const response = await fetch(url, {
    method,
    headers: {
      'Authorization': `Bearer ${API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = response.status !== 204 ? await response.json() : null;
  return { status: response.status, data };
}

function log(message: string, data?: unknown): void {
  console.log(`\n${message}`);
  if (data) {
    console.log(JSON.stringify(data, null, 2));
  }
}

function success(message: string): void {
  console.log(`✅ ${message}`);
}

function fail(message: string): void {
  console.log(`❌ ${message}`);
}

async function testPaymentFlow(): Promise<void> {
  console.log('\n' + '='.repeat(60));
  console.log('Testing Payment Flow');
  console.log('='.repeat(60));

  // 1. Create a payment
  log('1. Creating a payment...');
  const createResult = await request<{ payment_id: string; next_url: string }>('POST', '/v1/payments', {
    amount: 14500,
    reference: 'TEST-ORDER-001',
    description: 'Test payment for council tax',
    return_url: 'https://example.com/payment-complete',
    email: 'test@example.com',
    language: 'en',
    metadata: {
      order_id: '12345',
      customer_id: 'cust-001',
    },
  });

  if (createResult.status === 201) {
    success(`Payment created: ${createResult.data.payment_id}`);
    log('Response:', createResult.data);
  } else {
    fail(`Failed to create payment: ${createResult.status}`);
    log('Error:', createResult.data);
    return;
  }

  const paymentId = createResult.data.payment_id;

  // 2. Get the payment
  log('\n2. Getting the payment...');
  const getResult = await request<{ payment_id: string; state: { status: string } }>('GET', `/v1/payments/${paymentId}`);

  if (getResult.status === 200) {
    success(`Payment retrieved: ${getResult.data.state.status}`);
  } else {
    fail(`Failed to get payment: ${getResult.status}`);
  }

  // 3. Get payment events
  log('\n3. Getting payment events...');
  const eventsResult = await request<{ events: unknown[] }>('GET', `/v1/payments/${paymentId}/events`);

  if (eventsResult.status === 200) {
    success(`Found ${eventsResult.data.events.length} events`);
  } else {
    fail(`Failed to get events: ${eventsResult.status}`);
  }

  // 4. Simulate payment completion
  log('\n4. Simulating payment completion...');
  const completeResult = await request<{ state: { status: string } }>('POST', `/v1/mock/payments/${paymentId}/complete`, {
    success: true,
  });

  if (completeResult.status === 200) {
    success(`Payment completed: ${completeResult.data.state.status}`);
  } else {
    fail(`Failed to complete payment: ${completeResult.status}`);
  }

  // 5. Search payments
  log('\n5. Searching payments...');
  const searchResult = await request<{ total: number; results: unknown[] }>('GET', '/v1/payments?reference=TEST-ORDER-001');

  if (searchResult.status === 200) {
    success(`Found ${searchResult.data.total} payment(s)`);
  } else {
    fail(`Failed to search payments: ${searchResult.status}`);
  }

  // 6. Create a refund
  log('\n6. Creating a refund...');
  const refundResult = await request<{ refund_id: string; amount: number }>('POST', `/v1/payments/${paymentId}/refunds`, {
    amount: 5000,
  });

  if (refundResult.status === 202) {
    success(`Refund created: ${refundResult.data.refund_id} for £${refundResult.data.amount / 100}`);
  } else {
    fail(`Failed to create refund: ${refundResult.status}`);
    log('Error:', refundResult.data);
  }

  // 7. Get payment refunds
  log('\n7. Getting payment refunds...');
  const refundsResult = await request<{ _embedded: { refunds: unknown[] } }>('GET', `/v1/payments/${paymentId}/refunds`);

  if (refundsResult.status === 200) {
    success(`Found ${refundsResult.data._embedded.refunds.length} refund(s)`);
  } else {
    fail(`Failed to get refunds: ${refundsResult.status}`);
  }
}

async function testAgreementFlow(): Promise<void> {
  console.log('\n' + '='.repeat(60));
  console.log('Testing Agreement Flow');
  console.log('='.repeat(60));

  // 1. Create an agreement
  log('1. Creating an agreement...');
  const createResult = await request<{ agreement_id: string; status: string }>('POST', '/v1/agreements', {
    reference: 'SUBSCRIPTION-001',
    description: 'Monthly subscription for premium service',
    user_identifier: 'user-12345',
  });

  if (createResult.status === 201) {
    success(`Agreement created: ${createResult.data.agreement_id}`);
  } else {
    fail(`Failed to create agreement: ${createResult.status}`);
    return;
  }

  const agreementId = createResult.data.agreement_id;

  // 2. Get the agreement
  log('\n2. Getting the agreement...');
  const getResult = await request<{ agreement_id: string; status: string }>('GET', `/v1/agreements/${agreementId}`);

  if (getResult.status === 200) {
    success(`Agreement status: ${getResult.data.status}`);
  } else {
    fail(`Failed to get agreement: ${getResult.status}`);
  }

  // 3. Activate the agreement (mock endpoint)
  log('\n3. Activating the agreement...');
  const activateResult = await request<{ status: string }>('POST', `/v1/mock/agreements/${agreementId}/activate`);

  if (activateResult.status === 200) {
    success(`Agreement activated: ${activateResult.data.status}`);
  } else {
    fail(`Failed to activate agreement: ${activateResult.status}`);
  }

  // 4. Search agreements
  log('\n4. Searching agreements...');
  const searchResult = await request<{ total: number }>('GET', '/v1/agreements?status=active');

  if (searchResult.status === 200) {
    success(`Found ${searchResult.data.total} active agreement(s)`);
  } else {
    fail(`Failed to search agreements: ${searchResult.status}`);
  }

  // 5. Cancel the agreement
  log('\n5. Cancelling the agreement...');
  const cancelResult = await request<null>('POST', `/v1/agreements/${agreementId}/cancel`);

  if (cancelResult.status === 204) {
    success('Agreement cancelled');
  } else {
    fail(`Failed to cancel agreement: ${cancelResult.status}`);
  }
}

async function testDelayedCaptureFlow(): Promise<void> {
  console.log('\n' + '='.repeat(60));
  console.log('Testing Delayed Capture Flow');
  console.log('='.repeat(60));

  // 1. Create a payment with delayed capture
  log('1. Creating a payment with delayed capture...');
  const createResult = await request<{ payment_id: string }>('POST', '/v1/payments', {
    amount: 25000,
    reference: 'DELAYED-CAPTURE-001',
    description: 'Pre-authorised payment',
    return_url: 'https://example.com/complete',
    delayed_capture: true,
  });

  if (createResult.status !== 201) {
    fail(`Failed to create payment: ${createResult.status}`);
    return;
  }

  const paymentId = createResult.data.payment_id;
  success(`Payment created: ${paymentId}`);

  // 2. Simulate user completing payment (makes it capturable)
  log('\n2. Simulating user payment completion...');
  const completeResult = await request<{ state: { status: string } }>('POST', `/v1/mock/payments/${paymentId}/complete`, {
    success: true,
  });

  if (completeResult.status === 200) {
    success(`Payment status: ${completeResult.data.state.status}`);
  } else {
    fail(`Failed to complete payment: ${completeResult.status}`);
    return;
  }

  // 3. Capture the payment
  log('\n3. Capturing the payment...');
  const captureResult = await request<null>('POST', `/v1/payments/${paymentId}/capture`);

  if (captureResult.status === 204) {
    success('Payment captured');
  } else {
    fail(`Failed to capture payment: ${captureResult.status}`);
  }

  // 4. Verify final state
  log('\n4. Verifying final state...');
  const getResult = await request<{ state: { status: string } }>('GET', `/v1/payments/${paymentId}`);

  if (getResult.status === 200) {
    success(`Final payment status: ${getResult.data.state.status}`);
  } else {
    fail(`Failed to get payment: ${getResult.status}`);
  }
}

async function testCancelFlow(): Promise<void> {
  console.log('\n' + '='.repeat(60));
  console.log('Testing Cancel Flow');
  console.log('='.repeat(60));

  // 1. Create a payment
  log('1. Creating a payment...');
  const createResult = await request<{ payment_id: string }>('POST', '/v1/payments', {
    amount: 5000,
    reference: 'CANCEL-TEST-001',
    description: 'Payment to be cancelled',
    return_url: 'https://example.com/complete',
  });

  if (createResult.status !== 201) {
    fail(`Failed to create payment: ${createResult.status}`);
    return;
  }

  const paymentId = createResult.data.payment_id;
  success(`Payment created: ${paymentId}`);

  // 2. Cancel the payment
  log('\n2. Cancelling the payment...');
  const cancelResult = await request<null>('POST', `/v1/payments/${paymentId}/cancel`);

  if (cancelResult.status === 204) {
    success('Payment cancelled');
  } else {
    fail(`Failed to cancel payment: ${cancelResult.status}`);
  }

  // 3. Verify cancelled state
  log('\n3. Verifying cancelled state...');
  const getResult = await request<{ state: { status: string } }>('GET', `/v1/payments/${paymentId}`);

  if (getResult.status === 200 && getResult.data.state.status === 'cancelled') {
    success(`Payment status: ${getResult.data.state.status}`);
  } else {
    fail(`Unexpected state: ${getResult.data?.state?.status}`);
  }
}

async function testDisputesAndRefunds(): Promise<void> {
  console.log('\n' + '='.repeat(60));
  console.log('Testing Disputes and Global Refunds Search');
  console.log('='.repeat(60));

  // Search disputes (will be empty but should work)
  log('1. Searching disputes...');
  const disputesResult = await request<{ total: number }>('GET', '/v1/disputes');

  if (disputesResult.status === 200) {
    success(`Found ${disputesResult.data.total} dispute(s)`);
  } else {
    fail(`Failed to search disputes: ${disputesResult.status}`);
  }

  // Search all refunds
  log('\n2. Searching all refunds...');
  const refundsResult = await request<{ total: number }>('GET', '/v1/refunds');

  if (refundsResult.status === 200) {
    success(`Found ${refundsResult.data.total} refund(s)`);
  } else {
    fail(`Failed to search refunds: ${refundsResult.status}`);
  }
}

async function main(): Promise<void> {
  console.log('');
  console.log('╔════════════════════════════════════════════════════════════╗');
  console.log('║           GOV.UK Pay Mock API Test Suite                   ║');
  console.log('╚════════════════════════════════════════════════════════════╝');
  console.log('');
  console.log(`Base URL: ${BASE_URL}`);
  console.log(`API Key: ${API_KEY.substring(0, 20)}...`);

  try {
    await testPaymentFlow();
    await testAgreementFlow();
    await testDelayedCaptureFlow();
    await testCancelFlow();
    await testDisputesAndRefunds();

    console.log('\n' + '='.repeat(60));
    console.log('All tests completed!');
    console.log('='.repeat(60) + '\n');
  } catch (error) {
    console.error('\n❌ Test failed with error:', error);
    process.exit(1);
  }
}

main();
