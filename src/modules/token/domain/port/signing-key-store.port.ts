import type { PublicSigningKey } from '../model/public-signing-key.ts';

export interface SigningKeyStorePort {
  /** Todas las claves con las que puede haber tokens vigentes, no solo la activa. */
  publicKeys(): readonly PublicSigningKey[];
}
