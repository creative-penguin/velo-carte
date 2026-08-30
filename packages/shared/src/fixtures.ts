/**
 * Representative fixtures for every schema, used by round-trip tests. Fixtures are plain
 * JSON-shaped literals (the wire shape) rather than the post-`.parse()` branded types, so
 * this file doubles as executable documentation of what a valid request/response looks like.
 */

export const waypointFixture = {
  location: [2.3522, 48.8566],
  name: 'Paris',
  type: 'stop',
};

export const routeOptionsFixture = {
  preference: 'velo_first',
  eBike: false,
  avoidSteep: false,
  alternatives: 2,
  locale: 'fr',
};

const routeGeometryFixture = {
  type: 'LineString',
  coordinates: [
    [2.3522, 48.8566, 35],
    [2.36, 48.86, 40],
  ],
};

export const routeFixture = {
  id: 'route-1',
  distanceM: 12_500,
  durationS: 2_700,
  ascentM: 82,
  descentM: 60,
  bbox: [2.3, 48.8, 2.4, 48.9],
  geometry: routeGeometryFixture,
  instructions: [
    {
      text: 'Turn left onto Rue de Rivoli',
      distanceM: 350,
      durationS: 60,
      sign: -2,
      streetName: 'Rue de Rivoli',
      interval: [0, 4],
      dismount: false,
    },
  ],
  stats: {
    bikeInfraRatio: 0.68,
    networkBreakdown: { NATIONAL: 8_000, MISSING: 4_500 },
    roadClassBreakdown: { CYCLEWAY: 8_500, RESIDENTIAL: 4_000 },
    surfaceBreakdown: { asphalt: 12_500 },
    namedRoutes: [{ name: 'EuroVelo 6', network: 'INTERNATIONAL', distanceM: 6_000 }],
    maxGradient: 0.06,
    steepDistanceM: 0,
  },
  cumulativeDistanceM: [0, 12_500],
};

export const healthResponseFixture = {
  status: 'ok',
  version: '0.0.0',
  routing: 'up',
  regions: ['fr', 'be', 'nl'],
};

export const planRouteRequestFixture = {
  waypoints: [waypointFixture, { ...waypointFixture, name: 'Versailles' }],
  options: routeOptionsFixture,
};

export const planRouteResponseFixture = {
  routes: [routeFixture],
  attribution: '© OpenStreetMap contributors',
  computedAtMs: 1_700_000_000_000,
};

export const matchRouteRequestFixture = {
  points: [waypointFixture.location, waypointFixture.location],
  timestampsMs: [1_700_000_000_000, 1_700_000_060_000],
  preference: 'balanced',
};

export const matchRouteResponseFixture = {
  route: routeFixture,
  matchedRatio: 0.94,
};

export const elevationProfileRequestFixture = {
  coordinates: [waypointFixture.location, waypointFixture.location],
};

export const elevationProfileResponseFixture = {
  elevationsM: [35, 40, 38],
  ascentM: 12,
  descentM: 9,
};

export const geocodeResultFixture = {
  id: 'osm:node:123',
  name: 'Paris',
  label: 'Paris, Île-de-France, France',
  location: waypointFixture.location,
  kind: 'city',
  countryCode: 'FR',
  distanceM: 1_200,
};

export const geocodeSearchResponseFixture = {
  results: [geocodeResultFixture],
};

export const savedRouteFixture = {
  id: 'saved-1',
  name: 'Loire à Vélo weekend',
  notes: 'Start early to beat the heat.',
  favourite: true,
  waypoints: [waypointFixture],
  options: routeOptionsFixture,
  distanceM: 82_000,
  ascentM: 320,
  bbox: [0, 47, 2, 48],
  previewGeometry: routeGeometryFixture,
  createdAtMs: 1_700_000_000_000,
  updatedAtMs: 1_700_000_100_000,
};

export const savedRoutesListResponseFixture = {
  items: [savedRouteFixture],
  nextCursor: 'cursor-abc',
};

export const rideSummaryFixture = {
  id: 'ride-1',
  clientId: 'client-uuid-1',
  name: 'Evening loop',
  startedAtMs: 1_700_000_000_000,
  endedAtMs: 1_700_003_600_000,
  distanceM: 28_000,
  movingDurationS: 3_400,
  ascentM: 210,
  avgSpeedMps: 8.2,
  maxSpeedMps: 14.5,
  bbox: [2.2, 48.8, 2.4, 48.95],
  bikeInfraRatio: 0.55,
};

export const rideFixture = {
  ...rideSummaryFixture,
  track: routeGeometryFixture,
  timestampsMs: [1_700_000_000_000, 1_700_000_060_000],
};

export const ridesListResponseFixture = {
  items: [rideSummaryFixture],
};

export const rideSyncResponseFixture = {
  applied: ['client-uuid-1'],
  conflicts: [{ clientId: 'client-uuid-2', server: rideSummaryFixture }],
};

export const userFixture = {
  id: 'user-1',
  email: 'rider@example.com',
  displayName: 'Rider',
  units: 'metric',
  locale: 'fr',
  defaultPreference: 'balanced',
  createdAtMs: 1_700_000_000_000,
};

export const identityFixture = {
  id: 'identity-1',
  kind: 'password',
  email: 'rider@example.com',
  emailVerified: true,
  isPrivateRelay: false,
  createdAtMs: 1_700_000_000_000,
  lastUsedAtMs: 1_700_000_050_000,
};

export const tokenPairFixture = {
  accessToken: 'access-token',
  expiresInS: 3600,
  refreshToken: 'refresh-token',
  user: userFixture,
};

export const oauthAuthResultSignedInFixture = {
  outcome: 'signed_in',
  ...tokenPairFixture,
};

export const oauthAuthResultLinkRequiredFixture = {
  outcome: 'link_required',
  linkChallenge: 'challenge-token',
  maskedEmail: 'r***@example.com',
  existingMethods: ['password'],
};

export const problemDetailsFixture = {
  type: 'https://velocarte.app/problems/no-route-found',
  title: 'No route found',
  status: 422,
  detail: 'No waypoint pair is connected on the cycling network.',
};
