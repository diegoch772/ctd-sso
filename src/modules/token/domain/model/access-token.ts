/** Contenido de un token de acceso. No se persiste: solo existe firmado, en manos del cliente. */
export interface AccessToken {
  readonly id: string;
  readonly issuer: string;
  readonly clientId: string;
  /** Aplicación ante la que vale. Cualquier otra debe rechazarlo. */
  readonly audience: string;
  readonly scopes: readonly string[];
  readonly issuedAt: Date;
  readonly expiresAt: Date;
}

export function newAccessToken(
  data: Omit<AccessToken, 'issuedAt' | 'expiresAt'>,
  now: Date,
  ttlSeconds: number,
): AccessToken {
  // El protocolo expresa los instantes en segundos enteros.
  const issuedAt = Math.floor(now.getTime() / 1000);
  return {
    ...data,
    issuedAt: new Date(issuedAt * 1000),
    expiresAt: new Date((issuedAt + ttlSeconds) * 1000),
  };
}
