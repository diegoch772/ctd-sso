/** Credencial de una aplicación cliente. El secreto en claro nunca forma parte del modelo. */
export interface ClientSecret {
  readonly id: string;
  readonly hash: string;
  readonly createdAt: Date;
  readonly expiresAt: Date | null;
}

export function isActiveSecret(secret: ClientSecret, now: Date): boolean {
  return secret.expiresAt === null || secret.expiresAt > now;
}
