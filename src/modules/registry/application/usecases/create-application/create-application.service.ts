import type { ClockPort } from '../../../../common/domain/port/clock.port.ts';
import {
  newApplication,
  summarizeApplication,
  type ApplicationSummary,
} from '../../../domain/model/application.ts';
import { RegistryError } from '../../../domain/model/registry-error.ts';
import type { ApplicationRepositoryPort } from '../../../domain/port/application-repository.port.ts';
import type { CreateApplicationCommand } from './create-application.command.ts';

export class CreateApplicationService {
  readonly #applications: ApplicationRepositoryPort;
  readonly #clock: ClockPort;

  constructor(applications: ApplicationRepositoryPort, clock: ClockPort) {
    this.#applications = applications;
    this.#clock = clock;
  }

  async execute(command: CreateApplicationCommand): Promise<ApplicationSummary> {
    const application = newApplication(command, this.#clock.now());
    if (!(await this.#applications.insert(application))) {
      throw new RegistryError(
        'APPLICATION_ALREADY_EXISTS',
        `Ya existe la aplicación ${command.key}`,
      );
    }
    return summarizeApplication(application);
  }
}
