import type { AccessToken } from '../../../domain/model/access-token.ts';

export type IssueAccessTokenResult =
  | {
      readonly outcome: 'issued';
      /** Token firmado. Es una credencial: no debe llegar a los logs. */
      readonly signedToken: string;
      readonly expiresInSeconds: number;
      /** Contenido del token, para responder al cliente y auditar la emisión. */
      readonly token: AccessToken;
    }
  | { readonly outcome: 'invalid_client' }
  | { readonly outcome: 'invalid_scope' };
