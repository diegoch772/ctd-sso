import type { AccessToken } from '../../../domain/model/access-token.ts';

export type VerifyAccessTokenResult =
  | { readonly outcome: 'valid'; readonly token: AccessToken }
  | { readonly outcome: 'invalid_token' }
  | { readonly outcome: 'insufficient_scope' };
