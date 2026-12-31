/**
 * El rechazo es un resultado esperado, no una excepción: así el módulo que emite tokens lo ve en el
 * tipo sin importar los errores del registro.
 */
export type AuthorizeClientResult =
  | {
      readonly outcome: 'authorized';
      readonly clientKey: string;
      readonly audience: string;
      readonly scopes: readonly string[];
    }
  | { readonly outcome: 'invalid_client' }
  | { readonly outcome: 'invalid_scope' };
