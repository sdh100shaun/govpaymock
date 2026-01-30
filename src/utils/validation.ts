import type {
  CreatePaymentRequest,
  CreateRefundRequest,
  CreateAgreementRequest,
  AuthorisationRequest,
  ApiError,
} from '../types';

export class ValidationError extends Error {
  public errors: ApiError[];

  constructor(errors: ApiError[]) {
    super('Validation failed');
    this.name = 'ValidationError';
    this.errors = errors;
  }
}

export function validateCreatePaymentRequest(
  request: Partial<CreatePaymentRequest>
): ApiError[] {
  const errors: ApiError[] = [];

  // Required fields
  if (request.amount === undefined || request.amount === null) {
    errors.push({
      field: 'amount',
      code: 'P0101',
      description: 'Missing mandatory attribute: amount',
    });
  } else if (typeof request.amount !== 'number' || !Number.isInteger(request.amount)) {
    errors.push({
      field: 'amount',
      code: 'P0102',
      description: 'Invalid attribute value: amount. Must be an integer',
    });
  } else if (request.amount < 1) {
    errors.push({
      field: 'amount',
      code: 'P0102',
      description: 'Invalid attribute value: amount. Must be greater than or equal to 1',
    });
  } else if (request.amount > 10000000) {
    errors.push({
      field: 'amount',
      code: 'P0102',
      description: 'Invalid attribute value: amount. Must be less than or equal to 10000000',
    });
  }

  if (!request.reference) {
    errors.push({
      field: 'reference',
      code: 'P0101',
      description: 'Missing mandatory attribute: reference',
    });
  } else if (request.reference.length > 255) {
    errors.push({
      field: 'reference',
      code: 'P0102',
      description: 'Invalid attribute value: reference. Must be less than or equal to 255 characters',
    });
  }

  if (!request.description) {
    errors.push({
      field: 'description',
      code: 'P0101',
      description: 'Missing mandatory attribute: description',
    });
  } else if (request.description.length > 255) {
    errors.push({
      field: 'description',
      code: 'P0102',
      description: 'Invalid attribute value: description. Must be less than or equal to 255 characters',
    });
  }

  if (!request.return_url) {
    errors.push({
      field: 'return_url',
      code: 'P0101',
      description: 'Missing mandatory attribute: return_url',
    });
  } else if (request.return_url.length > 2000) {
    errors.push({
      field: 'return_url',
      code: 'P0102',
      description: 'Invalid attribute value: return_url. Must be less than or equal to 2000 characters',
    });
  } else if (!isValidUrl(request.return_url)) {
    errors.push({
      field: 'return_url',
      code: 'P0102',
      description: 'Invalid attribute value: return_url. Must be a valid URL',
    });
  }

  // Optional fields validation
  if (request.email && !isValidEmail(request.email)) {
    errors.push({
      field: 'email',
      code: 'P0102',
      description: 'Invalid attribute value: email. Must be a valid email address',
    });
  }

  if (request.language && !['en', 'cy'].includes(request.language)) {
    errors.push({
      field: 'language',
      code: 'P0102',
      description: 'Invalid attribute value: language. Must be "en" or "cy"',
    });
  }

  if (
    request.authorisation_mode &&
    !['web', 'agreement', 'moto_api'].includes(request.authorisation_mode)
  ) {
    errors.push({
      field: 'authorisation_mode',
      code: 'P0102',
      description: 'Invalid attribute value: authorisation_mode',
    });
  }

  return errors;
}

export function validateCreateRefundRequest(
  request: Partial<CreateRefundRequest>,
  availableAmount: number
): ApiError[] {
  const errors: ApiError[] = [];

  if (request.amount === undefined || request.amount === null) {
    errors.push({
      field: 'amount',
      code: 'P0601',
      description: 'Missing mandatory attribute: amount',
    });
  } else if (typeof request.amount !== 'number' || !Number.isInteger(request.amount)) {
    errors.push({
      field: 'amount',
      code: 'P0602',
      description: 'Invalid attribute value: amount. Must be an integer',
    });
  } else if (request.amount < 1) {
    errors.push({
      field: 'amount',
      code: 'P0602',
      description: 'Invalid attribute value: amount. Must be greater than or equal to 1',
    });
  } else if (request.amount > 10000000) {
    errors.push({
      field: 'amount',
      code: 'P0602',
      description: 'Invalid attribute value: amount. Must be less than or equal to 10000000',
    });
  } else if (request.amount > availableAmount) {
    errors.push({
      field: 'amount',
      code: 'P0603',
      description: 'The requested refund amount is greater than the available amount',
    });
  }

  // Note: refund_amount_available mismatch is handled in the handler with 412 status

  return errors;
}

export function validateCreateAgreementRequest(
  request: Partial<CreateAgreementRequest>
): ApiError[] {
  const errors: ApiError[] = [];

  if (!request.reference) {
    errors.push({
      field: 'reference',
      code: 'P0101',
      description: 'Missing mandatory attribute: reference',
    });
  } else if (request.reference.length > 255) {
    errors.push({
      field: 'reference',
      code: 'P0102',
      description: 'Invalid attribute value: reference. Must be less than or equal to 255 characters',
    });
  }

  if (!request.description) {
    errors.push({
      field: 'description',
      code: 'P0101',
      description: 'Missing mandatory attribute: description',
    });
  } else if (request.description.length > 255) {
    errors.push({
      field: 'description',
      code: 'P0102',
      description: 'Invalid attribute value: description. Must be less than or equal to 255 characters',
    });
  }

  if (!request.user_identifier) {
    errors.push({
      field: 'user_identifier',
      code: 'P0101',
      description: 'Missing mandatory attribute: user_identifier',
    });
  } else if (request.user_identifier.length > 255) {
    errors.push({
      field: 'user_identifier',
      code: 'P0102',
      description: 'Invalid attribute value: user_identifier. Must be less than or equal to 255 characters',
    });
  }

  return errors;
}

export function validateAuthorisationRequest(
  request: Partial<AuthorisationRequest>
): ApiError[] {
  const errors: ApiError[] = [];

  if (!request.one_time_token) {
    errors.push({
      field: 'one_time_token',
      code: 'P0101',
      description: 'Missing mandatory attribute: one_time_token',
    });
  }

  if (!request.card_number) {
    errors.push({
      field: 'card_number',
      code: 'P0101',
      description: 'Missing mandatory attribute: card_number',
    });
  } else if (!/^[0-9]{12,19}$/.test(request.card_number)) {
    errors.push({
      field: 'card_number',
      code: 'P0102',
      description: 'Invalid attribute value: card_number. Must be 12-19 digits',
    });
  }

  if (!request.cvc) {
    errors.push({
      field: 'cvc',
      code: 'P0101',
      description: 'Missing mandatory attribute: cvc',
    });
  } else if (!/^[0-9]{3,4}$/.test(request.cvc)) {
    errors.push({
      field: 'cvc',
      code: 'P0102',
      description: 'Invalid attribute value: cvc. Must be 3-4 digits',
    });
  }

  if (!request.expiry_date) {
    errors.push({
      field: 'expiry_date',
      code: 'P0101',
      description: 'Missing mandatory attribute: expiry_date',
    });
  } else if (!/^(0[1-9]|1[0-2])\/[0-9]{2}$/.test(request.expiry_date)) {
    errors.push({
      field: 'expiry_date',
      code: 'P0102',
      description: 'Invalid attribute value: expiry_date. Must be in MM/YY format',
    });
  }

  if (!request.cardholder_name) {
    errors.push({
      field: 'cardholder_name',
      code: 'P0101',
      description: 'Missing mandatory attribute: cardholder_name',
    });
  }

  return errors;
}

function isValidUrl(url: string): boolean {
  try {
    new URL(url);
    return true;
  } catch {
    return false;
  }
}

function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}
