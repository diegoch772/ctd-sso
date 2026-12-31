import { expect, it } from '@jest/globals';
import { createLocalJWKSet, jwtVerify } from 'jose';
import { AuthorizeClientService } from '../../../src/modules/registry/application/usecases/authorize-client/authorize-client.service.ts';
import { ScryptSecretHasherAdapter } from '../../../src/modules/registry/infrastructure/adapter/scrypt-secret-hasher.adapter.ts';
import { GetJwksService } from '../../../src/modules/token/application/usecases/get-jwks/get-jwks.service.ts';
import { IssueAccessTokenService } from '../../../src/modules/token/application/usecases/issue-access-token/issue-access-token.service.ts';
import { JoseTokenSignerAdapter } from '../../../src/modules/token/infrastructure/adapter/jose-token-signer.adapter.ts';
import { SigningKeyFileAdapter } from '../../../src/modules/token/infrastructure/adapter/signing-key-file.adapter.ts';
import { toJwks } from '../../../src/modules/token/infrastructure/mapper/jwk.mapper.ts';
import { RegistryFixture } from '../registry/registry-fixture.ts';
import { ISSUER, keyFile, NOW, privateJwk } from './token-fixture.ts';

it('api-2 obtiene un token para dos servicios y api-1 lo valida solo con el JWKS', async () => {
  const hasher = new ScryptSecretHasherAdapter();
  const registry = new RegistryFixture();
  registry.addApplication('api-1');
  registry.addApplication('api-2', {
    secrets: [{ id: 'uno', hash: await hasher.hash('secreto'), createdAt: NOW, expiresAt: null }],
  });
  for (const service of ['servicio-2', 'servicio-3', 'servicio-4']) {
    registry.addService('api-1', service);
  }
  registry.addGrant('api-2', 'api-1:servicio-2');
  registry.addGrant('api-2', 'api-1:servicio-4');

  const keys = SigningKeyFileAdapter.parse(keyFile('k1', privateJwk('k1')));
  // Así conecta los módulos la raíz de composición: registry cumple el puerto que declara token.
  const issueAccessToken = new IssueAccessTokenService(
    new AuthorizeClientService(
      registry.applications,
      registry.services,
      registry.grants,
      hasher,
      registry.clock,
    ),
    new JoseTokenSignerAdapter(keys.active),
    registry.ids,
    registry.clock,
    { issuer: ISSUER, ttlSeconds: 300 },
  );
  const request = (scopes: string[], clientSecret = 'secreto') =>
    issueAccessToken.execute({ clientId: 'api-2', clientSecret, scopes });

  const result = await request(['api-1:servicio-2', 'api-1:servicio-4']);
  if (result.outcome !== 'issued') {
    throw new Error(`No se emitió el token: ${result.outcome}`);
  }
  const jwks = createLocalJWKSet(toJwks(new GetJwksService(keys).execute()));
  const { payload } = await jwtVerify(result.signedToken, jwks, {
    algorithms: ['RS256'],
    typ: 'at+jwt',
    issuer: ISSUER,
    audience: 'api-1',
    currentDate: NOW,
  });
  expect(payload.scope).toBe('api-1:servicio-2 api-1:servicio-4');

  await expect(request(['api-1:servicio-3'])).resolves.toEqual({ outcome: 'invalid_scope' });
  await expect(request(['api-1:servicio-2'], 'otro')).resolves.toEqual({
    outcome: 'invalid_client',
  });
});
