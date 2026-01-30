import type {
  AuthorisationRequest,
  AuthorisationResponse,
  ApiErrorResponse,
} from '../types';
import { mockDataStore } from '../store';
import {
  generatePaymentState,
  generateMockCardDetails,
  generateSettlementSummary,
  generatePaymentLinks,
} from '../utils/generators';
import { validateAuthorisationRequest } from '../utils/validation';
import { getConfig } from '../config/environment';

export interface MotoHandlerResponse<T> {
  statusCode: number;
  body: T | ApiErrorResponse;
}

// Card numbers that will simulate declined transactions
const DECLINED_CARD_NUMBERS = [
  '4000000000000002', // Generic decline
  '4000000000000119', // Insufficient funds
  '4000000000000127', // Invalid CVV
  '4000000000000069', // Expired card
];

export async function authorisePayment(
  request: AuthorisationRequest
): Promise<MotoHandlerResponse<AuthorisationResponse>> {
  const config = getConfig();

  // Validate request
  if (config.enableValidation) {
    const errors = validateAuthorisationRequest(request);
    if (errors.length > 0) {
      return {
        statusCode: 400,
        body: { errors },
      };
    }
  }

  // Validate one-time token and get payment
  const paymentId = mockDataStore.consumeOneTimeToken(request.one_time_token);

  if (!paymentId) {
    return {
      statusCode: 400,
      body: {
        code: 'P0901',
        description: 'Invalid or expired one_time_token',
      },
    };
  }

  const payment = mockDataStore.getPayment(paymentId);

  if (!payment) {
    return {
      statusCode: 400,
      body: {
        code: 'P0902',
        description: 'Payment associated with token not found',
      },
    };
  }

  // Check if payment is in correct state for MOTO
  if (payment.state.status !== 'created' || !payment.moto) {
    return {
      statusCode: 400,
      body: {
        code: 'P0903',
        description: 'Payment is not eligible for MOTO authorisation',
      },
    };
  }

  // Simulate card validation
  const isDeclined = DECLINED_CARD_NUMBERS.includes(request.card_number);
  const isAuthorisationSuccess = !isDeclined;

  // Extract card details from request
  const lastFour = request.card_number.slice(-4);
  const firstSix = request.card_number.slice(0, 6);
  const cardBrand = getCardBrand(request.card_number);

  // Update payment based on authorisation result
  if (isAuthorisationSuccess) {
    const newState = payment.delayed_capture
      ? generatePaymentState('capturable')
      : generatePaymentState('success');

    mockDataStore.updatePayment(paymentId, {
      state: newState,
      card_details: generateMockCardDetails({
        card_brand: cardBrand,
        cardholder_name: request.cardholder_name,
        expiry_date: request.expiry_date,
        first_digits_card_number: firstSix,
        last_digits_card_number: lastFour,
      }),
      settlement_summary: !payment.delayed_capture
        ? generateSettlementSummary(true)
        : payment.settlement_summary,
      _links: generatePaymentLinks(paymentId, newState, payment.delayed_capture),
    });
  } else {
    const failedState = generatePaymentState('failed', {
      message: 'Card was declined',
      code: 'P0010',
    });

    mockDataStore.updatePayment(paymentId, {
      state: failedState,
      _links: generatePaymentLinks(paymentId, failedState, payment.delayed_capture),
    });
  }

  return {
    statusCode: 200,
    body: {
      authorisation_success: isAuthorisationSuccess,
    },
  };
}

// Helper function to determine card brand from card number
function getCardBrand(cardNumber: string): string {
  const firstDigit = cardNumber[0];
  const firstTwo = cardNumber.substring(0, 2);
  const firstFour = cardNumber.substring(0, 4);

  // Visa
  if (firstDigit === '4') {
    return 'Visa';
  }

  // Mastercard
  if (['51', '52', '53', '54', '55'].includes(firstTwo)) {
    return 'Mastercard';
  }
  const firstFourNum = parseInt(firstFour, 10);
  if (firstFourNum >= 2221 && firstFourNum <= 2720) {
    return 'Mastercard';
  }

  // American Express
  if (['34', '37'].includes(firstTwo)) {
    return 'American Express';
  }

  // Discover
  if (firstFour === '6011' || firstTwo === '65') {
    return 'Discover';
  }

  // JCB
  const firstFourNumJcb = parseInt(firstFour, 10);
  if (firstFourNumJcb >= 3528 && firstFourNumJcb <= 3589) {
    return 'JCB';
  }

  // Diners Club
  if (['36', '38'].includes(firstTwo) || ['300', '301', '302', '303', '304', '305'].includes(cardNumber.substring(0, 3))) {
    return 'Diners Club';
  }

  return 'Unknown';
}

// Create a one-time token for a MOTO payment (for testing purposes)
export function createOneTimeToken(paymentId: string): string {
  return mockDataStore.createOneTimeToken(paymentId);
}
