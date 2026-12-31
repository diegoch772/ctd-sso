import type { Grant } from '../../../domain/model/grant.ts';
import { applicationNotFound, serviceNotFound } from '../../../domain/model/registry-error.ts';
import type { ApplicationRepositoryPort } from '../../../domain/port/application-repository.port.ts';
import type { GrantRepositoryPort } from '../../../domain/port/grant-repository.port.ts';
import type { ServiceRepositoryPort } from '../../../domain/port/service-repository.port.ts';
import type { ListGrantsQuery } from './list-grants.query.ts';

export class ListGrantsService {
  readonly #applications: ApplicationRepositoryPort;
  readonly #services: ServiceRepositoryPort;
  readonly #grants: GrantRepositoryPort;

  constructor(
    applications: ApplicationRepositoryPort,
    services: ServiceRepositoryPort,
    grants: GrantRepositoryPort,
  ) {
    this.#applications = applications;
    this.#services = services;
    this.#grants = grants;
  }

  async execute(query: ListGrantsQuery): Promise<readonly Grant[]> {
    if ('clientKey' in query) {
      if ((await this.#applications.findByKey(query.clientKey)) === null) {
        throw applicationNotFound(query.clientKey);
      }
      return this.#grants.listByClient(query.clientKey);
    }
    if ((await this.#services.findByScope(query.scope)) === null) {
      throw serviceNotFound(query.scope);
    }
    return this.#grants.listByScope(query.scope);
  }
}
