import { fastifyFormbody } from '@fastify/formbody';
import { fastifyRateLimit } from '@fastify/rate-limit';
import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import type { GetJwksService } from '../../application/usecases/get-jwks/get-jwks.service.ts';
import type { IssueAccessTokenService } from '../../application/usecases/issue-access-token/issue-access-token.service.ts';
import { toJwks } from '../mapper/jwk.mapper.ts';
import { parseBasicCredentials } from './basic-credentials.ts';
import {
  JwksDto,
  OAuthErrorDto,
  ServerMetadataDto,
  TokenRequestDto,
  TokenResponseDto,
} from './dto/token.dto.ts';
import { handleOAuthError, sendOAuthError } from './oauth-error.ts';

const TOKEN_PATH = '/oauth/token';
const JWKS_PATH = '/.well-known/jwks.json';
const GRANT_TYPE = 'client_credentials';
const MAX_BODY_BYTES = 8192;
const MAX_LOGGED_CLIENT_ID = 50;

export interface OAuthOptions {
  readonly issueAccessToken: Pick<IssueAccessTokenService, 'execute'>;
  readonly getJwks: Pick<GetJwksService, 'execute'>;
  readonly issuer: string;
  readonly rateLimitPerMinute: number;
}

/** Endpoints del protocolo. Responden con el formato de sus RFC y no con el envelope (ADR 0001). */
export const oauthController: FastifyPluginAsyncTypebox<OAuthOptions> = async (app, options) => {
  const { issueAccessToken, getJwks, issuer, rateLimitPerMinute } = options;

  app.setErrorHandler(handleOAuthError);
  // El endpoint de token solo acepta formularios: sin esto, Fastify también aceptaría JSON.
  app.removeAllContentTypeParsers();
  await app.register(fastifyFormbody);
  await app.register(fastifyRateLimit, { global: false });

  app.post(
    TOKEN_PATH,
    {
      bodyLimit: MAX_BODY_BYTES,
      config: { rateLimit: { max: rateLimitPerMinute, timeWindow: '1 minute' } },
      onRequest: (_request, reply, done) => {
        reply.headers({ 'Cache-Control': 'no-store', Pragma: 'no-cache' });
        done();
      },
      schema: {
        operationId: 'issueToken',
        summary: 'Emite un token de acceso para una API',
        description: 'Flujo client credentials de OAuth 2.0 (RFC 6749, sección 4.4)',
        tags: ['OAuth'],
        security: [{ clientCredentials: [] }],
        consumes: ['application/x-www-form-urlencoded'],
        body: TokenRequestDto,
        response: {
          200: TokenResponseDto,
          400: OAuthErrorDto,
          401: OAuthErrorDto,
          429: OAuthErrorDto,
          500: OAuthErrorDto,
        },
      },
    },
    async (request, reply) => {
      if (request.body.grant_type !== GRANT_TYPE) {
        return sendOAuthError(reply, 'unsupported_grant_type');
      }
      const credentials = parseBasicCredentials(request.headers.authorization);
      if (credentials === null) {
        return sendOAuthError(reply, 'invalid_client');
      }

      const result = await issueAccessToken.execute({
        ...credentials,
        scopes: request.body.scope.split(' ').filter((scope) => scope !== ''),
      });
      if (result.outcome !== 'issued') {
        request.log.warn(
          {
            clientId: credentials.clientId.slice(0, MAX_LOGGED_CLIENT_ID),
            reason: result.outcome,
          },
          'Token denegado',
        );
        return sendOAuthError(reply, result.outcome);
      }

      const { id, clientId, audience, scopes } = result.token;
      request.log.info({ tokenId: id, clientId, audience, scopes }, 'Token emitido');
      return {
        access_token: result.signedToken,
        token_type: 'Bearer' as const,
        expires_in: result.expiresInSeconds,
        scope: scopes.join(' '),
      };
    },
  );

  app.get(
    JWKS_PATH,
    {
      schema: {
        operationId: 'getJwks',
        summary: 'Claves públicas para verificar los tokens (RFC 7517)',
        tags: ['OAuth'],
        response: { 200: JwksDto },
      },
    },
    () => toJwks(getJwks.execute()),
  );

  const metadata = {
    issuer,
    token_endpoint: issuer + TOKEN_PATH,
    jwks_uri: issuer + JWKS_PATH,
    grant_types_supported: [GRANT_TYPE],
    // Obligatorio según RFC 8414. Vacío: no hay endpoint de autorización interactivo.
    response_types_supported: [],
    token_endpoint_auth_methods_supported: ['client_secret_basic'],
  };
  app.get(
    '/.well-known/oauth-authorization-server',
    {
      schema: {
        operationId: 'getServerMetadata',
        summary: 'Metadatos del servidor de autorización (RFC 8414)',
        tags: ['OAuth'],
        response: { 200: ServerMetadataDto },
      },
    },
    () => metadata,
  );
};
