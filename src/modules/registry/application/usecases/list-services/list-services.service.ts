import { applicationNotFound } from '../../../domain/model/registry-error.ts';
import type { Service } from '../../../domain/model/service.ts';
import type { ApplicationRepositoryPort } from '../../../domain/port/application-repository.port.ts';
import type { ServiceRepositoryPort } from '../../../domain/port/service-repository.port.ts';
import type { ListServicesQuery } from './list-services.query.ts';

export class ListServicesService {
  readonly #applications: ApplicationRepositoryPort;
  readonly #services: ServiceRepositoryPort;

  constructor(applications: ApplicationRepositoryPort, services: ServiceRepositoryPort) {
    this.#applications = applications;
    this.#services = services;
  }

  async execute({ applicationKey }: ListServicesQuery): Promise<readonly Service[]> {
    if ((await this.#applications.findByKey(applicationKey)) === null) {
      throw applicationNotFound(applicationKey);
    }
    return this.#services.listByApplication(applicationKey);
  }
}
