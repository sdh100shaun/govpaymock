import {
  createRefund,
  getRefund,
  getPaymentRefunds,
  searchRefunds,
} from '../../src/handlers/refunds';
import { createPayment, simulatePaymentCompletion } from '../../src/handlers/payments';
import type { CreatePaymentRequest, CreateRefundRequest } from '../../src/types';

describe('Refund Handlers', () => {
  const validPaymentRequest: CreatePaymentRequest = {
    amount: 10000,
    reference: 'TEST-REF-001',
    description: 'Test payment for refund',
    return_url: 'https://example.com/return',
  };

  let successfulPaymentId: string;

  beforeEach(async () => {
    // Create and complete a payment for refund tests
    const createResult = await createPayment(validPaymentRequest);
    successfulPaymentId = (createResult.body as { payment_id: string }).payment_id;
    await simulatePaymentCompletion(successfulPaymentId, true);
  });

  describe('createRefund', () => {
    it('should create a refund for a successful payment', async () => {
      const refundRequest: CreateRefundRequest = {
        amount: 5000,
      };

      const result = await createRefund(successfulPaymentId, refundRequest);

      expect(result.statusCode).toBe(202);
      expect(result.body).toHaveProperty('refund_id');
      expect(result.body).toHaveProperty('amount', 5000);
      expect(result.body).toHaveProperty('status', 'submitted');
    });

    it('should create a full refund', async () => {
      const refundRequest: CreateRefundRequest = {
        amount: 10000,
      };

      const result = await createRefund(successfulPaymentId, refundRequest);

      expect(result.statusCode).toBe(202);
      expect(result.body).toHaveProperty('amount', 10000);
    });

    it('should return 404 for non-existent payment', async () => {
      const refundRequest: CreateRefundRequest = {
        amount: 1000,
      };

      const result = await createRefund('non-existent-id', refundRequest);

      expect(result.statusCode).toBe(404);
      expect(result.body).toHaveProperty('code', 'P0200');
    });

    it('should return error for payment not in success state', async () => {
      // Create a new payment without completing it
      const createResult = await createPayment(validPaymentRequest);
      const pendingPaymentId = (createResult.body as { payment_id: string }).payment_id;

      const refundRequest: CreateRefundRequest = {
        amount: 1000,
      };

      const result = await createRefund(pendingPaymentId, refundRequest);

      expect(result.statusCode).toBe(400);
      expect(result.body).toHaveProperty('code', 'P0600');
    });

    it('should return validation error for missing amount', async () => {
      const invalidRequest = {} as CreateRefundRequest;

      const result = await createRefund(successfulPaymentId, invalidRequest);

      expect(result.statusCode).toBe(400);
      expect(result.body).toHaveProperty('errors');
    });

    it('should return validation error when refund exceeds available amount', async () => {
      const refundRequest: CreateRefundRequest = {
        amount: 15000, // More than the payment amount
      };

      const result = await createRefund(successfulPaymentId, refundRequest);

      expect(result.statusCode).toBe(400);
      expect(result.body).toHaveProperty('errors');
    });

    it('should return 412 for refund_amount_available mismatch', async () => {
      const refundRequest: CreateRefundRequest = {
        amount: 5000,
        refund_amount_available: 9999, // Wrong available amount
      };

      const result = await createRefund(successfulPaymentId, refundRequest);

      expect(result.statusCode).toBe(412);
      expect(result.body).toHaveProperty('code', 'P0604');
    });
  });

  describe('getRefund', () => {
    it('should retrieve an existing refund', async () => {
      const refundRequest: CreateRefundRequest = { amount: 5000 };
      const createResult = await createRefund(successfulPaymentId, refundRequest);
      const refundId = (createResult.body as { refund_id: string }).refund_id;

      const result = await getRefund(successfulPaymentId, refundId);

      expect(result.statusCode).toBe(200);
      expect(result.body).toHaveProperty('refund_id', refundId);
      expect(result.body).toHaveProperty('amount', 5000);
    });

    it('should return 404 for non-existent payment', async () => {
      const result = await getRefund('non-existent-payment', 'any-refund-id');

      expect(result.statusCode).toBe(404);
      expect(result.body).toHaveProperty('code', 'P0200');
    });

    it('should return 404 for non-existent refund', async () => {
      const result = await getRefund(successfulPaymentId, 'non-existent-refund');

      expect(result.statusCode).toBe(404);
      expect(result.body).toHaveProperty('code', 'P0700');
    });
  });

  describe('getPaymentRefunds', () => {
    it('should return all refunds for a payment', async () => {
      // Create multiple refunds
      await createRefund(successfulPaymentId, { amount: 2000 });
      await createRefund(successfulPaymentId, { amount: 3000 });

      const result = await getPaymentRefunds(successfulPaymentId);

      expect(result.statusCode).toBe(200);
      expect(result.body).toHaveProperty('payment_id', successfulPaymentId);
      expect(result.body).toHaveProperty('_embedded');
      const embedded = (result.body as { _embedded: { refunds: unknown[] } })._embedded;
      expect(embedded.refunds).toHaveLength(2);
    });

    it('should return empty refunds array for payment with no refunds', async () => {
      const result = await getPaymentRefunds(successfulPaymentId);

      expect(result.statusCode).toBe(200);
      const embedded = (result.body as { _embedded: { refunds: unknown[] } })._embedded;
      expect(embedded.refunds).toHaveLength(0);
    });

    it('should return 404 for non-existent payment', async () => {
      const result = await getPaymentRefunds('non-existent-id');

      expect(result.statusCode).toBe(404);
    });
  });

  describe('searchRefunds', () => {
    beforeEach(async () => {
      // Create another successful payment and refunds
      const createResult2 = await createPayment({
        ...validPaymentRequest,
        reference: 'TEST-REF-002',
      });
      const paymentId2 = (createResult2.body as { payment_id: string }).payment_id;
      await simulatePaymentCompletion(paymentId2, true);

      // Create refunds
      await createRefund(successfulPaymentId, { amount: 2000 });
      await createRefund(paymentId2, { amount: 3000 });
    });

    it('should return all refunds when no filters applied', async () => {
      const result = await searchRefunds({});

      expect(result.statusCode).toBe(200);
      expect(result.body).toHaveProperty('total', 2);
      expect((result.body as { results: unknown[] }).results).toHaveLength(2);
    });

    it('should paginate results', async () => {
      const result = await searchRefunds({ page: 1, display_size: 1 });

      expect(result.statusCode).toBe(200);
      expect(result.body).toHaveProperty('count', 1);
      expect(result.body).toHaveProperty('page', 1);
    });
  });
});
