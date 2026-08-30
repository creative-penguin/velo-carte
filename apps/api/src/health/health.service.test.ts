import { healthResponseSchema } from '@velo/shared';
import { describe, expect, it } from 'vitest';

import type { Env } from '../config/env.schema';

import { HealthService } from './health.service';

const fakeEnv: Env = {
  NODE_ENV: 'test',
  PORT: 3000,
  DATABASE_URL: 'postgres://user:pass@localhost:5432/velo_carte',
  CORS_ORIGIN: '*',
  THROTTLE_TTL_MS: 60_000,
  THROTTLE_LIMIT: 100,
  LOG_LEVEL: 'error',
  API_VERSION: '1.2.3',
};

describe('HealthService', () => {
  it('returns a contract-shaped response with routing down (pre Phase 1)', () => {
    const service = new HealthService(fakeEnv);
    const result = service.check();
    expect(() => healthResponseSchema.parse(result)).not.toThrow();
    expect(result).toEqual({ status: 'ok', version: '1.2.3', routing: 'down', regions: [] });
  });
});
