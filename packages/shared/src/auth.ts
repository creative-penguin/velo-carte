import { z } from 'zod';

import { userSchema } from './user';

export const providerSchema = z.enum(['apple', 'google']);
export type Provider = z.infer<typeof providerSchema>;

export const identityKindSchema = z.union([z.literal('password'), providerSchema]);
export type IdentityKind = z.infer<typeof identityKindSchema>;

export const identitySchema = z.object({
  id: z.string(),
  kind: identityKindSchema,
  /** Email asserted by this identity. Null for Apple private-relay without email sharing. */
  email: z.string().email().nullable(),
  emailVerified: z.boolean(),
  /** True for Apple Sign in with "Hide My Email". */
  isPrivateRelay: z.boolean(),
  createdAtMs: z.number().int(),
  lastUsedAtMs: z.number().int().nullable(),
});
export type Identity = z.infer<typeof identitySchema>;

export const tokenPairSchema = z.object({
  accessToken: z.string(),
  expiresInS: z.number().int(),
  refreshToken: z.string(),
  user: userSchema,
});
export type TokenPair = z.infer<typeof tokenPairSchema>;

/** OAuth sign-in either authenticates, or reports that linking is required. */
export const oauthAuthResultSchema = z.discriminatedUnion('outcome', [
  tokenPairSchema.extend({ outcome: z.literal('signed_in') }),
  z.object({
    outcome: z.literal('link_required'),
    linkChallenge: z.string(),
    maskedEmail: z.string(),
    existingMethods: z.array(identityKindSchema),
  }),
]);
export type OAuthAuthResult = z.infer<typeof oauthAuthResultSchema>;

export const registerRequestSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});
export type RegisterRequest = z.infer<typeof registerRequestSchema>;

export const loginRequestSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});
export type LoginRequest = z.infer<typeof loginRequestSchema>;

export const verifyEmailRequestSchema = z.object({ token: z.string() });
export type VerifyEmailRequest = z.infer<typeof verifyEmailRequestSchema>;

export const resendVerificationRequestSchema = z.object({ email: z.string().email() });
export type ResendVerificationRequest = z.infer<typeof resendVerificationRequestSchema>;

export const forgotPasswordRequestSchema = z.object({ email: z.string().email() });
export type ForgotPasswordRequest = z.infer<typeof forgotPasswordRequestSchema>;

export const resetPasswordRequestSchema = z.object({
  token: z.string(),
  newPassword: z.string().min(8),
});
export type ResetPasswordRequest = z.infer<typeof resetPasswordRequestSchema>;

export const oauthRequestSchema = z.object({
  idToken: z.string(),
  nonce: z.string().optional(),
});
export type OAuthRequest = z.infer<typeof oauthRequestSchema>;

export const refreshRequestSchema = z.object({ refreshToken: z.string() });
export type RefreshRequest = z.infer<typeof refreshRequestSchema>;

export const logoutRequestSchema = z.object({ refreshToken: z.string() });
export type LogoutRequest = z.infer<typeof logoutRequestSchema>;

export const identitiesListResponseSchema = z.object({
  identities: z.array(identitySchema),
});
export type IdentitiesListResponse = z.infer<typeof identitiesListResponseSchema>;

export const linkOauthRequestSchema = z.object({
  idToken: z.string(),
  linkChallenge: z.string().optional(),
});
export type LinkOAuthRequest = z.infer<typeof linkOauthRequestSchema>;

export const addPasswordIdentityRequestSchema = z.object({
  password: z.string().min(8),
  currentPassword: z.string().optional(),
});
export type AddPasswordIdentityRequest = z.infer<typeof addPasswordIdentityRequestSchema>;

export const changePasswordRequestSchema = z.object({
  currentPassword: z.string(),
  newPassword: z.string().min(8),
});
export type ChangePasswordRequest = z.infer<typeof changePasswordRequestSchema>;
