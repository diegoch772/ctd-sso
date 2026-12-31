import { expect, it } from '@jest/globals';
import { loadConfig } from '../../src/config/config.ts';
import { buildApp } from '../../src/server/app.ts';

it('construye el servidor con el nivel de log configurado', async () => {
  const app = buildApp(
    loadConfig({
      SSO_ISSUER: 'https://sso.example.com',
      SSO_MONGO_URI: 'mongodb://servidor:27017',
      SSO_SIGNING_KEYS_FILE: '/run/secrets/signing-keys.json',
      SSO_LOG_LEVEL: 'silent',
    }),
  );

  await app.ready();
  expect(app.log.level).toBe('silent');
  await app.close();
});
