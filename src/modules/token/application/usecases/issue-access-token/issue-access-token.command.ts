export interface IssueAccessTokenCommand {
  readonly clientId: string;
  readonly clientSecret: string;
  readonly scopes: readonly string[];
}
