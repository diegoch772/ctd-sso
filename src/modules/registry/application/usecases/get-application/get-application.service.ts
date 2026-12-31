import {
  summarizeApplication,
  type ApplicationSummary,
} from '../../../domain/model/application.ts';
import { applicationNotFound } from '../../../domain/model/registry-error.ts';
import type { ApplicationRepositoryPort } from '../../../domain/port/application-repository.port.ts';
import type { GetApplicationQuery } from './get-application.query.ts';

export class GetApplicationService {
  readonly #applications: ApplicationRepositoryPort;

  constructor(applications: ApplicationRepositoryPort) {
    this.#applications = applications;
  }

  async execute({ key }: GetApplicationQuery): Promise<ApplicationSummary> {
    const application = await this.#applications.findByKey(key);
    if (application === null) {
      throw applicationNotFound(key);
    }
    return summarizeApplication(application);
  }
}
