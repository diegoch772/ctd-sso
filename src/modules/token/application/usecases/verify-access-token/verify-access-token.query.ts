export interface VerifyAccessTokenQuery {
  readonly signedToken: string;
  /** Scope que exige la operación. */
  readonly requiredScope: string;
}
