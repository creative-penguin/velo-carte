import { problemDetailsSchema } from '@velo/shared';
import type { z } from 'zod';

import { ApiError } from './apiError';
import { getApiBaseUrl } from './config';

/**
 * The one place `fetch()` is allowed to run (enforced by eslint `no-restricted-syntax`, see
 * eslint.config.mjs). Every network call goes through `apiRequest` so auth, retries and
 * error mapping live in exactly one place.
 */

export type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'DELETE';

export interface RequestOptions {
  method?: HttpMethod;
  path: string;
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined>;
  accessToken?: string;
  /** Number of retries on a retryable (408/429/502/503/504) response. Default 2. */
  retries?: number;
}

const RETRYABLE_STATUS = new Set([408, 429, 502, 503, 504]);
const UNKNOWN_PROBLEM = {
  type: 'https://velocarte.app/problems/unknown',
  title: 'Unknown error',
  status: 0,
};

function buildUrl(path: string, query: RequestOptions['query']): string {
  const base = getApiBaseUrl().replace(/\/$/, '');
  const url = new URL(`${base}/${path.replace(/^\//, '')}`);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) {
        url.searchParams.set(key, String(value));
      }
    }
  }
  return url.toString();
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function performRequest(options: RequestOptions): Promise<Response> {
  const { method = 'GET', path, body, query, accessToken } = options;
  return fetch(buildUrl(path, query), {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

export async function apiRequest<T>(
  options: RequestOptions & { schema: z.ZodType<T> },
): Promise<T> {
  const { schema, retries = 2, ...requestOptions } = options;

  for (let attempt = 0; ; attempt++) {
    const response = await performRequest(requestOptions);

    if (response.ok) {
      const json: unknown = response.status === 204 ? undefined : await response.json();
      return schema.parse(json);
    }

    if (RETRYABLE_STATUS.has(response.status) && attempt < retries) {
      await sleep(2 ** attempt * 200);
      continue;
    }

    const problemJson: unknown = await response
      .json()
      .catch(() => ({ ...UNKNOWN_PROBLEM, status: response.status }));
    throw new ApiError(problemDetailsSchema.parse(problemJson));
  }
}

export { ApiError } from './apiError';
export { getApiBaseUrl } from './config';
