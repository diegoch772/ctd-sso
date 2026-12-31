import { beforeEach, describe, expect, it } from '@jest/globals';
import { CreateApplicationService } from '../../../../src/modules/registry/application/usecases/create-application/create-application.service.ts';
import { GetApplicationService } from '../../../../src/modules/registry/application/usecases/get-application/get-application.service.ts';
import { ListApplicationsService } from '../../../../src/modules/registry/application/usecases/list-applications/list-applications.service.ts';
import { UpdateApplicationService } from '../../../../src/modules/registry/application/usecases/update-application/update-application.service.ts';
import { EARLIER, NOW, RegistryFixture, secret } from '../registry-fixture.ts';

let registry: RegistryFixture;

beforeEach(() => {
  registry = new RegistryFixture();
});

describe('CreateApplication', () => {
  const command = { key: 'api-1', name: 'API 1', description: 'Pedidos' };

  it('registra una aplicación activa y sin secretos', async () => {
    const created = await new CreateApplicationService(
      registry.applications,
      registry.clock,
    ).execute(command);

    expect(created).toEqual({
      ...command,
      status: 'ACTIVE',
      secrets: [],
      createdAt: NOW,
      updatedAt: NOW,
      version: 1,
    });
    expect(registry.applications.stored.get('api-1')).toMatchObject(command);
  });

  it('rechaza una clave repetida sin tocar la aplicación existente', async () => {
    const existing = registry.addApplication('api-1');
    const service = new CreateApplicationService(registry.applications, registry.clock);

    await expect(service.execute(command)).rejects.toMatchObject({
      code: 'APPLICATION_ALREADY_EXISTS',
    });
    expect(registry.applications.stored.get('api-1')).toBe(existing);
  });

  it('rechaza una clave con formato inválido', async () => {
    const service = new CreateApplicationService(registry.applications, registry.clock);

    await expect(service.execute({ ...command, key: 'api_1' })).rejects.toMatchObject({
      code: 'INVALID_KEY',
    });
  });
});

describe('UpdateApplication', () => {
  const update = () => new UpdateApplicationService(registry.applications, registry.clock);

  it('cambia solo los campos indicados', async () => {
    registry.addApplication('api-1', { name: 'Antes', description: 'Pedidos' });

    const updated = await update().execute({ key: 'api-1', changes: { name: 'Después' } });

    expect(updated).toMatchObject({
      name: 'Después',
      description: 'Pedidos',
      status: 'ACTIVE',
      createdAt: EARLIER,
      updatedAt: NOW,
      version: 2,
    });
    expect(registry.applications.stored.get('api-1')).toMatchObject({ version: 2 });
  });

  it('desactiva y reactiva', async () => {
    registry.addApplication('api-1');

    await update().execute({ key: 'api-1', changes: { status: 'DISABLED' } });
    expect(registry.applications.stored.get('api-1')?.status).toBe('DISABLED');

    await update().execute({ key: 'api-1', changes: { status: 'ACTIVE' } });
    expect(registry.applications.stored.get('api-1')?.status).toBe('ACTIVE');
  });

  it('no deja desactivar el propio SSO', async () => {
    registry.addApplication('sso');

    await expect(
      update().execute({ key: 'sso', changes: { status: 'DISABLED' } }),
    ).rejects.toMatchObject({ code: 'SYSTEM_APPLICATION_PROTECTED' });
  });

  it('falla si la aplicación no existe', async () => {
    await expect(update().execute({ key: 'api-1', changes: {} })).rejects.toMatchObject({
      code: 'APPLICATION_NOT_FOUND',
    });
  });

  it('no pisa un cambio hecho entre la lectura y la escritura', async () => {
    const read = registry.addApplication('api-1', { secrets: [secret('uno')] });
    registry.applications.stored.set('api-1', { ...read, secrets: [], version: 2 });
    registry.applications.findByKey = () => Promise.resolve(read);

    await expect(
      update().execute({ key: 'api-1', changes: { name: 'Otro' } }),
    ).rejects.toMatchObject({ code: 'CONCURRENT_UPDATE' });
    expect(registry.applications.stored.get('api-1')?.secrets).toEqual([]);
  });
});

describe('consultas de aplicaciones', () => {
  it('devuelve el detalle sin los hashes de los secretos', async () => {
    registry.addApplication('api-1', { secrets: [secret('uno')] });

    const found = await new GetApplicationService(registry.applications).execute({ key: 'api-1' });

    expect(found.secrets).toEqual([{ id: 'uno', createdAt: EARLIER, expiresAt: null }]);
    expect(JSON.stringify(found)).not.toContain('hashed:');
  });

  it('falla si la aplicación no existe', async () => {
    await expect(
      new GetApplicationService(registry.applications).execute({ key: 'api-1' }),
    ).rejects.toMatchObject({ code: 'APPLICATION_NOT_FOUND' });
  });

  it('lista por páginas, también sin hashes', async () => {
    for (const key of ['api-3', 'api-1', 'api-2']) {
      registry.addApplication(key, { secrets: [secret('uno')] });
    }

    const page = await new ListApplicationsService(registry.applications).execute({
      offset: 1,
      limit: 1,
    });

    expect(page.total).toBe(3);
    expect(page.items.map(({ key }) => key)).toEqual(['api-2']);
    expect(JSON.stringify(page)).not.toContain('hashed:');
  });
});
