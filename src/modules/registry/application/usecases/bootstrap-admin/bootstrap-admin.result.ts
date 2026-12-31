export interface BootstrapAdminResult {
  readonly clientId: string;
  /** Secreto en claro. Solo existe en esta respuesta: después no se puede recuperar. */
  readonly clientSecret: string;
}
