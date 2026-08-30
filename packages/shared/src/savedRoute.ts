import { z } from 'zod';

import { bboxSchema, routeGeometrySchema, routeOptionsSchema, waypointSchema } from './route';

export const savedRouteSchema = z.object({
  id: z.string(),
  name: z.string(),
  notes: z.string().optional(),
  favourite: z.boolean(),
  waypoints: z.array(waypointSchema),
  options: routeOptionsSchema,
  distanceM: z.number().nonnegative(),
  ascentM: z.number().nonnegative(),
  bbox: bboxSchema,
  /** Simplified to ~2 m tolerance for list rendering; re-plan for navigation. */
  previewGeometry: routeGeometrySchema,
  createdAtMs: z.number().int(),
  updatedAtMs: z.number().int(),
});
export type SavedRoute = z.infer<typeof savedRouteSchema>;

export const savedRoutesListResponseSchema = z.object({
  items: z.array(savedRouteSchema),
  nextCursor: z.string().optional(),
});
export type SavedRoutesListResponse = z.infer<typeof savedRoutesListResponseSchema>;

export const savedRouteCreateRequestSchema = z.object({
  name: z.string(),
  notes: z.string().optional(),
  waypoints: z.array(waypointSchema).min(2).max(25),
  options: routeOptionsSchema,
});
export type SavedRouteCreateRequest = z.infer<typeof savedRouteCreateRequestSchema>;

export const savedRoutePatchRequestSchema = z.object({
  name: z.string().optional(),
  notes: z.string().optional(),
  favourite: z.boolean().optional(),
});
export type SavedRoutePatchRequest = z.infer<typeof savedRoutePatchRequestSchema>;
