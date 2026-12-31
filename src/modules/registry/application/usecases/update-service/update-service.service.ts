import type { ClockPort } from '../../../../common/domain/port/clock.port.ts';
import { concurrentUpdate, serviceNotFound } from '../../../domain/model/registry-error.ts';
import { buildScope } from '../../../domain/model/scope.ts';
import { changeService, type Service } from '../../../domain/model/service.ts';
import type { ServiceRepositoryPort } from '../../../domain/port/service-repository.port.ts';
import type { UpdateServiceCommand } from './update-service.command.ts';

export class UpdateServiceService {
  readonly #services: ServiceRepositoryPort;
  readonly #clock: ClockPort;

  constructor(services: ServiceRepositoryPort, clock: ClockPort) {
    this.#services = services;
    this.#clock = clock;
  }

  async execute(command: UpdateServiceCommand): Promise<Service> {
    const scope = buildScope(command);
    const service = await this.#services.findByScope(scope);
    if (service === null) {
      throw serviceNotFound(scope);
    }
    const changed = changeService(service, command.changes, this.#clock.now());
    if (!(await this.#services.update(changed))) {
      throw concurrentUpdate();
    }
    return changed;
  }
}
