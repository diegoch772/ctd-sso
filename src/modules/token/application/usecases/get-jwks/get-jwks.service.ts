import type { PublicSigningKey } from '../../../domain/model/public-signing-key.ts';
import type { SigningKeyStorePort } from '../../../domain/port/signing-key-store.port.ts';

export class GetJwksService {
  readonly #signingKeys: SigningKeyStorePort;

  constructor(signingKeys: SigningKeyStorePort) {
    this.#signingKeys = signingKeys;
  }

  execute(): readonly PublicSigningKey[] {
    return this.#signingKeys.publicKeys();
  }
}
