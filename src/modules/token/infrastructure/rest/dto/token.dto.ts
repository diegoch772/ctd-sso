import { Type } from 'typebox';

const MAX_SCOPE_LENGTH = 4096;

export const TokenRequestDto = Type.Object({
  grant_type: Type.String({ description: 'Siempre `client_credentials`' }),
  scope: Type.String({
    minLength: 1,
    maxLength: MAX_SCOPE_LENGTH,
    description: 'Scopes `<aplicación>:<servicio>` separados por espacios, todos de una aplicación',
  }),
});

export const TokenResponseDto = Type.Object({
  access_token: Type.String(),
  token_type: Type.Literal('Bearer'),
  expires_in: Type.Integer({ description: 'Segundos de vida del token' }),
  scope: Type.String(),
});

export const OAuthErrorDto = Type.Object({
  error: Type.String(),
  error_description: Type.String(),
});

export const JwksDto = Type.Object({
  keys: Type.Array(
    Type.Object({
      kty: Type.Literal('RSA'),
      use: Type.Literal('sig'),
      alg: Type.Literal('RS256'),
      kid: Type.String(),
      n: Type.String(),
      e: Type.String(),
    }),
  ),
});

export const ServerMetadataDto = Type.Object({
  issuer: Type.String(),
  token_endpoint: Type.String(),
  jwks_uri: Type.String(),
  grant_types_supported: Type.Array(Type.String()),
  response_types_supported: Type.Array(Type.String()),
  token_endpoint_auth_methods_supported: Type.Array(Type.String()),
});
