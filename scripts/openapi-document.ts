import { generateKeyPairSync } from 'node:crypto';
import { MongoClient } from 'mongodb';
import { loadConfig } from '../src/config/config.ts';
import { SigningKeyFileAdapter } from '../src/modules/token/infrastructure/adapter/signing-key-file.adapter.ts';
import { buildAdapters } from '../src/routers/adapters.ts';
import { buildApp } from '../src/server/app.ts';

/** Contrato generado a partir de las rutas reales. No abre conexiones ni usa claves de verdad. */
export async function openApiDocument(): Promise<string> {
  const environment = {
    SSO_ISSUER: 'https://sso.example.com',
    SSO_MONGO_URI: 'mongodb://localhost',
    SSO_SIGNING_KEYS_FILE: 'sin-usar',
    SSO_LOG_LEVEL: 'silent',
  };
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = { ...privateKey.export({ format: 'jwk' }), alg: 'RS256', kid: 'openapi' };
  const signingKeys = SigningKeyFileAdapter.parse(
    JSON.stringify({ activeKid: 'openapi', keys: [jwk] }),
  );
  const db = new MongoClient(environment.SSO_MONGO_URI).db();

  const app = await buildApp(loadConfig(environment), buildAdapters(db, signingKeys), []);
  await app.ready();
  const document = app.swagger({ yaml: true });
  await app.close();
  return document;
}
