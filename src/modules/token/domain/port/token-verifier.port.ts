import type { AccessToken } from '../model/access-token.ts';

export interface TokenVerifierPort {
  /**
   * Devuelve el contenido del token, o `null` si no es un token de acceso vigente, firmado por una
   * clave conocida y emitido por `issuer` para `audience`.
   */
  verify(
    token: string,
    expected: Pick<AccessToken, 'issuer' | 'audience'>,
  ): Promise<AccessToken | null>;
}
