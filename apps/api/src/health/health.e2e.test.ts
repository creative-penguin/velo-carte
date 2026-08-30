import type { Server } from 'node:http';

import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { healthResponseSchema, problemDetailsSchema } from '@velo/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AppModule } from '../app.module';
import { ProblemDetailsFilter } from '../common/filters/problem-details.filter';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';

// A DATABASE_URL is required by the env schema even though this suite never queries it.
process.env.DATABASE_URL ??= 'postgres://velo:velo@localhost:5432/velo_carte_test';
process.env.NODE_ENV = 'test';

describe('GET /v1/health (e2e)', () => {
  let app: INestApplication;
  let httpServer: Server;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('v1');
    app.useGlobalPipes(new ZodValidationPipe());
    app.useGlobalFilters(app.get(ProblemDetailsFilter));
    await app.init();
    httpServer = app.getHttpServer() as Server;
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns the contract-shaped health response', async () => {
    const response = await request(httpServer).get('/v1/health').expect(200);
    expect(() => healthResponseSchema.parse(response.body)).not.toThrow();
    expect(response.body).toMatchObject({ status: 'ok', routing: 'down' });
  });

  it('returns application/problem+json for an unknown route', async () => {
    const response = await request(httpServer).get('/v1/does-not-exist').expect(404);
    expect(response.headers['content-type']).toContain('application/problem+json');
    const body = problemDetailsSchema.parse(response.body);
    expect(body.status).toBe(404);
    expect(body.type).toContain('not-found');
  });
});
