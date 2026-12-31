import { beforeEach, describe, expect, it } from '@jest/globals';
import { AuthorizeClientService } from '../../../../src/modules/registry/application/usecases/authorize-client/authorize-client.service.ts';
import { BootstrapAdminService } from '../../../../src/modules/registry/application/usecases/bootstrap-admin/bootstrap-admin.service.ts';
import { CreateClientSecretService } from '../../../../src/modules/registry/application/usecases/create-client-secret/create-client-secret.service.ts';
import { RegistryFixture } from '../registry-fixture.ts';

let registry: RegistryFixture;

beforeEach(() => {
  registry = new RegistryFixture();
});

const bootstrap = (key = 'consola') =>
  new BootstrapAdminService(
    registry.applications,
    registry.services,
    registry.grants,
    new CreateClientSecretService(
      registry.applications,
      registry.hasher,
      registry.random,
      registry.ids,
      registry.clock,
    ),
    registry.ids,
    registry.clock,
  ).execute({ key });

describe('BootstrapAdmin', () => {
  it('crea un administrador que puede obtener los dos scopes de administración', async () => {
    const credentials = await bootstrap();

    const authorizeClient = new AuthorizeClientService(
      registry.applications,
      registry.services,
      registry.grants,
      registry.hasher,
      registry.clock,
    );
    await expect(
      authorizeClient.execute({ ...credentials, scopes: ['sso:admin-read', 'sso:admin-write'] }),
    ).resolves.toMatchObject({ outcome: 'authorized', clientKey: 'consola', audience: 'sso' });
  });

  it('se niega si ya hay un administrador, sin crear nada', async () => {
    await bootstrap();

    await expect(bootstrap('intrusa')).rejects.toMatchObject({
      code: 'ADMINISTRATOR_ALREADY_EXISTS',
    });
    expect(registry.applications.stored.has('intrusa')).toBe(false);
  });

  it('rechaza una clave inválida antes de escribir', async () => {
    await expect(bootstrap('Consola 1')).rejects.toMatchObject({ code: 'INVALID_KEY' });
    expect(registry.applications.stored.size).toBe(0);
  });

  it('se puede repetir si falló a medias', async () => {
    const insert = registry.grants.insert.bind(registry.grants);
    registry.grants.insert = () => Promise.reject(new Error('conexión perdida'));
    await expect(bootstrap()).rejects.toThrow('conexión perdida');

    registry.grants.insert = insert;
    await expect(bootstrap()).resolves.toMatchObject({ clientId: 'consola' });
    expect([...registry.grants.stored.values()].map(({ scope }) => scope)).toEqual([
      'sso:admin-read',
      'sso:admin-write',
    ]);
  });
});
