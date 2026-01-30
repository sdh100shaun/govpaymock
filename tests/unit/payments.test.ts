import {
  createPayment,
  getPayment,
  searchPayments,
  cancelPayment,
  capturePayment,
  getPaymentEvents,
  simulatePaymentCompletion,
} from '../../src/handlers/payments';
import type { CreatePaymentRequest } from '../../src/types';

describe('Payment Handlers', () => {
  const validPaymentRequest: CreatePaymentRequest = {
    amount: 14500,
    reference: 'TEST-REF-001',
    description: 'Test payment description',
    return_url: 'https://example.com/return',
  };

  describe('createPayment', () => {
    it('should create a payment successfully', async () => {
      const result = await createPayment(validPaymentRequest);

      expect(result.statusCode).toBe(201);
      expect(result.body).toHaveProperty('payment_id');
      expect(result.body).toHaveProperty('amount', 14500);
      expect(result.body).toHaveProperty('reference', 'TEST-REF-001');
      expect(result.body).toHaveProperty('description', 'Test payment description');
      expect(result.body).toHaveProperty('state');
      expect((result.body as Record<string, unknown>).state).toHaveProperty('status', 'created');
      expect(result.body).toHaveProperty('next_url');
    });

    it('should create a payment with optional fields', async () => {
      const requestWithOptionals: CreatePaymentRequest = {
        ...validPaymentRequest,
        email: 'test@example.com',
        language: 'cy',
        metadata: { order_id: '12345' },
        delayed_capture: true,
      };

      const result = await createPayment(requestWithOptionals);

      expect(result.statusCode).toBe(201);
      expect(result.body).toHaveProperty('email', 'test@example.com');
      expect(result.body).toHaveProperty('language', 'cy');
      expect(result.body).toHaveProperty('delayed_capture', true);
      expect((result.body as Record<string, unknown>).metadata).toEqual({ order_id: '12345' });
    });

    it('should return validation error for missing amount', async () => {
      const invalidRequest = {
        reference: 'TEST-REF',
        description: 'Test',
        return_url: 'https://example.com',
      } as CreatePaymentRequest;

      const result = await createPayment(invalidRequest);

      expect(result.statusCode).toBe(400);
      expect(result.body).toHaveProperty('errors');
      const errors = (result.body as { errors: Array<{ field: string }> }).errors;
      expect(errors.some((e) => e.field === 'amount')).toBe(true);
    });

    it('should return validation error for amount exceeding maximum', async () => {
      const invalidRequest = {
        ...validPaymentRequest,
        amount: 10000001,
      };

      const result = await createPayment(invalidRequest);

      expect(result.statusCode).toBe(400);
      expect(result.body).toHaveProperty('errors');
    });

    it('should return validation error for invalid return_url', async () => {
      const invalidRequest = {
        ...validPaymentRequest,
        return_url: 'not-a-valid-url',
      };

      const result = await createPayment(invalidRequest);

      expect(result.statusCode).toBe(400);
      expect(result.body).toHaveProperty('errors');
    });
  });

  describe('getPayment', () => {
    it('should retrieve an existing payment', async () => {
      const createResult = await createPayment(validPaymentRequest);
      const paymentId = (createResult.body as { payment_id: string }).payment_id;

      const result = await getPayment(paymentId);

      expect(result.statusCode).toBe(200);
      expect(result.body).toHaveProperty('payment_id', paymentId);
    });

    it('should return 404 for non-existent payment', async () => {
      const result = await getPayment('non-existent-id');

      expect(result.statusCode).toBe(404);
      expect(result.body).toHaveProperty('code', 'P0200');
    });
  });

  describe('searchPayments', () => {
    beforeEach(async () => {
      // Create multiple payments
      await createPayment({ ...validPaymentRequest, reference: 'REF-001' });
      await createPayment({ ...validPaymentRequest, reference: 'REF-002' });
      await createPayment({
        ...validPaymentRequest,
        reference: 'REF-003',
        email: 'specific@example.com',
      });
    });

    it('should return all payments when no filters applied', async () => {
      const result = await searchPayments({});

      expect(result.statusCode).toBe(200);
      expect(result.body).toHaveProperty('total', 3);
      expect(result.body).toHaveProperty('count', 3);
      expect((result.body as { results: unknown[] }).results).toHaveLength(3);
    });

    it('should filter payments by reference', async () => {
      const result = await searchPayments({ reference: 'REF-002' });

      expect(result.statusCode).toBe(200);
      expect(result.body).toHaveProperty('total', 1);
      expect((result.body as { results: unknown[] }).results).toHaveLength(1);
    });

    it('should filter payments by email', async () => {
      const result = await searchPayments({ email: 'specific@example.com' });

      expect(result.statusCode).toBe(200);
      expect(result.body).toHaveProperty('total', 1);
    });

    it('should paginate results', async () => {
      const result = await searchPayments({ page: 1, display_size: 2 });

      expect(result.statusCode).toBe(200);
      expect(result.body).toHaveProperty('count', 2);
      expect(result.body).toHaveProperty('page', 1);
      expect(result.body).toHaveProperty('_links');
    });
  });

  describe('cancelPayment', () => {
    it('should cancel a payment in created state', async () => {
      const createResult = await createPayment(validPaymentRequest);
      const paymentId = (createResult.body as { payment_id: string }).payment_id;

      const result = await cancelPayment(paymentId);

      expect(result.statusCode).toBe(204);

      // Verify payment is cancelled
      const getResult = await getPayment(paymentId);
      expect((getResult.body as { state: { status: string } }).state.status).toBe('cancelled');
    });

    it('should return 404 for non-existent payment', async () => {
      const result = await cancelPayment('non-existent-id');

      expect(result.statusCode).toBe(404);
    });

    it('should not cancel a finished payment', async () => {
      const createResult = await createPayment(validPaymentRequest);
      const paymentId = (createResult.body as { payment_id: string }).payment_id;

      // Complete the payment
      await simulatePaymentCompletion(paymentId, true);

      const result = await cancelPayment(paymentId);

      expect(result.statusCode).toBe(400);
      expect(result.body).toHaveProperty('code', 'P0501');
    });
  });

  describe('capturePayment', () => {
    it('should capture a delayed capture payment', async () => {
      const createResult = await createPayment({
        ...validPaymentRequest,
        delayed_capture: true,
      });
      const paymentId = (createResult.body as { payment_id: string }).payment_id;

      // Simulate user completing payment to make it capturable
      await simulatePaymentCompletion(paymentId, true);

      const result = await capturePayment(paymentId);

      expect(result.statusCode).toBe(204);

      // Verify payment is captured
      const getResult = await getPayment(paymentId);
      expect((getResult.body as { state: { status: string } }).state.status).toBe('success');
    });

    it('should return error for non-delayed capture payment', async () => {
      const createResult = await createPayment(validPaymentRequest);
      const paymentId = (createResult.body as { payment_id: string }).payment_id;

      const result = await capturePayment(paymentId);

      expect(result.statusCode).toBe(400);
      expect(result.body).toHaveProperty('code', 'P0401');
    });
  });

  describe('getPaymentEvents', () => {
    it('should return payment events', async () => {
      const createResult = await createPayment(validPaymentRequest);
      const paymentId = (createResult.body as { payment_id: string }).payment_id;

      const result = await getPaymentEvents(paymentId);

      expect(result.statusCode).toBe(200);
      expect(result.body).toHaveProperty('payment_id', paymentId);
      expect(result.body).toHaveProperty('events');
      expect((result.body as { events: unknown[] }).events.length).toBeGreaterThan(0);
    });

    it('should return 404 for non-existent payment', async () => {
      const result = await getPaymentEvents('non-existent-id');

      expect(result.statusCode).toBe(404);
    });
  });

  describe('simulatePaymentCompletion', () => {
    it('should simulate successful payment completion', async () => {
      const createResult = await createPayment(validPaymentRequest);
      const paymentId = (createResult.body as { payment_id: string }).payment_id;

      const result = await simulatePaymentCompletion(paymentId, true);

      expect(result.statusCode).toBe(200);
      expect((result.body as { state: { status: string } }).state.status).toBe('success');
      expect(result.body).toHaveProperty('card_details');
    });

    it('should simulate failed payment', async () => {
      const createResult = await createPayment(validPaymentRequest);
      const paymentId = (createResult.body as { payment_id: string }).payment_id;

      const result = await simulatePaymentCompletion(paymentId, false);

      expect(result.statusCode).toBe(200);
      expect((result.body as { state: { status: string } }).state.status).toBe('failed');
    });

    it('should not complete an already finished payment', async () => {
      const createResult = await createPayment(validPaymentRequest);
      const paymentId = (createResult.body as { payment_id: string }).payment_id;

      await simulatePaymentCompletion(paymentId, true);
      const result = await simulatePaymentCompletion(paymentId, true);

      expect(result.statusCode).toBe(400);
      expect(result.body).toHaveProperty('code', 'P0900');
    });
  });
});
