import type { ClockPort } from '../../../../common/domain/port/clock.port.ts';
import { applicationNotFound, RegistryError } from '../../../domain/model/registry-error.ts';
import { newService, type Service } from '../../../domain/model/service.ts';
import type { ApplicationRepositoryPort } from '../../../domain/port/application-repository.port.ts';
import type { ServiceRepositoryPort } from '../../../domain/port/service-repository.port.ts';
import type { RegisterServiceCommand } from './register-service.command.ts';

export class RegisterServiceService {
  readonly #applications: ApplicationRepositoryPort;
  readonly #services: ServiceRepositoryPort;
  readonly #clock: ClockPort;

  constructor(
    applications: ApplicationRepositoryPort,
    services: ServiceRepositoryPort,
    clock: ClockPort,
  ) {
    this.#applications = applications;
    this.#services = services;
    this.#clock = clock;
  }

  async execute(command: RegisterServiceCommand): Promise<Service> {
    if ((await this.#applications.findByKey(command.applicationKey)) === null) {
      throw applicationNotFound(command.applicationKey);
    }
    const service = newService(command, this.#clock.now());
    if (!(await this.#services.insert(service))) {
      throw new RegistryError('SERVICE_ALREADY_EXISTS', `Ya existe el servicio ${service.scope}`);
    }
    return service;
  }
}
