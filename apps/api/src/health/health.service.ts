import { Inject, Injectable } from '@nestjs/common';
import { healthResponseSchema, type HealthResponse } from '@velo/shared';

import type { Env } from '../config/env.schema';
import { ENV } from '../config/env.tokens';

@Injectable()
export class HealthService {
  constructor(@Inject(ENV) private readonly env: Env) {}

  check(): HealthResponse {
    return healthResponseSchema.parse({
      status: 'ok',
      version: this.env.API_VERSION,
      // Routing reports 'down' until Phase 1 wires up GraphHopper.
      routing: 'down',
      regions: [],
    });
  }
}
