import type { ClockPort } from '../../../../common/domain/port/clock.port.ts';
import type { IdGeneratorPort } from '../../../../common/domain/port/id-generator.port.ts';
import type { Grant } from '../../../domain/model/grant.ts';
import {
  applicationNotFound,
  RegistryError,
  serviceNotFound,
} from '../../../domain/model/registry-error.ts';
import type { ApplicationRepositoryPort } from '../../../domain/port/application-repository.port.ts';
import type { GrantRepositoryPort } from '../../../domain/port/grant-repository.port.ts';
import type { ServiceRepositoryPort } from '../../../domain/port/service-repository.port.ts';
import type { GrantScopeCommand } from './grant-scope.command.ts';

export class GrantScopeService {
  readonly #applications: ApplicationRepositoryPort;
  readonly #services: ServiceRepositoryPort;
  readonly #grants: GrantRepositoryPort;
  readonly #ids: IdGeneratorPort;
  readonly #clock: ClockPort;

  constructor(
    applications: ApplicationRepositoryPort,
    services: ServiceRepositoryPort,
    grants: GrantRepositoryPort,
    ids: IdGeneratorPort,
    clock: ClockPort,
  ) {
    this.#applications = applications;
    this.#services = services;
    this.#grants = grants;
    this.#ids = ids;
    this.#clock = clock;
  }

  async execute({ clientKey, scope }: GrantScopeCommand): Promise<Grant> {
    if ((await this.#applications.findByKey(clientKey)) === null) {
      throw applicationNotFound(clientKey);
    }
    if ((await this.#services.findByScope(scope)) === null) {
      throw serviceNotFound(scope);
    }
    const grant = { id: this.#ids.generate(), clientKey, scope, createdAt: this.#clock.now() };
    if (!(await this.#grants.insert(grant))) {
      throw new RegistryError('GRANT_ALREADY_EXISTS', `${clientKey} ya tiene concedido ${scope}`);
    }
    return grant;
  }
}
