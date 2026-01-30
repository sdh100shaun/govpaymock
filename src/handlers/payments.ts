import type {
  Payment,
  PaymentCreatedResponse,
  CreatePaymentRequest,
  PaymentEventsResponse,
  SearchPaymentsQuery,
  PaymentSearchResults,
  ApiErrorResponse,
} from '../types';
import { mockDataStore } from '../store';
import {
  generateIsoTimestamp,
  generateProviderId,
  generatePaymentState,
  generateMockCardDetails,
  generateRefundSummary,
  generateSettlementSummary,
  generatePaymentLinks,
  generatePaginationLinks,
} from '../utils/generators';
import { validateCreatePaymentRequest } from '../utils/validation';
import { getConfig } from '../config/environment';

export interface PaymentHandlerResponse<T> {
  statusCode: number;
  body: T | ApiErrorResponse;
}

export async function createPayment(
  request: CreatePaymentRequest
): Promise<PaymentHandlerResponse<PaymentCreatedResponse>> {
  const config = getConfig();

  // Validate request
  if (config.enableValidation) {
    const errors = validateCreatePaymentRequest(request);
    if (errors.length > 0) {
      return {
        statusCode: 400,
        body: { errors },
      };
    }
  }

  const state = generatePaymentState('created');
  const paymentData: Omit<Payment, 'payment_id'> = {
    amount: request.amount,
    description: request.description,
    reference: request.reference,
    language: request.language || 'en',
    state,
    payment_provider: 'sandbox',
    created_date: generateIsoTimestamp(),
    email: request.email,
    delayed_capture: request.delayed_capture || false,
    moto: request.moto || false,
    metadata: request.metadata,
    refund_summary: generateRefundSummary(request.amount),
    settlement_summary: generateSettlementSummary(false),
    authorisation_mode: request.authorisation_mode || 'web',
    return_url: request.return_url,
    provider_id: generateProviderId(),
    _links: generatePaymentLinks('placeholder', state, request.delayed_capture),
  };

  const payment = mockDataStore.createPayment(paymentData);

  // Update links with actual payment_id
  payment._links = generatePaymentLinks(
    payment.payment_id,
    payment.state,
    payment.delayed_capture
  );

  const response: PaymentCreatedResponse = {
    ...payment,
    next_url: `https://www.payments.service.gov.uk/secure/${payment.payment_id}`,
  };

  return {
    statusCode: 201,
    body: response,
  };
}

export async function getPayment(
  paymentId: string
): Promise<PaymentHandlerResponse<Payment>> {
  const payment = mockDataStore.getPayment(paymentId);

  if (!payment) {
    return {
      statusCode: 404,
      body: {
        code: 'P0200',
        description: `Payment with ID ${paymentId} not found`,
      },
    };
  }

  return {
    statusCode: 200,
    body: payment,
  };
}

export async function searchPayments(
  query: SearchPaymentsQuery
): Promise<PaymentHandlerResponse<PaymentSearchResults>> {
  const page = query.page || 1;
  const displaySize = Math.min(query.display_size || 500, 500);

  const { results, total } = mockDataStore.searchPayments({
    ...query,
    page,
    display_size: displaySize,
  });

  const response: PaymentSearchResults = {
    total,
    count: results.length,
    page,
    results,
    _links: generatePaginationLinks('/v1/payments', page, displaySize, total),
  };

  return {
    statusCode: 200,
    body: response,
  };
}

export async function cancelPayment(
  paymentId: string
): Promise<PaymentHandlerResponse<null>> {
  const payment = mockDataStore.getPayment(paymentId);

  if (!payment) {
    return {
      statusCode: 404,
      body: {
        code: 'P0200',
        description: `Payment with ID ${paymentId} not found`,
      },
    };
  }

  // Check if payment can be cancelled
  if (payment.state.finished) {
    return {
      statusCode: 400,
      body: {
        code: 'P0501',
        description: 'Cancellation of payment failed',
      },
    };
  }

  if (payment.state.status === 'capturable') {
    return {
      statusCode: 400,
      body: {
        code: 'P0501',
        description: 'Cancellation of payment failed - payment is capturable',
      },
    };
  }

  const cancelledState = generatePaymentState('cancelled');
  mockDataStore.updatePayment(paymentId, { state: cancelledState });

  return {
    statusCode: 204,
    body: null,
  };
}

export async function capturePayment(
  paymentId: string
): Promise<PaymentHandlerResponse<null>> {
  const payment = mockDataStore.getPayment(paymentId);

  if (!payment) {
    return {
      statusCode: 404,
      body: {
        code: 'P0200',
        description: `Payment with ID ${paymentId} not found`,
      },
    };
  }

  // Check if payment can be captured
  if (!payment.delayed_capture) {
    return {
      statusCode: 400,
      body: {
        code: 'P0401',
        description: 'Capture of payment failed',
      },
    };
  }

  if (payment.state.status !== 'capturable') {
    return {
      statusCode: 400,
      body: {
        code: 'P0401',
        description: `Capture of payment failed - payment status is ${payment.state.status}`,
      },
    };
  }

  const successState = generatePaymentState('success');
  mockDataStore.updatePayment(paymentId, {
    state: successState,
    settlement_summary: generateSettlementSummary(true),
    card_details: generateMockCardDetails(),
  });

  return {
    statusCode: 204,
    body: null,
  };
}

export async function getPaymentEvents(
  paymentId: string
): Promise<PaymentHandlerResponse<PaymentEventsResponse>> {
  const payment = mockDataStore.getPayment(paymentId);

  if (!payment) {
    return {
      statusCode: 404,
      body: {
        code: 'P0200',
        description: `Payment with ID ${paymentId} not found`,
      },
    };
  }

  const events = mockDataStore.getPaymentEvents(paymentId);

  const response: PaymentEventsResponse = {
    payment_id: paymentId,
    events,
    _links: {
      self: {
        href: `https://publicapi.payments.service.gov.uk/v1/payments/${paymentId}/events`,
        method: 'GET',
      },
    },
  };

  return {
    statusCode: 200,
    body: response,
  };
}

// Simulate completing a payment (for testing purposes)
export async function simulatePaymentCompletion(
  paymentId: string,
  success: boolean = true
): Promise<PaymentHandlerResponse<Payment>> {
  const payment = mockDataStore.getPayment(paymentId);

  if (!payment) {
    return {
      statusCode: 404,
      body: {
        code: 'P0200',
        description: `Payment with ID ${paymentId} not found`,
      },
    };
  }

  if (payment.state.finished) {
    return {
      statusCode: 400,
      body: {
        code: 'P0900',
        description: 'Payment is already finished',
      },
    };
  }

  let newState;
  if (success) {
    if (payment.delayed_capture) {
      newState = generatePaymentState('capturable');
    } else {
      newState = generatePaymentState('success');
    }
  } else {
    newState = generatePaymentState('failed', {
      message: 'Payment was declined',
      code: 'P0010',
    });
  }

  const updatedPayment = mockDataStore.updatePayment(paymentId, {
    state: newState,
    card_details: success ? generateMockCardDetails() : undefined,
    settlement_summary: success && !payment.delayed_capture
      ? generateSettlementSummary(true)
      : payment.settlement_summary,
    _links: generatePaymentLinks(paymentId, newState, payment.delayed_capture),
  });

  return {
    statusCode: 200,
    body: updatedPayment as Payment,
  };
}
