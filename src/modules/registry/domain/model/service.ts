import type { RegistryStatus } from '../constants/registry-status.enum.ts';
import { assertNotSystemApplication } from './application.ts';
import { assertValidKey } from './key.ts';
import { buildScope } from './scope.ts';

/** Capacidad que expone una aplicación. Se publica como scope. */
export interface Service {
  readonly scope: string;
  readonly applicationKey: string;
  readonly serviceKey: string;
  readonly description: string;
  readonly status: RegistryStatus;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  /** Sube con cada cambio, para detectar escrituras concurrentes al guardar. */
  readonly version: number;
}

export interface ServiceChanges {
  readonly description?: string | undefined;
  readonly status?: RegistryStatus | undefined;
}

export function newService(
  data: Pick<Service, 'applicationKey' | 'serviceKey' | 'description'>,
  now: Date,
): Service {
  assertValidKey(data.serviceKey);
  return {
    scope: buildScope(data),
    applicationKey: data.applicationKey,
    serviceKey: data.serviceKey,
    description: data.description,
    status: 'ACTIVE',
    createdAt: now,
    updatedAt: now,
    version: 1,
  };
}

export function changeService(service: Service, changes: ServiceChanges, now: Date): Service {
  if (changes.status === 'DISABLED') {
    assertNotSystemApplication(service.applicationKey);
  }
  return {
    ...service,
    description: changes.description ?? service.description,
    status: changes.status ?? service.status,
    updatedAt: now,
    version: service.version + 1,
  };
}
