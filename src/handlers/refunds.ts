import type {
  Refund,
  CreateRefundRequest,
  PaymentRefundsResponse,
  SearchRefundsQuery,
  RefundSearchResults,
  ApiErrorResponse,
} from '../types';
import { mockDataStore } from '../store';
import {
  generateRefundSummary,
  generatePaginationLinks,
} from '../utils/generators';
import { validateCreateRefundRequest } from '../utils/validation';
import { getConfig } from '../config/environment';

export interface RefundHandlerResponse<T> {
  statusCode: number;
  body: T | ApiErrorResponse;
}

export async function createRefund(
  paymentId: string,
  request: CreateRefundRequest
): Promise<RefundHandlerResponse<Refund>> {
  const config = getConfig();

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

  // Check if payment can be refunded
  if (payment.state.status !== 'success') {
    return {
      statusCode: 400,
      body: {
        code: 'P0600',
        description: 'Payment is not in a state that allows refunds',
      },
    };
  }

  const availableAmount = payment.refund_summary.amount_available;

  // Check refund amount available mismatch (412 Precondition Failed)
  // This check happens before validation per GOV.UK Pay API spec
  if (
    request.refund_amount_available !== undefined &&
    request.refund_amount_available !== availableAmount
  ) {
    return {
      statusCode: 412,
      body: {
        code: 'P0604',
        description: 'Refund amount available mismatch',
      },
    };
  }

  // Validate request
  if (config.enableValidation) {
    const errors = validateCreateRefundRequest(request, availableAmount);
    if (errors.length > 0) {
      return {
        statusCode: 400,
        body: { errors },
      };
    }
  }

  // Create the refund
  const refund = mockDataStore.createRefund(paymentId, request.amount, 'submitted');

  // Update payment's refund summary
  const existingRefunds = mockDataStore.getRefundsByPaymentId(paymentId);
  const totalRefunded = existingRefunds.reduce((sum, r) => sum + r.amount, 0);

  mockDataStore.updatePayment(paymentId, {
    refund_summary: generateRefundSummary(payment.amount, totalRefunded),
  });

  // Simulate async refund completion
  setTimeout(() => {
    const storedRefund = mockDataStore.getRefund(refund.refund_id);
    if (storedRefund && storedRefund.status === 'submitted') {
      // Update refund status to success
      Object.assign(storedRefund, { status: 'success' });
    }
  }, 100);

  return {
    statusCode: 202,
    body: refund,
  };
}

export async function getRefund(
  paymentId: string,
  refundId: string
): Promise<RefundHandlerResponse<Refund>> {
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

  const refund = mockDataStore.getRefund(refundId);

  if (!refund || refund.payment_id !== paymentId) {
    return {
      statusCode: 404,
      body: {
        code: 'P0700',
        description: `Refund with ID ${refundId} not found`,
      },
    };
  }

  return {
    statusCode: 200,
    body: refund,
  };
}

export async function getPaymentRefunds(
  paymentId: string
): Promise<RefundHandlerResponse<PaymentRefundsResponse>> {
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

  const refunds = mockDataStore.getRefundsByPaymentId(paymentId);

  const response: PaymentRefundsResponse = {
    payment_id: paymentId,
    _embedded: {
      refunds: refunds.map((r) => ({
        refund_id: r.refund_id,
        amount: r.amount,
        status: r.status,
        created_date: r.created_date,
        settlement_summary: r.settlement_summary,
        _links: r._links,
      })),
    },
    _links: {
      self: {
        href: `https://publicapi.payments.service.gov.uk/v1/payments/${paymentId}/refunds`,
        method: 'GET',
      },
      payment: {
        href: `https://publicapi.payments.service.gov.uk/v1/payments/${paymentId}`,
        method: 'GET',
      },
    },
  };

  return {
    statusCode: 200,
    body: response,
  };
}

export async function searchRefunds(
  query: SearchRefundsQuery
): Promise<RefundHandlerResponse<RefundSearchResults>> {
  const page = query.page || 1;
  const displaySize = Math.min(query.display_size || 500, 500);

  const { results, total } = mockDataStore.searchRefunds({
    ...query,
    page,
    display_size: displaySize,
  });

  // Transform to include payment_id in results
  const transformedResults = results.map((r) => ({
    refund_id: r.refund_id,
    payment_id: r.payment_id,
    amount: r.amount,
    status: r.status,
    created_date: r.created_date,
    settlement_summary: r.settlement_summary,
    _links: r._links,
  }));

  const response: RefundSearchResults = {
    total,
    count: transformedResults.length,
    page,
    results: transformedResults,
    _links: generatePaginationLinks('/v1/refunds', page, displaySize, total),
  };

  return {
    statusCode: 200,
    body: response,
  };
}
