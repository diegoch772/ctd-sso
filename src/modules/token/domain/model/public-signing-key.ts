/** Parte pública de una clave RSA de firma. Sirve para verificar tokens, no para emitirlos. */
export interface PublicSigningKey {
  readonly id: string;
  /** Módulo RSA en base64url. */
  readonly modulus: string;
  /** Exponente público RSA en base64url. */
  readonly exponent: string;
}
