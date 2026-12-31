/** Concesión: la aplicación `clientKey` puede pedir tokens con `scope`. */
export interface Grant {
  readonly id: string;
  readonly clientKey: string;
  readonly scope: string;
  readonly createdAt: Date;
}
