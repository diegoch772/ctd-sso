import type { ApplicationSummary } from '../../../domain/model/application.ts';

export interface ListApplicationsResult {
  readonly items: readonly ApplicationSummary[];
  readonly total: number;
}
