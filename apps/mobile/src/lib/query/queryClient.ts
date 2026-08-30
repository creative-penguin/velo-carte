import { QueryClient } from '@tanstack/react-query';

import { ApiError } from '../api/client';

function isRetryableStatus(status: number): boolean {
  return status === 408 || status === 429 || status >= 500;
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (failureCount, error) => {
        if (error instanceof ApiError) {
          return isRetryableStatus(error.status) && failureCount < 2;
        }
        return failureCount < 2;
      },
    },
  },
});
