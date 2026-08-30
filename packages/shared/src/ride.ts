import { z } from 'zod';

import { bboxSchema, routeGeometrySchema } from './route';

export const rideSummarySchema = z.object({
  id: z.string(),
  /** Device-generated UUID; ride creation is idempotent on this. */
  clientId: z.string(),
  name: z.string(),
  startedAtMs: z.number().int(),
  endedAtMs: z.number().int(),
  distanceM: z.number().nonnegative(),
  movingDurationS: z.number().nonnegative(),
  ascentM: z.number().nonnegative(),
  avgSpeedMps: z.number().nonnegative(),
  maxSpeedMps: z.number().nonnegative(),
  bbox: bboxSchema,
  bikeInfraRatio: z.number().min(0).max(1).optional(),
});
export type RideSummary = z.infer<typeof rideSummarySchema>;

export const rideSchema = rideSummarySchema.extend({
  track: routeGeometrySchema,
  timestampsMs: z.array(z.number().int()),
});
export type Ride = z.infer<typeof rideSchema>;

export const ridesListResponseSchema = z.object({
  items: z.array(rideSummarySchema),
  nextCursor: z.string().optional(),
});
export type RidesListResponse = z.infer<typeof ridesListResponseSchema>;

export const rideCreateRequestSchema = z.object({
  clientId: z.string(),
  name: z.string(),
  startedAtMs: z.number().int(),
  endedAtMs: z.number().int(),
  track: routeGeometrySchema,
  timestampsMs: z.array(z.number().int()),
});
export type RideCreateRequest = z.infer<typeof rideCreateRequestSchema>;

export const rideSyncRequestSchema = z.object({
  rides: z.array(rideCreateRequestSchema),
});
export type RideSyncRequest = z.infer<typeof rideSyncRequestSchema>;

export const rideConflictSchema = z.object({
  clientId: z.string(),
  server: rideSummarySchema,
});
export type RideConflict = z.infer<typeof rideConflictSchema>;

export const rideSyncResponseSchema = z.object({
  applied: z.array(z.string()),
  conflicts: z.array(rideConflictSchema),
});
export type RideSyncResponse = z.infer<typeof rideSyncResponseSchema>;
