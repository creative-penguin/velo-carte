import { z } from 'zod';

import { routePreferenceSchema } from './route';

export const unitsSchema = z.enum(['metric', 'imperial']);
export type Units = z.infer<typeof unitsSchema>;

export const userSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  displayName: z.string().optional(),
  units: unitsSchema,
  locale: z.string(),
  defaultPreference: routePreferenceSchema,
  createdAtMs: z.number().int(),
});
export type User = z.infer<typeof userSchema>;

export const patchMeRequestSchema = z.object({
  displayName: z.string().optional(),
  units: unitsSchema.optional(),
  defaultPreference: routePreferenceSchema.optional(),
  locale: z.string().optional(),
});
export type PatchMeRequest = z.infer<typeof patchMeRequestSchema>;
