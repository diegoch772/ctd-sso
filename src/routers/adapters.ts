import type { Db } from 'mongodb';
import type { ClockPort } from '../modules/common/domain/port/clock.port.ts';
import type { IdGeneratorPort } from '../modules/common/domain/port/id-generator.port.ts';
import { SystemClockAdapter } from '../modules/common/infrastructure/adapter/system-clock.adapter.ts';
import { UuidGeneratorAdapter } from '../modules/common/infrastructure/adapter/uuid-generator.adapter.ts';
import type { ApplicationRepositoryPort } from '../modules/registry/domain/port/application-repository.port.ts';
import type { GrantRepositoryPort } from '../modules/registry/domain/port/grant-repository.port.ts';
import type { SecretHasherPort } from '../modules/registry/domain/port/secret-hasher.port.ts';
import type { ServiceRepositoryPort } from '../modules/registry/domain/port/service-repository.port.ts';
import { ScryptSecretHasherAdapter } from '../modules/registry/infrastructure/adapter/scrypt-secret-hasher.adapter.ts';
import { ApplicationRepositoryImpl } from '../modules/registry/infrastructure/db/application.repository.impl.ts';
import { GrantRepositoryImpl } from '../modules/registry/infrastructure/db/grant.repository.impl.ts';
import { ServiceRepositoryImpl } from '../modules/registry/infrastructure/db/service.repository.impl.ts';
import type { SigningKeyFileAdapter } from '../modules/token/infrastructure/adapter/signing-key-file.adapter.ts';

/** Implementaciones de los puertos con las que se construyen los casos de uso. */
export interface Adapters {
  readonly applications: ApplicationRepositoryPort;
  readonly services: ServiceRepositoryPort;
  readonly grants: GrantRepositoryPort;
  readonly secretHasher: SecretHasherPort;
  readonly signingKeys: SigningKeyFileAdapter;
  readonly ids: IdGeneratorPort;
  readonly clock: ClockPort;
}

export function buildAdapters(db: Db, signingKeys: SigningKeyFileAdapter): Adapters {
  return {
    applications: new ApplicationRepositoryImpl(db),
    services: new ServiceRepositoryImpl(db),
    grants: new GrantRepositoryImpl(db),
    secretHasher: new ScryptSecretHasherAdapter(),
    signingKeys,
    ids: new UuidGeneratorAdapter(),
    clock: new SystemClockAdapter(),
  };
}
