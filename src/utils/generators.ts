import { v4 as uuidv4 } from 'uuid';
import type {
  CardDetails,
  PaymentState,
  RefundSummary,
  SettlementSummary,
  PaymentLinks,
  RefundLinks,
  AgreementLinks,
  Link,
  PaymentStatus,
  RefundStatus,
  AgreementStatus,
} from '../types';

const BASE_URL = 'https://publicapi.payments.service.gov.uk';

export function generatePaymentId(): string {
  return uuidv4().replace(/-/g, '').substring(0, 26);
}

export function generateRefundId(): string {
  return uuidv4().replace(/-/g, '').substring(0, 26);
}

export function generateAgreementId(): string {
  return uuidv4().replace(/-/g, '').substring(0, 26);
}

export function generateDisputeId(): string {
  return uuidv4().replace(/-/g, '').substring(0, 26);
}

export function generateProviderId(): string {
  return uuidv4().replace(/-/g, '');
}

export function generateOneTimeToken(): string {
  return `ott_${uuidv4().replace(/-/g, '')}`;
}

export function generateIsoTimestamp(): string {
  return new Date().toISOString();
}

export function generateFutureDate(daysFromNow: number): string {
  const date = new Date();
  date.setDate(date.getDate() + daysFromNow);
  return date.toISOString().split('T')[0] || '';
}

export function generateMockCardDetails(overrides?: Partial<CardDetails>): CardDetails {
  return {
    card_brand: 'Visa',
    card_type: 'debit',
    cardholder_name: 'Test User',
    expiry_date: '12/25',
    first_digits_card_number: '424242',
    last_digits_card_number: '4242',
    billing_address: {
      line1: '10 Downing Street',
      city: 'London',
      postcode: 'SW1A 2AA',
      country: 'GB',
    },
    ...overrides,
  };
}

export function generatePaymentState(
  status: PaymentStatus,
  overrides?: Partial<PaymentState>
): PaymentState {
  const finishedStates: PaymentStatus[] = ['success', 'failed', 'cancelled', 'error'];

  return {
    status,
    finished: finishedStates.includes(status),
    ...overrides,
  };
}

export function generateRefundSummary(
  amount: number,
  refundedAmount: number = 0
): RefundSummary {
  const amountAvailable = amount - refundedAmount;
  let status: RefundSummary['status'];

  if (amountAvailable === 0) {
    status = 'full';
  } else if (refundedAmount > 0) {
    status = 'available';
  } else {
    status = 'available';
  }

  return {
    status,
    amount_available: amountAvailable,
    amount_submitted: refundedAmount,
  };
}

export function generateSettlementSummary(
  captured: boolean = false
): SettlementSummary {
  if (!captured) {
    return {};
  }

  const captureDate = new Date();
  return {
    capture_submit_time: captureDate.toISOString(),
    captured_date: captureDate.toISOString().split('T')[0],
  };
}

export function generatePaymentLinks(
  paymentId: string,
  state: PaymentState,
  delayedCapture: boolean = false
): PaymentLinks {
  const links: PaymentLinks = {
    self: createLink(`${BASE_URL}/v1/payments/${paymentId}`, 'GET'),
    events: createLink(`${BASE_URL}/v1/payments/${paymentId}/events`, 'GET'),
    refunds: createLink(`${BASE_URL}/v1/payments/${paymentId}/refunds`, 'GET'),
  };

  // Add next_url for created payments
  if (state.status === 'created') {
    links.next_url = createLink(
      `https://www.payments.service.gov.uk/secure/${paymentId}`,
      'GET'
    );
    links.next_url_post = createLink(
      `https://www.payments.service.gov.uk/secure`,
      'POST'
    );
  }

  // Add cancel link if payment can be cancelled
  if (!state.finished && state.status !== 'capturable') {
    links.cancel = createLink(`${BASE_URL}/v1/payments/${paymentId}/cancel`, 'POST');
  }

  // Add capture link for capturable payments
  if (delayedCapture && state.status === 'capturable') {
    links.capture = createLink(`${BASE_URL}/v1/payments/${paymentId}/capture`, 'POST');
  }

  return links;
}

export function generateRefundLinks(paymentId: string, refundId: string): RefundLinks {
  return {
    self: createLink(`${BASE_URL}/v1/payments/${paymentId}/refunds/${refundId}`, 'GET'),
    payment: createLink(`${BASE_URL}/v1/payments/${paymentId}`, 'GET'),
  };
}

export function generateAgreementLinks(
  agreementId: string,
  status: AgreementStatus
): AgreementLinks {
  const links: AgreementLinks = {
    self: createLink(`${BASE_URL}/v1/agreements/${agreementId}`, 'GET'),
  };

  if (status !== 'cancelled') {
    links.cancel = createLink(`${BASE_URL}/v1/agreements/${agreementId}/cancel`, 'POST');
  }

  return links;
}

export function createLink(href: string, method: string): Link {
  return { href, method };
}

export function generatePaginationLinks(
  basePath: string,
  page: number,
  displaySize: number,
  total: number,
  queryParams: Record<string, string> = {}
): {
  self: Link;
  first_page?: Link;
  last_page?: Link;
  prev_page?: Link;
  next_page?: Link;
} {
  const totalPages = Math.ceil(total / displaySize);
  const buildUrl = (pageNum: number): string => {
    const params = new URLSearchParams({
      ...queryParams,
      page: pageNum.toString(),
      display_size: displaySize.toString(),
    });
    return `${BASE_URL}${basePath}?${params.toString()}`;
  };

  const links: {
    self: Link;
    first_page?: Link;
    last_page?: Link;
    prev_page?: Link;
    next_page?: Link;
  } = {
    self: createLink(buildUrl(page), 'GET'),
  };

  if (totalPages > 1) {
    links.first_page = createLink(buildUrl(1), 'GET');
    links.last_page = createLink(buildUrl(totalPages), 'GET');

    if (page > 1) {
      links.prev_page = createLink(buildUrl(page - 1), 'GET');
    }

    if (page < totalPages) {
      links.next_page = createLink(buildUrl(page + 1), 'GET');
    }
  }

  return links;
}

export function mapStatusToRefundStatus(status: string): RefundStatus {
  const statusMap: Record<string, RefundStatus> = {
    submitted: 'submitted',
    success: 'success',
    error: 'error',
  };
  return statusMap[status] || 'submitted';
}
