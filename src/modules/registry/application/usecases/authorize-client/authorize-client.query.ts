export interface AuthorizeClientQuery {
  readonly clientId: string;
  readonly clientSecret: string;
  readonly scopes: readonly string[];
}
