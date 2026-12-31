import { beforeEach, describe, expect, it } from '@jest/globals';
import {
  newApplication,
  type Application,
} from '../../../src/modules/registry/domain/model/application.ts';
import { newService } from '../../../src/modules/registry/domain/model/service.ts';
import type { ApplicationRepositoryPort } from '../../../src/modules/registry/domain/port/application-repository.port.ts';
import type { GrantRepositoryPort } from '../../../src/modules/registry/domain/port/grant-repository.port.ts';
import type { ServiceRepositoryPort } from '../../../src/modules/registry/domain/port/service-repository.port.ts';
import { EARLIER, LATER, NOW, secret } from './registry-fixture.ts';

export interface Repositories {
  readonly applications: ApplicationRepositoryPort;
  readonly services: ServiceRepositoryPort;
  readonly grants: GrantRepositoryPort;
}

/**
 * Comportamiento que promete cada puerto. Se ejecuta contra los repositorios en memoria y contra
 * MongoDB: si difieren, las pruebas unitarias estarían validando algo que no ocurre en producción.
 */
export function describeRepositoryContract(emptyRepositories: () => Promise<Repositories>): void {
  let repositories: Repositories;

  beforeEach(async () => {
    repositories = await emptyRepositories();
  });

  const application = (key: string): Application =>
    newApplication({ key, name: `Nombre de ${key}`, description: 'Descripción' }, EARLIER);
  const service = (applicationKey: string, serviceKey: string) =>
    newService({ applicationKey, serviceKey, description: 'Descripción' }, EARLIER);
  const grant = (id: string, clientKey: string, scope: string) => ({
    id,
    clientKey,
    scope,
    createdAt: NOW,
  });

  describe('aplicaciones', () => {
    it('recupera exactamente lo que guardó, secretos incluidos', async () => {
      const stored = { ...application('api-1'), secrets: [secret('uno'), secret('dos', LATER)] };

      await expect(repositories.applications.insert(stored)).resolves.toBe(true);
      await expect(repositories.applications.findByKey('api-1')).resolves.toEqual(stored);
    });

    it('devuelve null si no existe', async () => {
      await expect(repositories.applications.findByKey('api-1')).resolves.toBeNull();
    });

    it('no pisa una aplicación existente al insertar', async () => {
      await repositories.applications.insert(application('api-1'));

      await expect(
        repositories.applications.insert({ ...application('api-1'), name: 'Otra' }),
      ).resolves.toBe(false);
      await expect(repositories.applications.findByKey('api-1')).resolves.toMatchObject({
        name: 'Nombre de api-1',
      });
    });

    it('pagina por orden de clave', async () => {
      for (const key of ['api-3', 'api-1', 'api-2']) {
        await repositories.applications.insert(application(key));
      }

      const page = await repositories.applications.list({ offset: 1, limit: 5 });

      expect(page.items.map(({ key }) => key)).toEqual(['api-2', 'api-3']);
      expect(page.total).toBe(3);
    });

    it('de dos cambios simultáneos sobre la misma versión, guarda solo uno', async () => {
      const read = application('api-1');
      await repositories.applications.insert(read);
      const changes = ['Ana', 'Luis'].map((name) => ({ ...read, name, version: 2 }));

      const saved = await Promise.all(
        changes.map((change) => repositories.applications.update(change)),
      );

      expect([...saved].sort()).toEqual([false, true]);
      await expect(repositories.applications.findByKey('api-1')).resolves.toEqual(
        changes[saved.indexOf(true)],
      );
    });

    it('no crea la aplicación al actualizar una que no existe', async () => {
      await expect(
        repositories.applications.update({ ...application('api-1'), version: 2 }),
      ).resolves.toBe(false);
      await expect(repositories.applications.findByKey('api-1')).resolves.toBeNull();
    });
  });

  describe('servicios', () => {
    it('recupera lo que guardó y rechaza un scope repetido', async () => {
      const stored = service('api-1', 'servicio-1');

      await expect(repositories.services.insert(stored)).resolves.toBe(true);
      await expect(repositories.services.insert(stored)).resolves.toBe(false);
      await expect(repositories.services.findByScope(stored.scope)).resolves.toEqual(stored);
      await expect(repositories.services.findByScope('api-1:servicio-9')).resolves.toBeNull();
    });

    it('busca varios scopes y omite los inexistentes', async () => {
      await repositories.services.insert(service('api-1', 'servicio-1'));
      await repositories.services.insert(service('api-1', 'servicio-2'));

      const found = await repositories.services.findByScopes([
        'api-1:servicio-2',
        'api-1:servicio-9',
      ]);

      expect(found.map(({ scope }) => scope)).toEqual(['api-1:servicio-2']);
    });

    it('lista los de una aplicación por orden de scope', async () => {
      for (const [applicationKey, serviceKey] of [
        ['api-1', 'servicio-2'],
        ['api-10', 'servicio-1'],
        ['api-1', 'servicio-1'],
      ] as const) {
        await repositories.services.insert(service(applicationKey, serviceKey));
      }

      const found = await repositories.services.listByApplication('api-1');

      expect(found.map(({ scope }) => scope)).toEqual(['api-1:servicio-1', 'api-1:servicio-2']);
    });

    it('guarda solo si nadie cambió el servicio desde que se leyó', async () => {
      const read = service('api-1', 'servicio-1');
      await repositories.services.insert(read);
      const disabled = { ...read, status: 'DISABLED' as const, version: 2 };

      await expect(repositories.services.update(disabled)).resolves.toBe(true);
      await expect(
        repositories.services.update({ ...read, description: 'Otra', version: 2 }),
      ).resolves.toBe(false);
      await expect(repositories.services.findByScope(read.scope)).resolves.toEqual(disabled);
    });
  });

  describe('concesiones', () => {
    beforeEach(async () => {
      for (const [id, clientKey, scope] of [
        ['g1', 'api-3', 'api-1:servicio-2'],
        ['g2', 'api-2', 'api-1:servicio-4'],
        ['g3', 'api-2', 'api-1:servicio-2'],
      ] as const) {
        await repositories.grants.insert(grant(id, clientKey, scope));
      }
    });

    it('busca las de un cliente limitadas a unos scopes', async () => {
      await expect(
        repositories.grants.findByClientAndScopes('api-2', ['api-1:servicio-2', 'api-1:otro']),
      ).resolves.toEqual([grant('g3', 'api-2', 'api-1:servicio-2')]);
    });

    it('lista por cliente y por scope, en orden', async () => {
      const byClient = await repositories.grants.listByClient('api-2');
      const byScope = await repositories.grants.listByScope('api-1:servicio-2');

      expect(byClient.map(({ scope }) => scope)).toEqual(['api-1:servicio-2', 'api-1:servicio-4']);
      expect(byScope.map(({ clientKey }) => clientKey)).toEqual(['api-2', 'api-3']);
    });

    it('no repite una concesión, ni siquiera con peticiones simultáneas', async () => {
      const inserted = await Promise.all(
        ['g4', 'g5'].map((id) =>
          repositories.grants.insert(grant(id, 'api-9', 'api-1:servicio-2')),
        ),
      );

      expect([...inserted].sort()).toEqual([false, true]);
      await expect(repositories.grants.listByClient('api-9')).resolves.toHaveLength(1);
    });

    it('borra solo la indicada', async () => {
      await expect(repositories.grants.delete('api-2', 'api-1:servicio-2')).resolves.toBe(true);
      await expect(repositories.grants.delete('api-2', 'api-1:servicio-2')).resolves.toBe(false);
      await expect(repositories.grants.listByClient('api-2')).resolves.toHaveLength(1);
      await expect(repositories.grants.listByScope('api-1:servicio-2')).resolves.toHaveLength(1);
    });
  });
}
