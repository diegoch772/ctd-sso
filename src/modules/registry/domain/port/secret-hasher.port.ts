export interface SecretHasherPort {
  hash(secret: string): Promise<string>;
  /** Compara en tiempo constante. */
  verify(secret: string, hash: string): Promise<boolean>;
  /**
   * Hace el mismo trabajo que `verify` sin ningún hash real. Se usa cuando no hay nada que
   * verificar, para que el tiempo de respuesta no revele qué clientes existen.
   */
  verifyDecoy(secret: string): Promise<void>;
}
