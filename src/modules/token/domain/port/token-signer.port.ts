import type { AccessToken } from '../model/access-token.ts';

export interface TokenSignerPort {
  /** Firma el token con la clave activa y devuelve su forma compacta. */
  sign(token: AccessToken): Promise<string>;
}
