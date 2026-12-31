import { describe, expect, it } from '@jest/globals';
import { MongoServerError, type Db } from 'mongodb';
import { newService } from '../../../../src/modules/registry/domain/model/service.ts';
import { ApplicationRepositoryImpl } from '../../../../src/modules/registry/infrastructure/db/application.repository.impl.ts';
import { GrantRepositoryImpl } from '../../../../src/modules/registry/infrastructure/db/grant.repository.impl.ts';
import {
  toApplication,
  toApplicationEntity,
} from '../../../../src/modules/registry/infrastructure/db/mapper/application.mapper.ts';
import {
  toGrant,
  toGrantEntity,
} from '../../../../src/modules/registry/infrastructure/db/mapper/grant.mapper.ts';
import {
  toService,
  toServiceEntity,
} from '../../../../src/modules/registry/infrastructure/db/mapper/service.mapper.ts';
import { ensureRegistryIndexes } from '../../../../src/modules/registry/infrastructure/db/registry-collections.ts';
import { ServiceRepositoryImpl } from '../../../../src/modules/registry/infrastructure/db/service.repository.impl.ts';
import { EARLIER, LATER, RegistryFixture, secret } from '../registry-fixture.ts';

const application = new RegistryFixture().addApplication('api-1', {
  secrets: [secret('uno', LATER)],
});
const service = newService(
  { applicationKey: 'api-1', serviceKey: 'servicio-1', description: 'Pedidos' },
  EARLIER,
);
const grant = { id: 'g1', clientKey: 'api-2', scope: service.scope, createdAt: EARLIER };

/** Base de datos cuya única colección responde lo indicado y anota los argumentos recibidos. */
function stubDb(collection: Record<string, (...args: unknown[]) => unknown>) {
  const calls: unknown[][] = [];
  const recorded = Object.fromEntries(
    Object.entries(collection).map(([name, method]) => [
      name,
      (...args: unknown[]) => {
        calls.push([name, ...args]);
        return method(...args);
      },
    ]),
  );
  return { db: { collection: () => recorded } as unknown as Db, calls };
}

describe('mappers', () => {
  it('usan el identificador de negocio como _id y son reversibles', () => {
    expect(toApplicationEntity(application)).toMatchObject({ _id: 'api-1' });
    expect(toApplicationEntity(application)).not.toHaveProperty('key');
    expect(toApplication(toApplicationEntity(application))).toEqual(application);

    expect(toServiceEntity(service)).toMatchObject({ _id: 'api-1:servicio-1' });
    expect(toServiceEntity(service)).not.toHaveProperty('scope');
    expect(toService(toServiceEntity(service))).toEqual(service);

    expect(toGrant(toGrantEntity(grant))).toEqual(grant);
  });
});

describe('escrituras', () => {
  it('traducen el error de clave duplicada a false', async () => {
    const { db } = stubDb({
      insertOne: () => Promise.reject(new MongoServerError({ message: 'E11000', code: 11000 })),
    });

    await expect(new ApplicationRepositoryImpl(db).insert(application)).resolves.toBe(false);
    await expect(new ServiceRepositoryImpl(db).insert(service)).resolves.toBe(false);
    await expect(new GrantRepositoryImpl(db).insert(grant)).resolves.toBe(false);
  });

  it.each([new MongoServerError({ message: 'sin permisos', code: 13 }), new Error('sin conexión')])(
    'no ocultan cualquier otro error: %s',
    async (error) => {
      const { db } = stubDb({ insertOne: () => Promise.reject(error) });

      await expect(new GrantRepositoryImpl(db).insert(grant)).rejects.toBe(error);
    },
  );

  it('actualizan solo sobre la versión anterior', async () => {
    const { db, calls } = stubDb({ replaceOne: () => Promise.resolve({ matchedCount: 0 }) });

    await expect(
      new ApplicationRepositoryImpl(db).update({ ...application, version: 5 }),
    ).resolves.toBe(false);
    await expect(new ServiceRepositoryImpl(db).update({ ...service, version: 8 })).resolves.toBe(
      false,
    );
    expect(calls.map(([, filter]) => filter)).toEqual([
      { _id: 'api-1', version: 4 },
      { _id: 'api-1:servicio-1', version: 7 },
    ]);
  });
});

describe('lecturas', () => {
  /** Colección cuyas búsquedas devuelven siempre `entity`. */
  const collectionWith = (entity: object) => {
    const cursor = {
      sort: () => cursor,
      skip: () => cursor,
      limit: () => cursor,
      toArray: () => Promise.resolve([entity]),
    };
    return stubDb({
      find: () => cursor,
      findOne: () => Promise.resolve(entity),
      countDocuments: () => Promise.resolve(7),
      deleteOne: () => Promise.resolve({ deletedCount: 1 }),
    });
  };

  it('devuelven aplicaciones del dominio, no documentos', async () => {
    const { db } = collectionWith(toApplicationEntity(application));
    const applications = new ApplicationRepositoryImpl(db);

    await expect(applications.findByKey('api-1')).resolves.toEqual(application);
    await expect(applications.list({ offset: 0, limit: 1 })).resolves.toEqual({
      items: [application],
      total: 7,
    });
  });

  it('devuelven servicios del dominio, buscados por su filtro', async () => {
    const { db, calls } = collectionWith(toServiceEntity(service));
    const services = new ServiceRepositoryImpl(db);

    await expect(services.findByScope(service.scope)).resolves.toEqual(service);
    await expect(services.findByScopes([service.scope])).resolves.toEqual([service]);
    await expect(services.listByApplication('api-1')).resolves.toEqual([service]);
    expect(calls).toEqual([
      ['findOne', { _id: service.scope }],
      ['find', { _id: { $in: [service.scope] } }],
      ['find', { applicationKey: 'api-1' }],
    ]);
  });

  it('devuelven concesiones del dominio, buscadas por su filtro', async () => {
    const { db, calls } = collectionWith(toGrantEntity(grant));
    const grants = new GrantRepositoryImpl(db);

    await expect(grants.findByClientAndScopes('api-2', [grant.scope])).resolves.toEqual([grant]);
    await expect(grants.listByClient('api-2')).resolves.toEqual([grant]);
    await expect(grants.listByScope(grant.scope)).resolves.toEqual([grant]);
    await expect(grants.delete('api-2', grant.scope)).resolves.toBe(true);
    expect(calls).toEqual([
      ['find', { clientKey: 'api-2', scope: { $in: [grant.scope] } }],
      ['find', { clientKey: 'api-2' }],
      ['find', { scope: grant.scope }],
      ['deleteOne', { clientKey: 'api-2', scope: grant.scope }],
    ]);
  });

  it('devuelven null si no hay documento', async () => {
    const { db } = stubDb({ findOne: () => Promise.resolve(null) });

    await expect(new ApplicationRepositoryImpl(db).findByKey('api-9')).resolves.toBeNull();
    await expect(new ServiceRepositoryImpl(db).findByScope('api-9:x')).resolves.toBeNull();
  });
});

it('el índice de concesiones por cliente y scope es único', async () => {
  const { db, calls } = stubDb({ createIndex: () => Promise.resolve('') });

  await ensureRegistryIndexes(db);

  expect(calls).toContainEqual(['createIndex', { clientKey: 1, scope: 1 }, { unique: true }]);
});
