import {
  validateCreatePaymentRequest,
  validateCreateRefundRequest,
  validateCreateAgreementRequest,
  validateAuthorisationRequest,
} from '../../src/utils/validation';

describe('Validation Utils', () => {
  describe('validateCreatePaymentRequest', () => {
    it('should pass validation for valid request', () => {
      const request = {
        amount: 10000,
        reference: 'REF-001',
        description: 'Test payment',
        return_url: 'https://example.com/return',
      };

      const errors = validateCreatePaymentRequest(request);

      expect(errors).toHaveLength(0);
    });

    it('should return error for missing amount', () => {
      const request = {
        reference: 'REF-001',
        description: 'Test',
        return_url: 'https://example.com',
      };

      const errors = validateCreatePaymentRequest(request);

      expect(errors.some((e) => e.field === 'amount')).toBe(true);
    });

    it('should return error for non-integer amount', () => {
      const request = {
        amount: 100.5,
        reference: 'REF-001',
        description: 'Test',
        return_url: 'https://example.com',
      };

      const errors = validateCreatePaymentRequest(request);

      expect(errors.some((e) => e.field === 'amount')).toBe(true);
    });

    it('should return error for amount less than 1', () => {
      const request = {
        amount: 0,
        reference: 'REF-001',
        description: 'Test',
        return_url: 'https://example.com',
      };

      const errors = validateCreatePaymentRequest(request);

      expect(errors.some((e) => e.field === 'amount')).toBe(true);
    });

    it('should return error for amount exceeding maximum', () => {
      const request = {
        amount: 10000001,
        reference: 'REF-001',
        description: 'Test',
        return_url: 'https://example.com',
      };

      const errors = validateCreatePaymentRequest(request);

      expect(errors.some((e) => e.field === 'amount')).toBe(true);
    });

    it('should return error for invalid email', () => {
      const request = {
        amount: 10000,
        reference: 'REF-001',
        description: 'Test',
        return_url: 'https://example.com',
        email: 'not-an-email',
      };

      const errors = validateCreatePaymentRequest(request);

      expect(errors.some((e) => e.field === 'email')).toBe(true);
    });

    it('should return error for invalid language', () => {
      const request = {
        amount: 10000,
        reference: 'REF-001',
        description: 'Test',
        return_url: 'https://example.com',
        language: 'fr' as 'en' | 'cy',
      };

      const errors = validateCreatePaymentRequest(request);

      expect(errors.some((e) => e.field === 'language')).toBe(true);
    });

    it('should accept valid languages en and cy', () => {
      const requestEn = {
        amount: 10000,
        reference: 'REF-001',
        description: 'Test',
        return_url: 'https://example.com',
        language: 'en' as const,
      };

      const requestCy = {
        ...requestEn,
        language: 'cy' as const,
      };

      expect(validateCreatePaymentRequest(requestEn)).toHaveLength(0);
      expect(validateCreatePaymentRequest(requestCy)).toHaveLength(0);
    });
  });

  describe('validateCreateRefundRequest', () => {
    it('should pass validation for valid request', () => {
      const errors = validateCreateRefundRequest({ amount: 5000 }, 10000);

      expect(errors).toHaveLength(0);
    });

    it('should return error for missing amount', () => {
      const errors = validateCreateRefundRequest({}, 10000);

      expect(errors.some((e) => e.field === 'amount')).toBe(true);
    });

    it('should return error for amount exceeding available', () => {
      const errors = validateCreateRefundRequest({ amount: 15000 }, 10000);

      expect(errors.some((e) => e.field === 'amount')).toBe(true);
    });

    // Note: refund_amount_available mismatch is now handled in the handler
    // with a 412 status code, not in validation

    it('should pass when refund_amount_available is provided', () => {
      // refund_amount_available mismatch is checked at handler level (412)
      // validation only checks amount constraints
      const errors = validateCreateRefundRequest(
        { amount: 5000, refund_amount_available: 10000 },
        10000
      );

      expect(errors).toHaveLength(0);
    });
  });

  describe('validateCreateAgreementRequest', () => {
    it('should pass validation for valid request', () => {
      const request = {
        reference: 'REF-001',
        description: 'Test agreement',
        user_identifier: 'user-123',
      };

      const errors = validateCreateAgreementRequest(request);

      expect(errors).toHaveLength(0);
    });

    it('should return error for missing reference', () => {
      const request = {
        description: 'Test',
        user_identifier: 'user-123',
      };

      const errors = validateCreateAgreementRequest(request);

      expect(errors.some((e) => e.field === 'reference')).toBe(true);
    });

    it('should return error for reference exceeding max length', () => {
      const request = {
        reference: 'x'.repeat(256),
        description: 'Test',
        user_identifier: 'user-123',
      };

      const errors = validateCreateAgreementRequest(request);

      expect(errors.some((e) => e.field === 'reference')).toBe(true);
    });
  });

  describe('validateAuthorisationRequest', () => {
    it('should pass validation for valid request', () => {
      const request = {
        one_time_token: 'ott_abc123',
        card_number: '4242424242424242',
        cvc: '123',
        expiry_date: '12/25',
        cardholder_name: 'Test User',
      };

      const errors = validateAuthorisationRequest(request);

      expect(errors).toHaveLength(0);
    });

    it('should return error for invalid card number format', () => {
      const request = {
        one_time_token: 'ott_abc123',
        card_number: '1234', // Too short
        cvc: '123',
        expiry_date: '12/25',
        cardholder_name: 'Test User',
      };

      const errors = validateAuthorisationRequest(request);

      expect(errors.some((e) => e.field === 'card_number')).toBe(true);
    });

    it('should return error for invalid CVC format', () => {
      const request = {
        one_time_token: 'ott_abc123',
        card_number: '4242424242424242',
        cvc: '12', // Too short
        expiry_date: '12/25',
        cardholder_name: 'Test User',
      };

      const errors = validateAuthorisationRequest(request);

      expect(errors.some((e) => e.field === 'cvc')).toBe(true);
    });

    it('should return error for invalid expiry date format', () => {
      const request = {
        one_time_token: 'ott_abc123',
        card_number: '4242424242424242',
        cvc: '123',
        expiry_date: '2025-12', // Wrong format
        cardholder_name: 'Test User',
      };

      const errors = validateAuthorisationRequest(request);

      expect(errors.some((e) => e.field === 'expiry_date')).toBe(true);
    });

    it('should accept 4-digit CVC for Amex', () => {
      const request = {
        one_time_token: 'ott_abc123',
        card_number: '4242424242424242',
        cvc: '1234',
        expiry_date: '12/25',
        cardholder_name: 'Test User',
      };

      const errors = validateAuthorisationRequest(request);

      expect(errors).toHaveLength(0);
    });
  });
});
