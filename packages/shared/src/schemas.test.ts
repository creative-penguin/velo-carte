import { describe, expect, it } from 'vitest';
import type { ZodTypeAny } from 'zod';

import { identitySchema, tokenPairSchema, oauthAuthResultSchema } from './auth';
import * as fixtures from './fixtures';
import { geocodeResultSchema, geocodeSearchResponseSchema } from './geocode';
import { problemDetailsSchema, PROBLEM_TYPES, PROBLEM_BASE_URI } from './problem';
import {
  rideSchema,
  rideSummarySchema,
  ridesListResponseSchema,
  rideSyncResponseSchema,
} from './ride';
import {
  healthResponseSchema,
  planRouteRequestSchema,
  planRouteResponseSchema,
  matchRouteRequestSchema,
  matchRouteResponseSchema,
  elevationProfileRequestSchema,
  elevationProfileResponseSchema,
  waypointSchema,
  routeOptionsSchema,
  routeSchema,
} from './route';
import { savedRouteSchema, savedRoutesListResponseSchema } from './savedRoute';
import { userSchema } from './user';

describe('schema round-trips (§1-2 of API-CONTRACT.md)', () => {
  it.each([
    ['waypointSchema', waypointSchema, fixtures.waypointFixture],
    ['routeOptionsSchema', routeOptionsSchema, fixtures.routeOptionsFixture],
    ['routeSchema', routeSchema, fixtures.routeFixture],
    ['healthResponseSchema', healthResponseSchema, fixtures.healthResponseFixture],
    ['planRouteRequestSchema', planRouteRequestSchema, fixtures.planRouteRequestFixture],
    ['planRouteResponseSchema', planRouteResponseSchema, fixtures.planRouteResponseFixture],
    ['matchRouteRequestSchema', matchRouteRequestSchema, fixtures.matchRouteRequestFixture],
    ['matchRouteResponseSchema', matchRouteResponseSchema, fixtures.matchRouteResponseFixture],
    [
      'elevationProfileRequestSchema',
      elevationProfileRequestSchema,
      fixtures.elevationProfileRequestFixture,
    ],
    [
      'elevationProfileResponseSchema',
      elevationProfileResponseSchema,
      fixtures.elevationProfileResponseFixture,
    ],
    ['geocodeResultSchema', geocodeResultSchema, fixtures.geocodeResultFixture],
    [
      'geocodeSearchResponseSchema',
      geocodeSearchResponseSchema,
      fixtures.geocodeSearchResponseFixture,
    ],
    ['savedRouteSchema', savedRouteSchema, fixtures.savedRouteFixture],
    [
      'savedRoutesListResponseSchema',
      savedRoutesListResponseSchema,
      fixtures.savedRoutesListResponseFixture,
    ],
    ['rideSummarySchema', rideSummarySchema, fixtures.rideSummaryFixture],
    ['rideSchema', rideSchema, fixtures.rideFixture],
    ['ridesListResponseSchema', ridesListResponseSchema, fixtures.ridesListResponseFixture],
    ['rideSyncResponseSchema', rideSyncResponseSchema, fixtures.rideSyncResponseFixture],
    ['userSchema', userSchema, fixtures.userFixture],
    ['identitySchema', identitySchema, fixtures.identityFixture],
    ['tokenPairSchema', tokenPairSchema, fixtures.tokenPairFixture],
    [
      'oauthAuthResultSchema (signed_in)',
      oauthAuthResultSchema,
      fixtures.oauthAuthResultSignedInFixture,
    ],
    [
      'oauthAuthResultSchema (link_required)',
      oauthAuthResultSchema,
      fixtures.oauthAuthResultLinkRequiredFixture,
    ],
    ['problemDetailsSchema', problemDetailsSchema, fixtures.problemDetailsFixture],
  ] satisfies Array<[string, ZodTypeAny, unknown]>)(
    '%s parses its fixture without throwing',
    (_name, schema, fixture) => {
      const result = schema.parse(fixture);
      expect(result).toBeDefined();
    },
  );

  it('lonLatSchema brands a plain [lon, lat] tuple and rejects out-of-range values', () => {
    const parsed = waypointSchema.parse(fixtures.waypointFixture);
    expect(parsed.location[0]).toBeCloseTo(2.3522);
    expect(parsed.location[1]).toBeCloseTo(48.8566);
    expect(() =>
      waypointSchema.parse({ ...fixtures.waypointFixture, location: [200, 0] }),
    ).toThrow();
  });

  it('rejects a plan-route request with fewer than 2 waypoints', () => {
    expect(() =>
      planRouteRequestSchema.parse({
        ...fixtures.planRouteRequestFixture,
        waypoints: [fixtures.waypointFixture],
      }),
    ).toThrow();
  });
});

describe('PROBLEM_TYPES', () => {
  it('has a value for every error catalogue entry in API-CONTRACT.md §4', () => {
    const expected = [
      'no-route-found',
      'point-not-routable',
      'outside-coverage',
      'too-many-waypoints',
      'routing-unavailable',
      'geocode-unavailable',
      'validation-failed',
      'unauthorized',
      'forbidden',
      'not-found',
      'rate-limited',
      'conflict',
      'email-not-verified',
      'invalid-credentials',
      'identity-already-linked',
      'last-identity',
      'link-challenge-invalid',
      'weak-password',
    ];
    expect(Object.values(PROBLEM_TYPES).sort()).toEqual(expected.sort());
  });

  it('the base URI plus a type value forms an absolute URI', () => {
    expect(`${PROBLEM_BASE_URI}${PROBLEM_TYPES.noRouteFound}`).toBe(
      'https://velocarte.app/problems/no-route-found',
    );
  });
});
