export interface CreateClientSecretResult {
  readonly id: string;
  /** Secreto en claro. Solo existe en esta respuesta: después no se puede recuperar. */
  readonly secret: string;
  readonly createdAt: Date;
  readonly expiresAt: Date | null;
}
