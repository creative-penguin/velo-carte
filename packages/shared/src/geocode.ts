import { z } from 'zod';

import { lonLatSchema } from './route';

export const geocodeResultKindSchema = z.enum([
  'address',
  'poi',
  'street',
  'city',
  'region',
  'other',
]);
export type GeocodeResultKind = z.infer<typeof geocodeResultKindSchema>;

export const geocodeResultSchema = z.object({
  id: z.string(),
  name: z.string(),
  /** Full display string. */
  label: z.string(),
  location: lonLatSchema,
  kind: geocodeResultKindSchema,
  countryCode: z.string().optional(),
  /** Present when the request was biased by lat/lon. */
  distanceM: z.number().nonnegative().optional(),
});
export type GeocodeResult = z.infer<typeof geocodeResultSchema>;

export const geocodeSearchResponseSchema = z.object({
  results: z.array(geocodeResultSchema),
});
export type GeocodeSearchResponse = z.infer<typeof geocodeSearchResponseSchema>;

export const geocodeSearchQuerySchema = z.object({
  q: z.string().min(2),
  lat: z.coerce.number().finite().min(-90).max(90).optional(),
  lon: z.coerce.number().finite().min(-180).max(180).optional(),
  limit: z.coerce.number().int().min(1).max(20).default(8),
  lang: z.string().optional(),
});
export type GeocodeSearchQuery = z.infer<typeof geocodeSearchQuerySchema>;

export const geocodeReverseQuerySchema = z.object({
  lat: z.coerce.number().finite().min(-90).max(90),
  lon: z.coerce.number().finite().min(-180).max(180),
  lang: z.string().optional(),
});
export type GeocodeReverseQuery = z.infer<typeof geocodeReverseQuerySchema>;
