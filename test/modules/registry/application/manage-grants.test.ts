import { beforeEach, describe, expect, it } from '@jest/globals';
import { GrantScopeService } from '../../../../src/modules/registry/application/usecases/grant-scope/grant-scope.service.ts';
import { ListGrantsService } from '../../../../src/modules/registry/application/usecases/list-grants/list-grants.service.ts';
import { RevokeGrantService } from '../../../../src/modules/registry/application/usecases/revoke-grant/revoke-grant.service.ts';
import { NOW, RegistryFixture } from '../registry-fixture.ts';

const SCOPE = 'api-1:servicio-2';

let registry: RegistryFixture;

beforeEach(() => {
  registry = new RegistryFixture();
});

describe('GrantScope', () => {
  const grant = () =>
    new GrantScopeService(
      registry.applications,
      registry.services,
      registry.grants,
      registry.ids,
      registry.clock,
    ).execute({ clientKey: 'api-2', scope: SCOPE });

  it('concede un servicio existente a una aplicación existente', async () => {
    registry.addApplication('api-2');
    registry.addService('api-1', 'servicio-2');

    const expected = { id: 'id-1', clientKey: 'api-2', scope: SCOPE, createdAt: NOW };
    await expect(grant()).resolves.toEqual(expected);
    expect([...registry.grants.stored.values()]).toEqual([expected]);
  });

  it('rechaza una concesión repetida', async () => {
    registry.addApplication('api-2');
    registry.addService('api-1', 'servicio-2');
    await grant();

    await expect(grant()).rejects.toMatchObject({ code: 'GRANT_ALREADY_EXISTS' });
  });

  it('falla si la aplicación cliente no existe', async () => {
    registry.addService('api-1', 'servicio-2');

    await expect(grant()).rejects.toMatchObject({ code: 'APPLICATION_NOT_FOUND' });
  });

  it('falla si el servicio no existe', async () => {
    registry.addApplication('api-2');

    await expect(grant()).rejects.toMatchObject({ code: 'SERVICE_NOT_FOUND' });
  });
});

describe('RevokeGrant', () => {
  const revoke = () =>
    new RevokeGrantService(registry.grants).execute({ clientKey: 'api-2', scope: SCOPE });

  it('retira solo esa concesión', async () => {
    registry.addGrant('api-2', SCOPE);
    registry.addGrant('api-2', 'api-1:servicio-4');

    await revoke();

    expect([...registry.grants.stored.values()].map(({ scope }) => scope)).toEqual([
      'api-1:servicio-4',
    ]);
  });

  it('falla si la concesión no existe', async () => {
    await expect(revoke()).rejects.toMatchObject({ code: 'GRANT_NOT_FOUND' });
  });
});

describe('ListGrants', () => {
  const list = () =>
    new ListGrantsService(registry.applications, registry.services, registry.grants);

  beforeEach(() => {
    registry.addGrant('api-2', SCOPE);
    registry.addGrant('api-2', 'api-1:servicio-4');
    registry.addGrant('api-3', SCOPE);
  });

  it('responde qué puede pedir una aplicación', async () => {
    registry.addApplication('api-2');

    const grants = await list().execute({ clientKey: 'api-2' });

    expect(grants.map(({ scope }) => scope)).toEqual([SCOPE, 'api-1:servicio-4']);
  });

  it('responde quién puede pedir un servicio', async () => {
    registry.addService('api-1', 'servicio-2');

    const grants = await list().execute({ scope: SCOPE });

    expect(grants.map(({ clientKey }) => clientKey)).toEqual(['api-2', 'api-3']);
  });

  it('distingue lo inexistente de una lista vacía', async () => {
    await expect(list().execute({ clientKey: 'api-9' })).rejects.toMatchObject({
      code: 'APPLICATION_NOT_FOUND',
    });
    await expect(list().execute({ scope: 'api-1:servicio-9' })).rejects.toMatchObject({
      code: 'SERVICE_NOT_FOUND',
    });
  });
});
