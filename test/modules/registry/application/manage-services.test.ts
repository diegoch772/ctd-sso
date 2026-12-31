import { beforeEach, describe, expect, it } from '@jest/globals';
import { ListServicesService } from '../../../../src/modules/registry/application/usecases/list-services/list-services.service.ts';
import { RegisterServiceService } from '../../../../src/modules/registry/application/usecases/register-service/register-service.service.ts';
import { UpdateServiceService } from '../../../../src/modules/registry/application/usecases/update-service/update-service.service.ts';
import { NOW, RegistryFixture } from '../registry-fixture.ts';

let registry: RegistryFixture;

beforeEach(() => {
  registry = new RegistryFixture();
});

describe('RegisterService', () => {
  const register = (serviceKey = 'servicio-1') =>
    new RegisterServiceService(registry.applications, registry.services, registry.clock).execute({
      applicationKey: 'api-1',
      serviceKey,
      description: 'Consulta de pedidos',
    });

  it('publica el servicio como scope de su aplicación', async () => {
    registry.addApplication('api-1');

    await expect(register()).resolves.toEqual({
      scope: 'api-1:servicio-1',
      applicationKey: 'api-1',
      serviceKey: 'servicio-1',
      description: 'Consulta de pedidos',
      status: 'ACTIVE',
      createdAt: NOW,
      updatedAt: NOW,
      version: 1,
    });
    expect(registry.services.stored.has('api-1:servicio-1')).toBe(true);
  });

  it('rechaza un servicio repetido', async () => {
    registry.addApplication('api-1');
    await register();

    await expect(register()).rejects.toMatchObject({ code: 'SERVICE_ALREADY_EXISTS' });
  });

  it('rechaza una clave inválida', async () => {
    registry.addApplication('api-1');

    await expect(register('*')).rejects.toMatchObject({ code: 'INVALID_KEY' });
  });

  it('falla si la aplicación no existe', async () => {
    await expect(register()).rejects.toMatchObject({ code: 'APPLICATION_NOT_FOUND' });
  });
});

describe('UpdateService', () => {
  const update = (
    applicationKey: string,
    serviceKey: string,
    changes: { description?: string; status?: 'ACTIVE' | 'DISABLED' },
  ) =>
    new UpdateServiceService(registry.services, registry.clock).execute({
      applicationKey,
      serviceKey,
      changes,
    });

  it('cambia la descripción sin tocar el estado, y viceversa', async () => {
    registry.addService('api-1', 'servicio-1');

    await update('api-1', 'servicio-1', { description: 'Nueva' });
    const updated = await update('api-1', 'servicio-1', { status: 'DISABLED' });

    expect(updated).toMatchObject({
      description: 'Nueva',
      status: 'DISABLED',
      updatedAt: NOW,
      version: 3,
    });
    expect(registry.services.stored.get('api-1:servicio-1')).toEqual(updated);
  });

  it('no deja desactivar los servicios de administración', async () => {
    registry.addService('sso', 'admin-write');

    await expect(update('sso', 'admin-write', { status: 'DISABLED' })).rejects.toMatchObject({
      code: 'SYSTEM_APPLICATION_PROTECTED',
    });
  });

  it('falla si el servicio no existe', async () => {
    await expect(update('api-1', 'servicio-1', {})).rejects.toMatchObject({
      code: 'SERVICE_NOT_FOUND',
    });
  });

  it('avisa si otra operación modificó el servicio', async () => {
    registry.addService('api-1', 'servicio-1');
    registry.services.update = () => Promise.resolve(false);

    await expect(update('api-1', 'servicio-1', {})).rejects.toMatchObject({
      code: 'CONCURRENT_UPDATE',
    });
  });
});

describe('ListServices', () => {
  const list = () =>
    new ListServicesService(registry.applications, registry.services).execute({
      applicationKey: 'api-1',
    });

  it('devuelve solo los servicios de la aplicación', async () => {
    registry.addApplication('api-1');
    registry.addService('api-1', 'servicio-1');
    registry.addService('api-3', 'servicio-1');

    expect((await list()).map(({ scope }) => scope)).toEqual(['api-1:servicio-1']);
  });

  it('falla si la aplicación no existe', async () => {
    await expect(list()).rejects.toMatchObject({ code: 'APPLICATION_NOT_FOUND' });
  });
});
