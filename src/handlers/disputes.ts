import type {
  SearchDisputesQuery,
  DisputeSearchResults,
  ApiErrorResponse,
} from '../types';
import { mockDataStore } from '../store';
import { generatePaginationLinks } from '../utils/generators';

export interface DisputeHandlerResponse<T> {
  statusCode: number;
  body: T | ApiErrorResponse;
}

export async function searchDisputes(
  query: SearchDisputesQuery
): Promise<DisputeHandlerResponse<DisputeSearchResults>> {
  const page = query.page || 1;
  const displaySize = Math.min(query.display_size || 500, 500);

  const { results, total } = mockDataStore.searchDisputes({
    ...query,
    page,
    display_size: displaySize,
  });

  const response: DisputeSearchResults = {
    total,
    count: results.length,
    page,
    results,
    _links: generatePaginationLinks('/v1/disputes', page, displaySize, total),
  };

  return {
    statusCode: 200,
    body: response,
  };
}
