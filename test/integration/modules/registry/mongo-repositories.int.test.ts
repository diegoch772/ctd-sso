import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import type { Db, MongoClient } from 'mongodb';
import { connectMongo } from '../../../../src/config/mongo.ts';
import { ApplicationRepositoryImpl } from '../../../../src/modules/registry/infrastructure/db/application.repository.impl.ts';
import { GrantRepositoryImpl } from '../../../../src/modules/registry/infrastructure/db/grant.repository.impl.ts';
import {
  applicationsOf,
  ensureRegistryIndexes,
  grantsOf,
  servicesOf,
} from '../../../../src/modules/registry/infrastructure/db/registry-collections.ts';
import { ServiceRepositoryImpl } from '../../../../src/modules/registry/infrastructure/db/service.repository.impl.ts';
import { describeRepositoryContract } from '../../../modules/registry/repository-contract.ts';

let client: MongoClient;
let db: Db;

beforeAll(async () => {
  const uri = process.env.SSO_TEST_MONGO_URI;
  if (!uri) {
    throw new Error('Define SSO_TEST_MONGO_URI para ejecutar las pruebas de integración');
  }
  client = await connectMongo({ uri });
  // Una base nueva por ejecución: nunca se tocan datos existentes.
  db = client.db(`sso_test_${randomUUID().slice(0, 8)}`);
  await ensureRegistryIndexes(db);
});

afterAll(async () => {
  // Si beforeAll falló, no hay nada que limpiar.
  if ((db as Db | undefined) !== undefined) {
    await db.dropDatabase();
  }
  await (client as MongoClient | undefined)?.close();
});

describe('repositorios MongoDB', () => {
  describeRepositoryContract(async () => {
    await Promise.all([
      applicationsOf(db).deleteMany(),
      servicesOf(db).deleteMany(),
      grantsOf(db).deleteMany(),
    ]);
    return {
      applications: new ApplicationRepositoryImpl(db),
      services: new ServiceRepositoryImpl(db),
      grants: new GrantRepositoryImpl(db),
    };
  });

  it('puede crear los índices en cada arranque', async () => {
    await expect(ensureRegistryIndexes(db)).resolves.toBeUndefined();
    expect(await grantsOf(db).indexes()).toHaveLength(3);
  });

  it('las consultas de la emisión de tokens usan índice', async () => {
    const plan = await grantsOf(db)
      .find({ clientKey: 'api-2', scope: { $in: ['api-1:servicio-2'] } })
      .explain('queryPlanner');

    expect(JSON.stringify(plan)).toContain('IXSCAN');
    expect(JSON.stringify(plan)).not.toContain('COLLSCAN');
  });
});
