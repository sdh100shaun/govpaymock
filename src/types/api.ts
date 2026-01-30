// GOV.UK Pay API Types
// Based on https://docs.payments.service.gov.uk/api_reference/

// ============================================================================
// Common Types
// ============================================================================

export type PaymentStatus =
  | 'created'
  | 'started'
  | 'submitted'
  | 'capturable'
  | 'success'
  | 'failed'
  | 'cancelled'
  | 'error';

export type RefundStatus = 'submitted' | 'success' | 'error';

export type AgreementStatus = 'created' | 'active' | 'cancelled' | 'inactive';

export type DisputeStatus = 'needs_response' | 'won' | 'lost' | 'under_review';

export type DisputeReason =
  | 'credit_not_processed'
  | 'duplicate'
  | 'fraudulent'
  | 'general'
  | 'product_not_received'
  | 'product_unacceptable'
  | 'unrecognised'
  | 'subscription_cancelled'
  | 'other';

export type CardType = 'debit' | 'credit' | 'prepaid' | null;

export type AuthorisationMode = 'web' | 'agreement' | 'moto_api';

export type Language = 'en' | 'cy';

export type WalletType = 'Apple Pay' | 'Google Pay' | null;

// ============================================================================
// Address
// ============================================================================

export interface Address {
  line1: string;
  line2?: string;
  city: string;
  postcode: string;
  country: string; // ISO 3166-1 alpha-2
}

// ============================================================================
// Card Details
// ============================================================================

export interface CardDetails {
  card_brand: string;
  card_type: CardType;
  cardholder_name: string;
  expiry_date: string; // MM/YY
  first_digits_card_number: string;
  last_digits_card_number: string;
  billing_address?: Address;
  wallet_type?: WalletType;
}

// ============================================================================
// Payment State
// ============================================================================

export interface PaymentState {
  status: PaymentStatus;
  finished: boolean;
  message?: string;
  code?: string;
  can_retry?: boolean;
}

// ============================================================================
// Links
// ============================================================================

export interface Link {
  href: string;
  method: string;
}

export interface PaymentLinks {
  self: Link;
  next_url?: Link;
  next_url_post?: Link;
  events?: Link;
  refunds?: Link;
  cancel?: Link;
  capture?: Link;
}

export interface RefundLinks {
  self: Link;
  payment: Link;
}

export interface AgreementLinks {
  self: Link;
  cancel?: Link;
}

export interface PaginationLinks {
  self: Link;
  first_page?: Link;
  last_page?: Link;
  prev_page?: Link;
  next_page?: Link;
}

// ============================================================================
// Summaries
// ============================================================================

export interface RefundSummary {
  status: 'pending' | 'available' | 'full' | 'unavailable';
  amount_available: number;
  amount_submitted: number;
}

export interface SettlementSummary {
  capture_submit_time?: string;
  captured_date?: string;
  settled_date?: string;
}

export interface AuthorisationSummary {
  three_d_secure?: {
    required: boolean;
  };
}

// ============================================================================
// Metadata
// ============================================================================

export type Metadata = Record<string, string>;

// ============================================================================
// Payment Requests
// ============================================================================

export interface PrefilledCardholderDetails {
  cardholder_name?: string;
  billing_address?: Address;
}

export interface CreatePaymentRequest {
  amount: number; // in pence, max 10,000,000
  reference: string; // max 255 chars
  description: string; // max 255 chars
  return_url: string; // max 2000 chars
  email?: string;
  language?: Language;
  metadata?: Metadata;
  delayed_capture?: boolean;
  moto?: boolean;
  prefilled_cardholder_details?: PrefilledCardholderDetails;
  // For recurring payments
  set_up_agreement?: string;
  agreement_id?: string;
  authorisation_mode?: AuthorisationMode;
}

// ============================================================================
// Payment Responses
// ============================================================================

export interface Payment {
  payment_id: string;
  amount: number;
  description: string;
  reference: string;
  language: Language;
  state: PaymentState;
  payment_provider: string;
  created_date: string; // ISO 8601
  email?: string;
  card_details?: CardDetails;
  delayed_capture: boolean;
  moto: boolean;
  metadata?: Metadata;
  refund_summary: RefundSummary;
  settlement_summary: SettlementSummary;
  authorisation_mode: AuthorisationMode;
  authorisation_summary?: AuthorisationSummary;
  return_url: string;
  provider_id?: string;
  corporate_card_surcharge?: number;
  total_amount?: number;
  fee?: number;
  net_amount?: number;
  _links: PaymentLinks;
}

export interface PaymentCreatedResponse extends Payment {
  next_url: string;
}

export interface PaymentEvent {
  payment_id: string;
  state: PaymentState;
  updated: string; // ISO 8601
  _links: {
    payment_url: Link;
  };
}

export interface PaymentEventsResponse {
  payment_id: string;
  events: PaymentEvent[];
  _links: {
    self: Link;
  };
}

// ============================================================================
// Refund Types
// ============================================================================

export interface CreateRefundRequest {
  amount: number; // in pence, min 1, max 10,000,000
  refund_amount_available?: number;
}

export interface Refund {
  refund_id: string;
  amount: number;
  status: RefundStatus;
  created_date: string; // ISO 8601
  settlement_summary?: SettlementSummary;
  _links: RefundLinks;
}

export interface PaymentRefundsResponse {
  payment_id: string;
  _embedded: {
    refunds: Refund[];
  };
  _links: {
    self: Link;
    payment: Link;
  };
}

// ============================================================================
// Agreement Types
// ============================================================================

export interface CreateAgreementRequest {
  reference: string; // max 255 chars
  description: string; // max 255 chars
  user_identifier: string; // max 255 chars
}

export interface PaymentInstrument {
  type: 'card';
  card_details: CardDetails;
}

export interface Agreement {
  agreement_id: string;
  reference: string;
  description: string;
  status: AgreementStatus;
  user_identifier: string;
  created_date: string; // ISO 8601
  payment_instrument?: PaymentInstrument;
  cancelled_date?: string;
  _links: AgreementLinks;
}

// ============================================================================
// Dispute Types
// ============================================================================

export interface Dispute {
  dispute_id: string;
  payment_id: string;
  amount: number;
  fee: number;
  net_amount: number;
  reason: DisputeReason;
  status: DisputeStatus;
  created_date: string; // ISO 8601
  evidence_due_date: string; // ISO 8601
  settled_date?: string;
  _links: {
    self: Link;
    payment: Link;
  };
}

// ============================================================================
// MOTO Types
// ============================================================================

export interface AuthorisationRequest {
  one_time_token: string;
  card_number: string; // 12-19 digits
  cvc: string; // 3-4 digits
  expiry_date: string; // MM/YY
  cardholder_name: string;
}

export interface AuthorisationResponse {
  authorisation_success: boolean;
}

// ============================================================================
// Search Types
// ============================================================================

export interface SearchPaymentsQuery {
  reference?: string;
  email?: string;
  state?: PaymentStatus;
  card_brand?: string;
  from_date?: string;
  to_date?: string;
  page?: number;
  display_size?: number;
  from_settled_date?: string;
  to_settled_date?: string;
  agreement_id?: string;
}

export interface SearchRefundsQuery {
  from_date?: string;
  to_date?: string;
  from_settled_date?: string;
  to_settled_date?: string;
  page?: number;
  display_size?: number;
}

export interface SearchAgreementsQuery {
  reference?: string;
  status?: AgreementStatus;
  page?: number;
  display_size?: number;
}

export interface SearchDisputesQuery {
  from_date?: string;
  to_date?: string;
  from_settled_date?: string;
  to_settled_date?: string;
  page?: number;
  display_size?: number;
  status?: DisputeStatus;
}

// ============================================================================
// Search Results
// ============================================================================

export interface SearchResults<T> {
  total: number;
  count: number;
  page: number;
  results: T[];
  _links: PaginationLinks;
}

export type PaymentSearchResults = SearchResults<Payment>;
export type RefundSearchResults = SearchResults<Refund & { payment_id: string }>;
export type AgreementSearchResults = SearchResults<Agreement>;
export type DisputeSearchResults = SearchResults<Dispute>;

// ============================================================================
// Error Types
// ============================================================================

export interface ApiError {
  field?: string;
  code: string;
  description: string;
}

export interface ApiErrorResponse {
  error_identifier?: string;
  errors?: ApiError[];
  // Legacy format
  code?: string;
  description?: string;
}
