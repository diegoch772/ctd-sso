import type { ClockPort } from '../../../../common/domain/port/clock.port.ts';
import { removeSecret } from '../../../domain/model/application.ts';
import { applicationNotFound, concurrentUpdate } from '../../../domain/model/registry-error.ts';
import type { ApplicationRepositoryPort } from '../../../domain/port/application-repository.port.ts';
import type { RevokeClientSecretCommand } from './revoke-client-secret.command.ts';

export class RevokeClientSecretService {
  readonly #applications: ApplicationRepositoryPort;
  readonly #clock: ClockPort;

  constructor(applications: ApplicationRepositoryPort, clock: ClockPort) {
    this.#applications = applications;
    this.#clock = clock;
  }

  async execute({ applicationKey, secretId }: RevokeClientSecretCommand): Promise<void> {
    const application = await this.#applications.findByKey(applicationKey);
    if (application === null) {
      throw applicationNotFound(applicationKey);
    }
    const changed = removeSecret(application, secretId, this.#clock.now());
    if (!(await this.#applications.update(changed))) {
      throw concurrentUpdate();
    }
  }
}
