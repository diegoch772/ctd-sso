import { createLocalJWKSet, errors, jwtVerify } from 'jose';
import { Type } from 'typebox';
import { Value } from 'typebox/value';
import type { ClockPort } from '../../../common/domain/port/clock.port.ts';
import type { AccessToken } from '../../domain/model/access-token.ts';
import type { SigningKeyStorePort } from '../../domain/port/signing-key-store.port.ts';
import type { TokenVerifierPort } from '../../domain/port/token-verifier.port.ts';
import { toJwks } from '../mapper/jwk.mapper.ts';
import { ACCESS_TOKEN_TYPE, SIGNING_ALGORITHM } from './jwt-profile.ts';

const CLOCK_TOLERANCE_SECONDS = 30;

const ClaimsSchema = Type.Object({
  iss: Type.String(),
  aud: Type.String(),
  client_id: Type.String(),
  scope: Type.String(),
  jti: Type.String(),
  iat: Type.Number(),
  exp: Type.Number(),
});

export class JoseTokenVerifierAdapter implements TokenVerifierPort {
  readonly #keySet: ReturnType<typeof createLocalJWKSet>;
  readonly #clock: ClockPort;

  constructor(signingKeys: SigningKeyStorePort, clock: ClockPort) {
    this.#keySet = createLocalJWKSet(toJwks(signingKeys.publicKeys()));
    this.#clock = clock;
  }

  async verify(
    token: string,
    expected: Pick<AccessToken, 'issuer' | 'audience'>,
  ): Promise<AccessToken | null> {
    try {
      const { payload } = await jwtVerify(token, this.#keySet, {
        // Fijado aquí: aceptar el algoritmo que diga el token permitiría falsificarlo.
        algorithms: [SIGNING_ALGORITHM],
        typ: ACCESS_TOKEN_TYPE,
        issuer: expected.issuer,
        audience: expected.audience,
        clockTolerance: CLOCK_TOLERANCE_SECONDS,
        currentDate: this.#clock.now(),
      });
      return Value.Check(ClaimsSchema, payload)
        ? {
            id: payload.jti,
            issuer: payload.iss,
            clientId: payload.client_id,
            audience: payload.aud,
            scopes: payload.scope.split(' '),
            issuedAt: new Date(payload.iat * 1000),
            expiresAt: new Date(payload.exp * 1000),
          }
        : null;
    } catch (error) {
      if (error instanceof errors.JOSEError) {
        return null;
      }
      throw error;
    }
  }
}
