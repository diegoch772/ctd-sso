import type { ServiceChanges } from '../../../domain/model/service.ts';

export interface UpdateServiceCommand {
  readonly applicationKey: string;
  readonly serviceKey: string;
  readonly changes: ServiceChanges;
}
