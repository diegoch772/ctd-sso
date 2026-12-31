import type { ClockPort } from '../../../../common/domain/port/clock.port.ts';
import {
  changeApplication,
  summarizeApplication,
  type ApplicationSummary,
} from '../../../domain/model/application.ts';
import { applicationNotFound, concurrentUpdate } from '../../../domain/model/registry-error.ts';
import type { ApplicationRepositoryPort } from '../../../domain/port/application-repository.port.ts';
import type { UpdateApplicationCommand } from './update-application.command.ts';

export class UpdateApplicationService {
  readonly #applications: ApplicationRepositoryPort;
  readonly #clock: ClockPort;

  constructor(applications: ApplicationRepositoryPort, clock: ClockPort) {
    this.#applications = applications;
    this.#clock = clock;
  }

  async execute({ key, changes }: UpdateApplicationCommand): Promise<ApplicationSummary> {
    const application = await this.#applications.findByKey(key);
    if (application === null) {
      throw applicationNotFound(key);
    }
    const changed = changeApplication(application, changes, this.#clock.now());
    if (!(await this.#applications.update(changed))) {
      throw concurrentUpdate();
    }
    return summarizeApplication(changed);
  }
}
