import { z } from 'zod';

/** RFC 9457 `type` values are relative to this base URI. */
export const PROBLEM_BASE_URI = 'https://velocarte.app/problems/';

/** Error catalogue from API-CONTRACT.md §4. Both sides reference these constants, never raw strings. */
export const PROBLEM_TYPES = {
  noRouteFound: 'no-route-found',
  pointNotRoutable: 'point-not-routable',
  outsideCoverage: 'outside-coverage',
  tooManyWaypoints: 'too-many-waypoints',
  routingUnavailable: 'routing-unavailable',
  geocodeUnavailable: 'geocode-unavailable',
  validationFailed: 'validation-failed',
  unauthorized: 'unauthorized',
  forbidden: 'forbidden',
  notFound: 'not-found',
  rateLimited: 'rate-limited',
  conflict: 'conflict',
  emailNotVerified: 'email-not-verified',
  invalidCredentials: 'invalid-credentials',
  identityAlreadyLinked: 'identity-already-linked',
  lastIdentity: 'last-identity',
  linkChallengeInvalid: 'link-challenge-invalid',
  weakPassword: 'weak-password',
} as const;

export type ProblemType = (typeof PROBLEM_TYPES)[keyof typeof PROBLEM_TYPES];

export const problemFieldErrorSchema = z.object({
  path: z.string(),
  message: z.string(),
});

/** `application/problem+json` body, RFC 9457. */
export const problemDetailsSchema = z.object({
  type: z.string(),
  title: z.string(),
  status: z.number().int(),
  detail: z.string().optional(),
  instance: z.string().optional(),
  errors: z.array(problemFieldErrorSchema).optional(),
  /** Present on `point-not-routable`. */
  pointIndex: z.number().int().optional(),
});
export type ProblemDetails = z.infer<typeof problemDetailsSchema>;
