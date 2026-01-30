import type {
  Agreement,
  CreateAgreementRequest,
  SearchAgreementsQuery,
  AgreementSearchResults,
  ApiErrorResponse,
} from '../types';
import { mockDataStore } from '../store';
import {
  generateIsoTimestamp,
  generateAgreementLinks,
  generatePaginationLinks,
} from '../utils/generators';
import { validateCreateAgreementRequest } from '../utils/validation';
import { getConfig } from '../config/environment';

export interface AgreementHandlerResponse<T> {
  statusCode: number;
  body: T | ApiErrorResponse;
}

export async function createAgreement(
  request: CreateAgreementRequest
): Promise<AgreementHandlerResponse<Agreement>> {
  const config = getConfig();

  // Validate request
  if (config.enableValidation) {
    const errors = validateCreateAgreementRequest(request);
    if (errors.length > 0) {
      return {
        statusCode: 400,
        body: { errors },
      };
    }
  }

  const agreementData: Omit<Agreement, 'agreement_id'> = {
    reference: request.reference,
    description: request.description,
    user_identifier: request.user_identifier,
    status: 'created',
    created_date: generateIsoTimestamp(),
    _links: generateAgreementLinks('placeholder', 'created'),
  };

  const agreement = mockDataStore.createAgreement(agreementData);

  // Update links with actual agreement_id
  agreement._links = generateAgreementLinks(agreement.agreement_id, agreement.status);

  return {
    statusCode: 201,
    body: agreement,
  };
}

export async function getAgreement(
  agreementId: string
): Promise<AgreementHandlerResponse<Agreement>> {
  const agreement = mockDataStore.getAgreement(agreementId);

  if (!agreement) {
    return {
      statusCode: 404,
      body: {
        code: 'P2100',
        description: `Agreement with ID ${agreementId} not found`,
      },
    };
  }

  return {
    statusCode: 200,
    body: agreement,
  };
}

export async function searchAgreements(
  query: SearchAgreementsQuery
): Promise<AgreementHandlerResponse<AgreementSearchResults>> {
  const page = query.page || 1;
  const displaySize = Math.min(query.display_size || 500, 500);

  const { results, total } = mockDataStore.searchAgreements({
    ...query,
    page,
    display_size: displaySize,
  });

  const response: AgreementSearchResults = {
    total,
    count: results.length,
    page,
    results,
    _links: generatePaginationLinks('/v1/agreements', page, displaySize, total),
  };

  return {
    statusCode: 200,
    body: response,
  };
}

export async function cancelAgreement(
  agreementId: string
): Promise<AgreementHandlerResponse<null>> {
  const agreement = mockDataStore.getAgreement(agreementId);

  if (!agreement) {
    return {
      statusCode: 404,
      body: {
        code: 'P2100',
        description: `Agreement with ID ${agreementId} not found`,
      },
    };
  }

  // Check if agreement can be cancelled
  if (agreement.status === 'cancelled') {
    return {
      statusCode: 400,
      body: {
        code: 'P2101',
        description: 'Agreement is already cancelled',
      },
    };
  }

  mockDataStore.updateAgreement(agreementId, {
    status: 'cancelled',
    cancelled_date: generateIsoTimestamp(),
    _links: generateAgreementLinks(agreementId, 'cancelled'),
  });

  return {
    statusCode: 204,
    body: null,
  };
}

// Simulate activating an agreement (for testing purposes)
export async function activateAgreement(
  agreementId: string
): Promise<AgreementHandlerResponse<Agreement>> {
  const agreement = mockDataStore.getAgreement(agreementId);

  if (!agreement) {
    return {
      statusCode: 404,
      body: {
        code: 'P2100',
        description: `Agreement with ID ${agreementId} not found`,
      },
    };
  }

  if (agreement.status !== 'created') {
    return {
      statusCode: 400,
      body: {
        code: 'P2102',
        description: `Agreement cannot be activated - current status is ${agreement.status}`,
      },
    };
  }

  const updatedAgreement = mockDataStore.updateAgreement(agreementId, {
    status: 'active',
    payment_instrument: {
      type: 'card',
      card_details: {
        card_brand: 'Visa',
        card_type: 'debit',
        cardholder_name: 'Test User',
        expiry_date: '12/25',
        first_digits_card_number: '424242',
        last_digits_card_number: '4242',
      },
    },
    _links: generateAgreementLinks(agreementId, 'active'),
  });

  return {
    statusCode: 200,
    body: updatedAgreement as Agreement,
  };
}
