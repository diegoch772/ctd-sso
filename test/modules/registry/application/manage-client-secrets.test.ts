import { beforeEach, describe, expect, it } from '@jest/globals';
import { CreateClientSecretService } from '../../../../src/modules/registry/application/usecases/create-client-secret/create-client-secret.service.ts';
import { RevokeClientSecretService } from '../../../../src/modules/registry/application/usecases/revoke-client-secret/revoke-client-secret.service.ts';
import { EARLIER, LATER, NOW, RegistryFixture, secret } from '../registry-fixture.ts';

let registry: RegistryFixture;

beforeEach(() => {
  registry = new RegistryFixture();
});

const storedSecretIds = () =>
  registry.applications.stored.get('api-2')?.secrets.map(({ id }) => id);

describe('CreateClientSecret', () => {
  const create = (expiresAt: Date | null = null) =>
    new CreateClientSecretService(
      registry.applications,
      registry.hasher,
      registry.random,
      registry.ids,
      registry.clock,
    ).execute({ applicationKey: 'api-2', expiresAt });

  it('devuelve el secreto en claro y guarda solo su hash', async () => {
    registry.addApplication('api-2');

    await expect(create(LATER)).resolves.toEqual({
      id: 'id-1',
      secret: 'random-32',
      createdAt: NOW,
      expiresAt: LATER,
    });
    expect(registry.applications.stored.get('api-2')?.secrets).toEqual([
      { id: 'id-1', hash: 'hashed:random-32', createdAt: NOW, expiresAt: LATER },
    ]);
  });

  it('permite un segundo secreto para rotar, pero no un tercero', async () => {
    registry.addApplication('api-2', { secrets: [secret('uno')] });

    await create();
    await expect(create()).rejects.toMatchObject({ code: 'SECRET_LIMIT_REACHED' });
    expect(storedSecretIds()).toEqual(['uno', 'id-1']);
  });

  it('no cuenta los caducados y los descarta', async () => {
    registry.addApplication('api-2', { secrets: [secret('caducado', NOW), secret('vigente')] });

    await create();

    expect(storedSecretIds()).toEqual(['vigente', 'id-1']);
  });

  it.each([EARLIER, NOW])('rechaza una caducidad que no es futura (%p)', async (expiresAt) => {
    registry.addApplication('api-2');

    await expect(create(expiresAt)).rejects.toMatchObject({
      code: 'SECRET_EXPIRATION_NOT_IN_FUTURE',
    });
  });

  it('falla si la aplicación no existe', async () => {
    await expect(create()).rejects.toMatchObject({ code: 'APPLICATION_NOT_FOUND' });
  });

  it('avisa si otra operación modificó la aplicación', async () => {
    registry.addApplication('api-2');
    registry.applications.update = () => Promise.resolve(false);

    await expect(create()).rejects.toMatchObject({ code: 'CONCURRENT_UPDATE' });
  });
});

describe('RevokeClientSecret', () => {
  const revoke = (secretId: string) =>
    new RevokeClientSecretService(registry.applications, registry.clock).execute({
      applicationKey: 'api-2',
      secretId,
    });

  it('retira solo el secreto indicado', async () => {
    registry.addApplication('api-2', { secrets: [secret('viejo'), secret('nuevo')] });

    await revoke('viejo');

    expect(storedSecretIds()).toEqual(['nuevo']);
  });

  it('falla si el secreto no existe', async () => {
    registry.addApplication('api-2', { secrets: [secret('uno')] });

    await expect(revoke('otro')).rejects.toMatchObject({ code: 'SECRET_NOT_FOUND' });
  });

  it('falla si la aplicación no existe', async () => {
    await expect(revoke('uno')).rejects.toMatchObject({ code: 'APPLICATION_NOT_FOUND' });
  });

  it('avisa si otra operación modificó la aplicación', async () => {
    registry.addApplication('api-2', { secrets: [secret('uno')] });
    registry.applications.update = () => Promise.resolve(false);

    await expect(revoke('uno')).rejects.toMatchObject({ code: 'CONCURRENT_UPDATE' });
  });
});
