import type { RegistryStatus } from '../../../domain/constants/registry-status.enum.ts';

export interface ServiceEntity {
  /** Scope: `<aplicación>:<servicio>`. */
  _id: string;
  applicationKey: string;
  serviceKey: string;
  description: string;
  status: RegistryStatus;
  createdAt: Date;
  updatedAt: Date;
  version: number;
}
