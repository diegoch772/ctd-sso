export interface ClientAuthorizationRequest {
  readonly clientId: string;
  readonly clientSecret: string;
  readonly scopes: readonly string[];
}

export type ClientAuthorization =
  | {
      readonly outcome: 'authorized';
      readonly clientKey: string;
      readonly audience: string;
      readonly scopes: readonly string[];
    }
  | { readonly outcome: 'invalid_client' }
  | { readonly outcome: 'invalid_scope' };

/** Decide si un cliente puede obtener un token con los scopes que pide. Lo cumple otro módulo. */
export interface ClientAuthorizerPort {
  execute(request: ClientAuthorizationRequest): Promise<ClientAuthorization>;
}
