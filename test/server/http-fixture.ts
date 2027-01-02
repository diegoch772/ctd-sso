import type { FastifyInstance } from 'fastify';
import { loadConfig } from '../../src/config/config.ts';
import type { ReadinessCheck } from '../../src/modules/common/infrastructure/rest/health.controller.ts';
import { SigningKeyFileAdapter } from '../../src/modules/token/infrastructure/adapter/signing-key-file.adapter.ts';
import type { Adapters } from '../../src/routers/adapters.ts';
import { buildApp } from '../../src/server/app.ts';
import { RegistryFixture, secret } from '../modules/registry/registry-fixture.ts';
import { ISSUER, keyFile, privateJwk } from '../modules/token/token-fixture.ts';

export const signingKeys = SigningKeyFileAdapter.parse(keyFile('k1', privateJwk('k1')));

/** Api-1 expone tres servicios; api-2 (secreto `vigente`) tiene concedidos el 2 y el 4. */
export function exampleRegistry(): RegistryFixture {
  const registry = new RegistryFixture();
  registry.addApplication('api-1');
  registry.addApplication('api-2', { secrets: [secret('vigente')] });
  for (const service of ['servicio-2', 'servicio-3', 'servicio-4']) {
    registry.addService('api-1', service);
  }
  registry.addGrant('api-2', 'api-1:servicio-2');
  registry.addGrant('api-2', 'api-1:servicio-4');
  return registry;
}

export function buildTestApp({
  registry = exampleRegistry(),
  environment = {},
  checks = [],
  adapters = {},
}: {
  registry?: RegistryFixture;
  environment?: Record<string, string>;
  checks?: ReadinessCheck[];
  adapters?: Partial<Adapters>;
} = {}): Promise<FastifyInstance> {
  const config = loadConfig({
    SSO_ISSUER: ISSUER,
    SSO_MONGO_URI: 'mongodb://sin-usar',
    SSO_SIGNING_KEYS_FILE: 'sin-usar',
    SSO_LOG_LEVEL: 'silent',
    ...environment,
  });
  return buildApp(
    config,
    {
      applications: registry.applications,
      services: registry.services,
      grants: registry.grants,
      secretHasher: registry.hasher,
      signingKeys,
      ids: registry.ids,
      clock: registry.clock,
      ...adapters,
    },
    checks,
  );
}
