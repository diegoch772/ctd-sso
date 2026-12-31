import type { Collection, Db } from 'mongodb';
import type { ApplicationEntity } from './entity/application.entity.ts';
import type { GrantEntity } from './entity/grant.entity.ts';
import type { ServiceEntity } from './entity/service.entity.ts';

export const applicationsOf = (db: Db): Collection<ApplicationEntity> =>
  db.collection('applications');

export const servicesOf = (db: Db): Collection<ServiceEntity> => db.collection('services');

export const grantsOf = (db: Db): Collection<GrantEntity> => db.collection('grants');

/**
 * Crea los índices que falten; se puede ejecutar en cada arranque. El índice único de `grants` es
 * lo que impide concesiones repetidas, así que tiene que existir antes de aceptar escrituras.
 */
export async function ensureRegistryIndexes(db: Db): Promise<void> {
  await Promise.all([
    servicesOf(db).createIndex({ applicationKey: 1 }),
    grantsOf(db).createIndex({ clientKey: 1, scope: 1 }, { unique: true }),
    grantsOf(db).createIndex({ scope: 1 }),
  ]);
}
