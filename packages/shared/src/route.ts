import { lonLat, type LonLat } from '@velo/geo';
import { z } from 'zod';

/** GeoJSON order, always: `[longitude, latitude]`. Ranges are validated at the boundary. */
export const lonLatSchema: z.ZodType<LonLat, z.ZodTypeDef, [number, number]> = z
  .tuple([z.number().finite().min(-180).max(180), z.number().finite().min(-90).max(90)])
  .transform(([lon, lat]) => lonLat(lon, lat));

export const routePreferenceSchema = z.enum([
  'velo_first',
  'balanced',
  'fastest',
  'quiet',
  'gravel',
]);
export type RoutePreference = z.infer<typeof routePreferenceSchema>;

export const bikeNetworkSchema = z.enum([
  'INTERNATIONAL',
  'NATIONAL',
  'REGIONAL',
  'LOCAL',
  'MISSING',
]);
export type BikeNetwork = z.infer<typeof bikeNetworkSchema>;

export const surfaceSchema = z.enum([
  'paved',
  'asphalt',
  'concrete',
  'gravel',
  'compacted',
  'ground',
  'dirt',
  'sand',
  'cobblestone',
  'other',
  'unknown',
]);
export type Surface = z.infer<typeof surfaceSchema>;

export const roadClassSchema = z.enum([
  'CYCLEWAY',
  'PATH',
  'TRACK',
  'FOOTWAY',
  'PEDESTRIAN',
  'LIVING_STREET',
  'RESIDENTIAL',
  'UNCLASSIFIED',
  'TERTIARY',
  'SECONDARY',
  'PRIMARY',
  'TRUNK',
  'MOTORWAY',
  'OTHER',
]);
export type RoadClass = z.infer<typeof roadClassSchema>;

export const waypointSchema = z.object({
  location: lonLatSchema,
  /** User-facing label; echoed back unchanged. */
  name: z.string().optional(),
  /** 'via' points may be reordered by optimisation; 'stop' points may not. */
  type: z.enum(['stop', 'via']).optional(),
});
export type Waypoint = z.infer<typeof waypointSchema>;

export const routeOptionsSchema = z.object({
  preference: routePreferenceSchema,
  /** Softens gradient penalties and raises the speed model. */
  eBike: z.boolean().optional(),
  /** Adds an average_slope penalty on top of the chosen preference. */
  avoidSteep: z.boolean().optional(),
  avoidFerries: z.boolean().optional(),
  /** Refuse unpaved surfaces regardless of preference. Ignored for `gravel`. */
  pavedOnly: z.boolean().optional(),
  /** 0-3. Server may return fewer. */
  alternatives: z.number().int().min(0).max(3).optional(),
  /** BCP 47. Drives instruction language. Default 'en'. */
  locale: z.string().optional(),
});
export type RouteOptions = z.infer<typeof routeOptionsSchema>;

export const instructionSchema = z.object({
  /** Localised, ready to display and to speak. */
  text: z.string(),
  distanceM: z.number().nonnegative(),
  durationS: z.number().nonnegative(),
  /** GraphHopper sign convention: -3..3 turns, 4 finish, 5 via, 6 roundabout, etc. */
  sign: z.number().int(),
  streetName: z.string(),
  /** [startIndex, endIndex] into RouteGeometry.coordinates */
  interval: z.tuple([z.number().int().nonnegative(), z.number().int().nonnegative()]),
  exitNumber: z.number().int().optional(),
  /** Present when the rider must dismount (steps, pedestrian zone). */
  dismount: z.boolean().optional(),
});
export type Instruction = z.infer<typeof instructionSchema>;

export const routeStatsSchema = z.object({
  /** 0-1. Share of distance on cycleway, signed network, or tagged bike lane. */
  bikeInfraRatio: z.number().min(0).max(1),
  /** Distance in metres keyed by value. Keys with 0 distance are omitted. */
  networkBreakdown: z.record(bikeNetworkSchema, z.number().nonnegative()),
  roadClassBreakdown: z.record(roadClassSchema, z.number().nonnegative()),
  surfaceBreakdown: z.record(surfaceSchema, z.number().nonnegative()),
  /** Named signed routes traversed, e.g. [{ name: 'EuroVelo 6', distanceM: 18420 }] */
  namedRoutes: z.array(
    z.object({ name: z.string(), network: bikeNetworkSchema, distanceM: z.number().nonnegative() }),
  ),
  maxGradient: z.number(),
  steepDistanceM: z.number().nonnegative(),
});
export type RouteStats = z.infer<typeof routeStatsSchema>;

export const bboxSchema = z.tuple([z.number(), z.number(), z.number(), z.number()]);

export const routeGeometrySchema = z.object({
  type: z.literal('LineString'),
  /** [lon, lat, elevationM][] - elevation always present. */
  coordinates: z.array(z.tuple([z.number(), z.number(), z.number()])),
});
export type RouteGeometry = z.infer<typeof routeGeometrySchema>;

export const routeSchema = z.object({
  /** Stable within a response; used as a React key and for selection. */
  id: z.string(),
  distanceM: z.number().nonnegative(),
  durationS: z.number().nonnegative(),
  ascentM: z.number().nonnegative(),
  descentM: z.number().nonnegative(),
  bbox: bboxSchema,
  geometry: routeGeometrySchema,
  instructions: z.array(instructionSchema),
  stats: routeStatsSchema,
  /** Cumulative distance at each coordinate index; lets the app draw the profile cheaply. */
  cumulativeDistanceM: z.array(z.number().nonnegative()),
});
export type Route = z.infer<typeof routeSchema>;

export const healthResponseSchema = z.object({
  status: z.literal('ok'),
  version: z.string(),
  routing: z.enum(['up', 'degraded', 'down']),
  regions: z.array(z.string()),
});
export type HealthResponse = z.infer<typeof healthResponseSchema>;

export const planRouteRequestSchema = z.object({
  waypoints: z.array(waypointSchema).min(2).max(25),
  options: routeOptionsSchema,
});
export type PlanRouteRequest = z.infer<typeof planRouteRequestSchema>;

export const planRouteResponseSchema = z.object({
  routes: z.array(routeSchema),
  attribution: z.string(),
  computedAtMs: z.number().int(),
});
export type PlanRouteResponse = z.infer<typeof planRouteResponseSchema>;

export const matchRouteRequestSchema = z.object({
  points: z.array(lonLatSchema).min(2),
  timestampsMs: z.array(z.number().int()).optional(),
  preference: routePreferenceSchema.optional(),
});
export type MatchRouteRequest = z.infer<typeof matchRouteRequestSchema>;

export const matchRouteResponseSchema = z.object({
  route: routeSchema,
  matchedRatio: z.number().min(0).max(1),
});
export type MatchRouteResponse = z.infer<typeof matchRouteResponseSchema>;

export const elevationProfileRequestSchema = z.object({
  coordinates: z.array(lonLatSchema).max(5000),
});
export type ElevationProfileRequest = z.infer<typeof elevationProfileRequestSchema>;

export const elevationProfileResponseSchema = z.object({
  elevationsM: z.array(z.number()),
  ascentM: z.number().nonnegative(),
  descentM: z.number().nonnegative(),
});
export type ElevationProfileResponse = z.infer<typeof elevationProfileResponseSchema>;
