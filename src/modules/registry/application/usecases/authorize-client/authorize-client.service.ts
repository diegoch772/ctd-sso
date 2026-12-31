import type { ClockPort } from '../../../../common/domain/port/clock.port.ts';
import { activeSecrets, type Application } from '../../../domain/model/application.ts';
import { parseScope } from '../../../domain/model/scope.ts';
import type { ApplicationRepositoryPort } from '../../../domain/port/application-repository.port.ts';
import type { GrantRepositoryPort } from '../../../domain/port/grant-repository.port.ts';
import type { SecretHasherPort } from '../../../domain/port/secret-hasher.port.ts';
import type { ServiceRepositoryPort } from '../../../domain/port/service-repository.port.ts';
import type { AuthorizeClientQuery } from './authorize-client.query.ts';
import type { AuthorizeClientResult } from './authorize-client.result.ts';

/** Decide si un cliente puede obtener un token con los scopes que pide. Se concede todo o nada. */
export class AuthorizeClientService {
  readonly #applications: ApplicationRepositoryPort;
  readonly #services: ServiceRepositoryPort;
  readonly #grants: GrantRepositoryPort;
  readonly #secretHasher: SecretHasherPort;
  readonly #clock: ClockPort;

  constructor(
    applications: ApplicationRepositoryPort,
    services: ServiceRepositoryPort,
    grants: GrantRepositoryPort,
    secretHasher: SecretHasherPort,
    clock: ClockPort,
  ) {
    this.#applications = applications;
    this.#services = services;
    this.#grants = grants;
    this.#secretHasher = secretHasher;
    this.#clock = clock;
  }

  async execute(query: AuthorizeClientQuery): Promise<AuthorizeClientResult> {
    const client = await this.#applications.findByKey(query.clientId);
    if (!(await this.#isAuthentic(client, query.clientSecret)) || client === null) {
      return { outcome: 'invalid_client' };
    }

    const scopes = [...new Set(query.scopes)];
    const audience = commonAudience(scopes);
    if (audience === null || !(await this.#canRequest(client.key, audience, scopes))) {
      return { outcome: 'invalid_scope' };
    }
    return { outcome: 'authorized', clientKey: client.key, audience, scopes };
  }

  async #isAuthentic(client: Application | null, secret: string): Promise<boolean> {
    const candidates = client?.status === 'ACTIVE' ? activeSecrets(client, this.#clock.now()) : [];
    if (candidates.length === 0) {
      await this.#secretHasher.verifyDecoy(secret);
      return false;
    }
    // Se verifican todos, sin parar en el primero que coincide, para no revelar cuál fue.
    const matches = await Promise.all(
      candidates.map(({ hash }) => this.#secretHasher.verify(secret, hash)),
    );
    return matches.includes(true);
  }

  async #canRequest(
    clientKey: string,
    audience: string,
    scopes: readonly string[],
  ): Promise<boolean> {
    const [target, services, grants] = await Promise.all([
      this.#applications.findByKey(audience),
      this.#services.findByScopes(scopes),
      this.#grants.findByClientAndScopes(clientKey, scopes),
    ]);
    const active = new Set(
      services.filter(({ status }) => status === 'ACTIVE').map(({ scope }) => scope),
    );
    const granted = new Set(grants.map(({ scope }) => scope));
    return (
      target?.status === 'ACTIVE' &&
      scopes.every((scope) => active.has(scope) && granted.has(scope))
    );
  }
}

/** Aplicación a la que pertenecen todos los scopes, o `null` si no hay una única y válida. */
function commonAudience(scopes: readonly string[]): string | null {
  const audiences = new Set(scopes.map((scope) => parseScope(scope)?.applicationKey ?? null));
  const [audience = null] = audiences;
  return audiences.size === 1 ? audience : null;
}
