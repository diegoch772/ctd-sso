import { summarizeApplication } from '../../../domain/model/application.ts';
import type { ApplicationRepositoryPort } from '../../../domain/port/application-repository.port.ts';
import type { ListApplicationsQuery } from './list-applications.query.ts';
import type { ListApplicationsResult } from './list-applications.result.ts';

export class ListApplicationsService {
  readonly #applications: ApplicationRepositoryPort;

  constructor(applications: ApplicationRepositoryPort) {
    this.#applications = applications;
  }

  async execute({ offset, limit }: ListApplicationsQuery): Promise<ListApplicationsResult> {
    const { items, total } = await this.#applications.list({ offset, limit });
    return { items: items.map(summarizeApplication), total };
  }
}
