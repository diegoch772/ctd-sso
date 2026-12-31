import { SignJWT } from 'jose';
import type { AccessToken } from '../../domain/model/access-token.ts';
import type { TokenSignerPort } from '../../domain/port/token-signer.port.ts';
import { ACCESS_TOKEN_TYPE, SIGNING_ALGORITHM } from './jwt-profile.ts';
import type { ActiveSigningKey } from './signing-key-file.adapter.ts';

export class JoseTokenSignerAdapter implements TokenSignerPort {
  readonly #key: ActiveSigningKey;

  constructor(key: ActiveSigningKey) {
    this.#key = key;
  }

  sign(token: AccessToken): Promise<string> {
    // En client credentials el cliente actúa en su propio nombre: sub y client_id coinciden.
    return new SignJWT({ client_id: token.clientId, scope: token.scopes.join(' ') })
      .setProtectedHeader({ alg: SIGNING_ALGORITHM, typ: ACCESS_TOKEN_TYPE, kid: this.#key.id })
      .setIssuer(token.issuer)
      .setSubject(token.clientId)
      .setAudience(token.audience)
      .setIssuedAt(token.issuedAt)
      .setExpirationTime(token.expiresAt)
      .setJti(token.id)
      .sign(this.#key.privateKey);
  }
}
