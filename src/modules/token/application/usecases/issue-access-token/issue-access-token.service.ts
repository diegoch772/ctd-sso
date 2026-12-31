import type { ClockPort } from '../../../../common/domain/port/clock.port.ts';
import type { IdGeneratorPort } from '../../../../common/domain/port/id-generator.port.ts';
import { newAccessToken } from '../../../domain/model/access-token.ts';
import type { ClientAuthorizerPort } from '../../../domain/port/client-authorizer.port.ts';
import type { TokenSignerPort } from '../../../domain/port/token-signer.port.ts';
import type { IssueAccessTokenCommand } from './issue-access-token.command.ts';
import type { IssueAccessTokenResult } from './issue-access-token.result.ts';

export interface TokenIssuance {
  readonly issuer: string;
  readonly ttlSeconds: number;
}

export class IssueAccessTokenService {
  readonly #clientAuthorizer: ClientAuthorizerPort;
  readonly #tokenSigner: TokenSignerPort;
  readonly #ids: IdGeneratorPort;
  readonly #clock: ClockPort;
  readonly #issuance: TokenIssuance;

  constructor(
    clientAuthorizer: ClientAuthorizerPort,
    tokenSigner: TokenSignerPort,
    ids: IdGeneratorPort,
    clock: ClockPort,
    issuance: TokenIssuance,
  ) {
    this.#clientAuthorizer = clientAuthorizer;
    this.#tokenSigner = tokenSigner;
    this.#ids = ids;
    this.#clock = clock;
    this.#issuance = issuance;
  }

  async execute(command: IssueAccessTokenCommand): Promise<IssueAccessTokenResult> {
    const authorization = await this.#clientAuthorizer.execute(command);
    if (authorization.outcome !== 'authorized') {
      return authorization;
    }

    const { issuer, ttlSeconds } = this.#issuance;
    const token = newAccessToken(
      {
        id: this.#ids.generate(),
        issuer,
        clientId: authorization.clientKey,
        audience: authorization.audience,
        scopes: authorization.scopes,
      },
      this.#clock.now(),
      ttlSeconds,
    );
    return {
      outcome: 'issued',
      signedToken: await this.#tokenSigner.sign(token),
      expiresInSeconds: ttlSeconds,
      token,
    };
  }
}
