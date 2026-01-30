import {
  createAgreement,
  getAgreement,
  searchAgreements,
  cancelAgreement,
  activateAgreement,
} from '../../src/handlers/agreements';
import type { CreateAgreementRequest } from '../../src/types';

describe('Agreement Handlers', () => {
  const validAgreementRequest: CreateAgreementRequest = {
    reference: 'AGREEMENT-REF-001',
    description: 'Monthly subscription agreement',
    user_identifier: 'user-12345',
  };

  describe('createAgreement', () => {
    it('should create an agreement successfully', async () => {
      const result = await createAgreement(validAgreementRequest);

      expect(result.statusCode).toBe(201);
      expect(result.body).toHaveProperty('agreement_id');
      expect(result.body).toHaveProperty('reference', 'AGREEMENT-REF-001');
      expect(result.body).toHaveProperty('description', 'Monthly subscription agreement');
      expect(result.body).toHaveProperty('user_identifier', 'user-12345');
      expect(result.body).toHaveProperty('status', 'created');
      expect(result.body).toHaveProperty('created_date');
      expect(result.body).toHaveProperty('_links');
    });

    it('should return validation error for missing reference', async () => {
      const invalidRequest = {
        description: 'Test',
        user_identifier: 'user-123',
      } as CreateAgreementRequest;

      const result = await createAgreement(invalidRequest);

      expect(result.statusCode).toBe(400);
      expect(result.body).toHaveProperty('errors');
      const errors = (result.body as { errors: Array<{ field: string }> }).errors;
      expect(errors.some((e) => e.field === 'reference')).toBe(true);
    });

    it('should return validation error for missing description', async () => {
      const invalidRequest = {
        reference: 'REF-001',
        user_identifier: 'user-123',
      } as CreateAgreementRequest;

      const result = await createAgreement(invalidRequest);

      expect(result.statusCode).toBe(400);
      expect(result.body).toHaveProperty('errors');
    });

    it('should return validation error for missing user_identifier', async () => {
      const invalidRequest = {
        reference: 'REF-001',
        description: 'Test',
      } as CreateAgreementRequest;

      const result = await createAgreement(invalidRequest);

      expect(result.statusCode).toBe(400);
      expect(result.body).toHaveProperty('errors');
    });

    it('should return validation error for reference exceeding max length', async () => {
      const invalidRequest = {
        ...validAgreementRequest,
        reference: 'x'.repeat(256),
      };

      const result = await createAgreement(invalidRequest);

      expect(result.statusCode).toBe(400);
      expect(result.body).toHaveProperty('errors');
    });
  });

  describe('getAgreement', () => {
    it('should retrieve an existing agreement', async () => {
      const createResult = await createAgreement(validAgreementRequest);
      const agreementId = (createResult.body as { agreement_id: string }).agreement_id;

      const result = await getAgreement(agreementId);

      expect(result.statusCode).toBe(200);
      expect(result.body).toHaveProperty('agreement_id', agreementId);
      expect(result.body).toHaveProperty('reference', 'AGREEMENT-REF-001');
    });

    it('should return 404 for non-existent agreement', async () => {
      const result = await getAgreement('non-existent-id');

      expect(result.statusCode).toBe(404);
      expect(result.body).toHaveProperty('code', 'P2100');
    });
  });

  describe('searchAgreements', () => {
    beforeEach(async () => {
      // Create multiple agreements
      await createAgreement({ ...validAgreementRequest, reference: 'REF-001' });
      await createAgreement({ ...validAgreementRequest, reference: 'REF-002' });
      await createAgreement({ ...validAgreementRequest, reference: 'REF-003' });
    });

    it('should return all agreements when no filters applied', async () => {
      const result = await searchAgreements({});

      expect(result.statusCode).toBe(200);
      expect(result.body).toHaveProperty('total', 3);
      expect(result.body).toHaveProperty('count', 3);
      expect((result.body as { results: unknown[] }).results).toHaveLength(3);
    });

    it('should filter agreements by reference', async () => {
      const result = await searchAgreements({ reference: 'REF-002' });

      expect(result.statusCode).toBe(200);
      expect(result.body).toHaveProperty('total', 1);
    });

    it('should filter agreements by status', async () => {
      const result = await searchAgreements({ status: 'created' });

      expect(result.statusCode).toBe(200);
      expect(result.body).toHaveProperty('total', 3);
    });

    it('should paginate results', async () => {
      const result = await searchAgreements({ page: 1, display_size: 2 });

      expect(result.statusCode).toBe(200);
      expect(result.body).toHaveProperty('count', 2);
      expect(result.body).toHaveProperty('page', 1);
    });
  });

  describe('cancelAgreement', () => {
    it('should cancel an agreement', async () => {
      const createResult = await createAgreement(validAgreementRequest);
      const agreementId = (createResult.body as { agreement_id: string }).agreement_id;

      const result = await cancelAgreement(agreementId);

      expect(result.statusCode).toBe(204);

      // Verify agreement is cancelled
      const getResult = await getAgreement(agreementId);
      expect((getResult.body as { status: string }).status).toBe('cancelled');
      expect(getResult.body).toHaveProperty('cancelled_date');
    });

    it('should return 404 for non-existent agreement', async () => {
      const result = await cancelAgreement('non-existent-id');

      expect(result.statusCode).toBe(404);
      expect(result.body).toHaveProperty('code', 'P2100');
    });

    it('should return error when cancelling already cancelled agreement', async () => {
      const createResult = await createAgreement(validAgreementRequest);
      const agreementId = (createResult.body as { agreement_id: string }).agreement_id;

      await cancelAgreement(agreementId);
      const result = await cancelAgreement(agreementId);

      expect(result.statusCode).toBe(400);
      expect(result.body).toHaveProperty('code', 'P2101');
    });
  });

  describe('activateAgreement', () => {
    it('should activate a created agreement', async () => {
      const createResult = await createAgreement(validAgreementRequest);
      const agreementId = (createResult.body as { agreement_id: string }).agreement_id;

      const result = await activateAgreement(agreementId);

      expect(result.statusCode).toBe(200);
      expect((result.body as { status: string }).status).toBe('active');
      expect(result.body).toHaveProperty('payment_instrument');
    });

    it('should return 404 for non-existent agreement', async () => {
      const result = await activateAgreement('non-existent-id');

      expect(result.statusCode).toBe(404);
    });

    it('should return error when activating non-created agreement', async () => {
      const createResult = await createAgreement(validAgreementRequest);
      const agreementId = (createResult.body as { agreement_id: string }).agreement_id;

      // Activate first
      await activateAgreement(agreementId);
      // Try to activate again
      const result = await activateAgreement(agreementId);

      expect(result.statusCode).toBe(400);
      expect(result.body).toHaveProperty('code', 'P2102');
    });
  });
});
