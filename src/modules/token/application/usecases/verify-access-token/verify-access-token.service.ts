import type { AccessToken } from '../../../domain/model/access-token.ts';
import type { TokenVerifierPort } from '../../../domain/port/token-verifier.port.ts';
import type { VerifyAccessTokenQuery } from './verify-access-token.query.ts';
import type { VerifyAccessTokenResult } from './verify-access-token.result.ts';

/** Protege la API de administración del SSO igual que cualquier API del grupo protege la suya. */
export class VerifyAccessTokenService {
  readonly #tokenVerifier: TokenVerifierPort;
  readonly #expected: Pick<AccessToken, 'issuer' | 'audience'>;

  constructor(
    tokenVerifier: TokenVerifierPort,
    expected: Pick<AccessToken, 'issuer' | 'audience'>,
  ) {
    this.#tokenVerifier = tokenVerifier;
    this.#expected = expected;
  }

  async execute(query: VerifyAccessTokenQuery): Promise<VerifyAccessTokenResult> {
    const token = await this.#tokenVerifier.verify(query.signedToken, this.#expected);
    if (token === null) {
      return { outcome: 'invalid_token' };
    }
    return token.scopes.includes(query.requiredScope)
      ? { outcome: 'valid', token }
      : { outcome: 'insufficient_scope' };
  }
}
