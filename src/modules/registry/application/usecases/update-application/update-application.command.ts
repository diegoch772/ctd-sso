import type { ApplicationChanges } from '../../../domain/model/application.ts';

export interface UpdateApplicationCommand {
  readonly key: string;
  readonly changes: ApplicationChanges;
}
