import type { PublicSigningKey } from '../../domain/model/public-signing-key.ts';
import { SIGNING_ALGORITHM } from '../adapter/jwt-profile.ts';

export interface PublicJwk {
  readonly kty: 'RSA';
  readonly use: 'sig';
  readonly alg: typeof SIGNING_ALGORITHM;
  readonly kid: string;
  readonly n: string;
  readonly e: string;
}

/** Documento JWKS (RFC 7517) con las claves públicas. */
export function toJwks(keys: readonly PublicSigningKey[]): { keys: PublicJwk[] } {
  return {
    keys: keys.map(({ id, modulus, exponent }) => ({
      kty: 'RSA',
      use: 'sig',
      alg: SIGNING_ALGORITHM,
      kid: id,
      n: modulus,
      e: exponent,
    })),
  };
}
