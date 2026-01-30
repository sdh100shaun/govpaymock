import type {
  Payment,
  Refund,
  Agreement,
  Dispute,
  PaymentEvent,
  RefundStatus,
  DisputeStatus,
  DisputeReason,
  SearchPaymentsQuery,
  SearchRefundsQuery,
  SearchAgreementsQuery,
  SearchDisputesQuery,
} from '../types';
import {
  generatePaymentId,
  generateRefundId,
  generateAgreementId,
  generateDisputeId,
  generateIsoTimestamp,
} from '../utils/generators';

interface RefundWithPaymentId extends Refund {
  payment_id: string;
}

// In-memory data store
class MockDataStore {
  private payments: Map<string, Payment> = new Map();
  private refunds: Map<string, RefundWithPaymentId> = new Map();
  private agreements: Map<string, Agreement> = new Map();
  private disputes: Map<string, Dispute> = new Map();
  private paymentEvents: Map<string, PaymentEvent[]> = new Map();
  private oneTimeTokens: Map<string, string> = new Map(); // token -> paymentId

  // Payment methods
  createPayment(payment: Omit<Payment, 'payment_id'>): Payment {
    const paymentId = generatePaymentId();
    const fullPayment: Payment = {
      ...payment,
      payment_id: paymentId,
    };
    this.payments.set(paymentId, fullPayment);

    // Create initial event
    this.addPaymentEvent(paymentId, payment.state);

    return fullPayment;
  }

  getPayment(paymentId: string): Payment | undefined {
    return this.payments.get(paymentId);
  }

  updatePayment(paymentId: string, updates: Partial<Payment>): Payment | undefined {
    const payment = this.payments.get(paymentId);
    if (!payment) return undefined;

    const updatedPayment = { ...payment, ...updates };
    this.payments.set(paymentId, updatedPayment);

    // Add event if state changed
    if (updates.state) {
      this.addPaymentEvent(paymentId, updates.state);
    }

    return updatedPayment;
  }

  searchPayments(query: SearchPaymentsQuery): {
    results: Payment[];
    total: number;
  } {
    let results = Array.from(this.payments.values());

    // Apply filters
    if (query.reference) {
      results = results.filter((p) => p.reference === query.reference);
    }
    if (query.email) {
      results = results.filter((p) => p.email === query.email);
    }
    if (query.state) {
      results = results.filter((p) => p.state.status === query.state);
    }
    if (query.card_brand) {
      results = results.filter((p) => p.card_details?.card_brand === query.card_brand);
    }
    if (query.from_date) {
      const fromDate = new Date(query.from_date);
      results = results.filter((p) => new Date(p.created_date) >= fromDate);
    }
    if (query.to_date) {
      const toDate = new Date(query.to_date);
      results = results.filter((p) => new Date(p.created_date) <= toDate);
    }
    if (query.agreement_id) {
      // Filter by agreement_id if payment has one
      results = results.filter((p) => {
        const metadata = p.metadata as Record<string, string> | undefined;
        return metadata?.agreement_id === query.agreement_id;
      });
    }

    // Sort by created_date descending
    results.sort(
      (a, b) => new Date(b.created_date).getTime() - new Date(a.created_date).getTime()
    );

    const total = results.length;

    // Pagination
    const page = query.page || 1;
    const displaySize = query.display_size || 500;
    const start = (page - 1) * displaySize;
    results = results.slice(start, start + displaySize);

    return { results, total };
  }

  // Refund methods
  createRefund(
    paymentId: string,
    amount: number,
    status: RefundStatus = 'submitted'
  ): RefundWithPaymentId {
    const refundId = generateRefundId();
    const refund: RefundWithPaymentId = {
      refund_id: refundId,
      payment_id: paymentId,
      amount,
      status,
      created_date: generateIsoTimestamp(),
      _links: {
        self: {
          href: `https://publicapi.payments.service.gov.uk/v1/payments/${paymentId}/refunds/${refundId}`,
          method: 'GET',
        },
        payment: {
          href: `https://publicapi.payments.service.gov.uk/v1/payments/${paymentId}`,
          method: 'GET',
        },
      },
    };
    this.refunds.set(refundId, refund);
    return refund;
  }

  getRefund(refundId: string): RefundWithPaymentId | undefined {
    return this.refunds.get(refundId);
  }

  getRefundsByPaymentId(paymentId: string): RefundWithPaymentId[] {
    return Array.from(this.refunds.values()).filter((r) => r.payment_id === paymentId);
  }

  searchRefunds(query: SearchRefundsQuery): {
    results: RefundWithPaymentId[];
    total: number;
  } {
    let results = Array.from(this.refunds.values());

    if (query.from_date) {
      const fromDate = new Date(query.from_date);
      results = results.filter((r) => new Date(r.created_date) >= fromDate);
    }
    if (query.to_date) {
      const toDate = new Date(query.to_date);
      results = results.filter((r) => new Date(r.created_date) <= toDate);
    }

    // Sort by created_date descending
    results.sort(
      (a, b) => new Date(b.created_date).getTime() - new Date(a.created_date).getTime()
    );

    const total = results.length;

    // Pagination
    const page = query.page || 1;
    const displaySize = query.display_size || 500;
    const start = (page - 1) * displaySize;
    results = results.slice(start, start + displaySize);

    return { results, total };
  }

  // Agreement methods
  createAgreement(agreement: Omit<Agreement, 'agreement_id'>): Agreement {
    const agreementId = generateAgreementId();
    const fullAgreement: Agreement = {
      ...agreement,
      agreement_id: agreementId,
    };
    this.agreements.set(agreementId, fullAgreement);
    return fullAgreement;
  }

  getAgreement(agreementId: string): Agreement | undefined {
    return this.agreements.get(agreementId);
  }

  updateAgreement(
    agreementId: string,
    updates: Partial<Agreement>
  ): Agreement | undefined {
    const agreement = this.agreements.get(agreementId);
    if (!agreement) return undefined;

    const updatedAgreement = { ...agreement, ...updates };
    this.agreements.set(agreementId, updatedAgreement);
    return updatedAgreement;
  }

  searchAgreements(query: SearchAgreementsQuery): {
    results: Agreement[];
    total: number;
  } {
    let results = Array.from(this.agreements.values());

    if (query.reference) {
      results = results.filter((a) => a.reference === query.reference);
    }
    if (query.status) {
      results = results.filter((a) => a.status === query.status);
    }

    // Sort by created_date descending
    results.sort(
      (a, b) => new Date(b.created_date).getTime() - new Date(a.created_date).getTime()
    );

    const total = results.length;

    // Pagination
    const page = query.page || 1;
    const displaySize = query.display_size || 500;
    const start = (page - 1) * displaySize;
    results = results.slice(start, start + displaySize);

    return { results, total };
  }

  // Dispute methods
  createDispute(
    paymentId: string,
    amount: number,
    reason: DisputeReason,
    status: DisputeStatus = 'needs_response'
  ): Dispute {
    const disputeId = generateDisputeId();
    const evidenceDueDate = new Date();
    evidenceDueDate.setDate(evidenceDueDate.getDate() + 7);

    const dispute: Dispute = {
      dispute_id: disputeId,
      payment_id: paymentId,
      amount,
      fee: 1500, // £15.00 fee
      net_amount: status === 'lost' ? -(amount + 1500) : 0,
      reason,
      status,
      created_date: generateIsoTimestamp(),
      evidence_due_date: evidenceDueDate.toISOString(),
      _links: {
        self: {
          href: `https://publicapi.payments.service.gov.uk/v1/disputes/${disputeId}`,
          method: 'GET',
        },
        payment: {
          href: `https://publicapi.payments.service.gov.uk/v1/payments/${paymentId}`,
          method: 'GET',
        },
      },
    };
    this.disputes.set(disputeId, dispute);
    return dispute;
  }

  searchDisputes(query: SearchDisputesQuery): {
    results: Dispute[];
    total: number;
  } {
    let results = Array.from(this.disputes.values());

    if (query.status) {
      results = results.filter((d) => d.status === query.status);
    }
    if (query.from_date) {
      const fromDate = new Date(query.from_date);
      results = results.filter((d) => new Date(d.created_date) >= fromDate);
    }
    if (query.to_date) {
      const toDate = new Date(query.to_date);
      results = results.filter((d) => new Date(d.created_date) <= toDate);
    }

    // Sort by created_date descending
    results.sort(
      (a, b) => new Date(b.created_date).getTime() - new Date(a.created_date).getTime()
    );

    const total = results.length;

    // Pagination
    const page = query.page || 1;
    const displaySize = query.display_size || 500;
    const start = (page - 1) * displaySize;
    results = results.slice(start, start + displaySize);

    return { results, total };
  }

  // Payment events
  addPaymentEvent(paymentId: string, state: Payment['state']): void {
    const event: PaymentEvent = {
      payment_id: paymentId,
      state,
      updated: generateIsoTimestamp(),
      _links: {
        payment_url: {
          href: `https://publicapi.payments.service.gov.uk/v1/payments/${paymentId}`,
          method: 'GET',
        },
      },
    };

    const events = this.paymentEvents.get(paymentId) || [];
    events.push(event);
    this.paymentEvents.set(paymentId, events);
  }

  getPaymentEvents(paymentId: string): PaymentEvent[] {
    return this.paymentEvents.get(paymentId) || [];
  }

  // One-time token methods
  createOneTimeToken(paymentId: string): string {
    const token = `ott_${generatePaymentId()}`;
    this.oneTimeTokens.set(token, paymentId);
    return token;
  }

  getPaymentIdByToken(token: string): string | undefined {
    return this.oneTimeTokens.get(token);
  }

  consumeOneTimeToken(token: string): string | undefined {
    const paymentId = this.oneTimeTokens.get(token);
    if (paymentId) {
      this.oneTimeTokens.delete(token);
    }
    return paymentId;
  }

  // Utility methods
  clear(): void {
    this.payments.clear();
    this.refunds.clear();
    this.agreements.clear();
    this.disputes.clear();
    this.paymentEvents.clear();
    this.oneTimeTokens.clear();
  }

  // Get counts for debugging
  getCounts(): {
    payments: number;
    refunds: number;
    agreements: number;
    disputes: number;
  } {
    return {
      payments: this.payments.size,
      refunds: this.refunds.size,
      agreements: this.agreements.size,
      disputes: this.disputes.size,
    };
  }
}

// Singleton instance
export const mockDataStore = new MockDataStore();
