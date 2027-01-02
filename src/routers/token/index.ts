import type { FastifyInstance } from 'fastify';
import type { Config } from '../../config/config.ts';
import { AuthorizeClientService } from '../../modules/registry/application/usecases/authorize-client/authorize-client.service.ts';
import { GetJwksService } from '../../modules/token/application/usecases/get-jwks/get-jwks.service.ts';
import { IssueAccessTokenService } from '../../modules/token/application/usecases/issue-access-token/issue-access-token.service.ts';
import { JoseTokenSignerAdapter } from '../../modules/token/infrastructure/adapter/jose-token-signer.adapter.ts';
import { oauthController } from '../../modules/token/infrastructure/rest/oauth.controller.ts';
import type { Adapters } from '../adapters.ts';

export async function registerTokenRoutes(
  app: FastifyInstance,
  { issuer, token }: Pick<Config, 'issuer' | 'token'>,
  adapters: Adapters,
): Promise<void> {
  // registry cumple el puerto ClientAuthorizerPort que declara token.
  const authorizeClient = new AuthorizeClientService(
    adapters.applications,
    adapters.services,
    adapters.grants,
    adapters.secretHasher,
    adapters.clock,
  );
  await app.register(oauthController, {
    issueAccessToken: new IssueAccessTokenService(
      authorizeClient,
      new JoseTokenSignerAdapter(adapters.signingKeys.active),
      adapters.ids,
      adapters.clock,
      { issuer, ttlSeconds: token.ttlSeconds },
    ),
    getJwks: new GetJwksService(adapters.signingKeys),
    issuer,
    rateLimitPerMinute: token.rateLimitPerMinute,
  });
}
