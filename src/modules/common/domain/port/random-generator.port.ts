export interface RandomGeneratorPort {
  /** Devuelve `byteLength` bytes de un generador criptográfico, codificados en base64url. */
  base64url(byteLength: number): string;
}
