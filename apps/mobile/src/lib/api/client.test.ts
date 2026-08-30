import { describe, expect, it, jest, beforeEach } from '@jest/globals';
import { z } from 'zod';

import { ApiError } from './apiError';
import { apiRequest } from './client';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('apiRequest', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
  });

  it('parses a successful response with the given schema', async () => {
    const schema = z.object({ status: z.literal('ok') });
    jest.spyOn(global, 'fetch').mockResolvedValue(jsonResponse(200, { status: 'ok' }));

    const result = await apiRequest({ path: '/health', schema });
    expect(result).toEqual({ status: 'ok' });
  });

  it('throws ApiError with the parsed problem+json body on a non-retryable error', async () => {
    const problem = {
      type: 'https://velocarte.app/problems/not-found',
      title: 'Not found',
      status: 404,
    };
    jest.spyOn(global, 'fetch').mockResolvedValue(jsonResponse(404, problem));

    await expect(apiRequest({ path: '/missing', schema: z.unknown() })).rejects.toThrow(ApiError);
  });

  it('retries a 503 before giving up', async () => {
    const fetchMock = jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(jsonResponse(503, { type: 'x', title: 'down', status: 503 }))
      .mockResolvedValueOnce(jsonResponse(200, { status: 'ok' }));

    const result = await apiRequest({
      path: '/health',
      schema: z.object({ status: z.string() }),
      retries: 1,
    });
    expect(result).toEqual({ status: 'ok' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
