import { generateKeyPairSync } from 'node:crypto';
import type { AccessToken } from '../../../src/modules/token/domain/model/access-token.ts';

export const NOW = new Date('2026-12-31T12:00:00.000Z');
export const ISSUER = 'https://sso.example.com';

export const TOKEN: AccessToken = {
  id: 'token-1',
  issuer: ISSUER,
  clientId: 'api-2',
  audience: 'api-1',
  scopes: ['api-1:servicio-2', 'api-1:servicio-4'],
  issuedAt: NOW,
  expiresAt: new Date('2026-12-31T12:05:00.000Z'),
};

export function privateJwk(kid: string, modulusLength = 2048) {
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength });
  return { ...privateKey.export({ format: 'jwk' }), alg: 'RS256', kid };
}

export function keyFile(activeKid: string, ...keys: object[]): string {
  return JSON.stringify({ activeKid, keys });
}
