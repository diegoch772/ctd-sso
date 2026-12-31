import { beforeEach, describe, expect, it } from '@jest/globals';
import { AuthorizeClientService } from '../../../../src/modules/registry/application/usecases/authorize-client/authorize-client.service.ts';
import { NOW, RegistryFixture, secret } from '../registry-fixture.ts';

let registry: RegistryFixture;

const authorize = (
  scopes: string[],
  {
    clientId = 'api-2',
    clientSecret = 'vigente',
  }: { clientId?: string; clientSecret?: string } = {},
) =>
  new AuthorizeClientService(
    registry.applications,
    registry.services,
    registry.grants,
    registry.hasher,
    registry.clock,
  ).execute({ clientId, clientSecret, scopes });

// api-1 expone cinco servicios y api-2 solo tiene concedidos el 2 y el 4.
beforeEach(() => {
  registry = new RegistryFixture();
  registry.addApplication('api-1');
  registry.addApplication('api-2', { secrets: [secret('vigente')] });
  for (const number of [1, 2, 3, 4, 5]) {
    registry.addService('api-1', `servicio-${String(number)}`);
  }
  registry.addGrant('api-2', 'api-1:servicio-2');
  registry.addGrant('api-2', 'api-1:servicio-4');
});

describe('AuthorizeClient', () => {
  it('autoriza los servicios concedidos, con la aplicación destino como audiencia', async () => {
    await expect(authorize(['api-1:servicio-2', 'api-1:servicio-4'])).resolves.toEqual({
      outcome: 'authorized',
      clientKey: 'api-2',
      audience: 'api-1',
      scopes: ['api-1:servicio-2', 'api-1:servicio-4'],
    });
  });

  it('autoriza solo lo pedido, sin añadir el resto de concesiones ni repetidos', async () => {
    await expect(authorize(['api-1:servicio-4', 'api-1:servicio-4'])).resolves.toMatchObject({
      scopes: ['api-1:servicio-4'],
    });
  });

  describe('rechaza al cliente', () => {
    const scopes = ['api-1:servicio-2'];

    it.each([
      ['desconocido', { clientId: 'api-9' }, 1],
      ['con un secreto incorrecto', { clientSecret: 'otro' }, 0],
      ['sin secretos', { clientId: 'api-1' }, 1],
    ])('%s', async (_case, credentials, decoys) => {
      await expect(authorize(scopes, credentials)).resolves.toEqual({ outcome: 'invalid_client' });
      expect(registry.hasher.decoys).toBe(decoys);
    });

    it('desactivado, aunque el secreto sea correcto', async () => {
      registry.addApplication('api-2', { status: 'DISABLED', secrets: [secret('vigente')] });

      await expect(authorize(scopes)).resolves.toEqual({ outcome: 'invalid_client' });
      expect(registry.hasher.decoys).toBe(1);
    });

    it('con un secreto caducado', async () => {
      registry.addApplication('api-2', { secrets: [secret('caducado', NOW), secret('vigente')] });

      await expect(authorize(scopes, { clientSecret: 'caducado' })).resolves.toEqual({
        outcome: 'invalid_client',
      });
    });
  });

  it('acepta cualquiera de los dos secretos durante una rotación', async () => {
    registry.addApplication('api-2', { secrets: [secret('viejo'), secret('nuevo')] });

    for (const clientSecret of ['viejo', 'nuevo']) {
      await expect(authorize(['api-1:servicio-2'], { clientSecret })).resolves.toMatchObject({
        outcome: 'authorized',
      });
    }
  });

  describe('rechaza los scopes', () => {
    it.each([
      ['no concedidos', ['api-1:servicio-3']],
      ['concedidos solo en parte', ['api-1:servicio-2', 'api-1:servicio-3']],
      ['inexistentes', ['api-1:servicio-9']],
      ['mal formados', ['api-1']],
      ['mal formados junto a uno válido', ['api-1:servicio-2', '*']],
      ['ausentes', []],
    ])('%s', async (_case, scopes) => {
      await expect(authorize(scopes)).resolves.toEqual({ outcome: 'invalid_scope' });
    });

    it('de varias aplicaciones, aunque todos estén concedidos', async () => {
      registry.addApplication('api-3');
      registry.addService('api-3', 'servicio-1');
      registry.addGrant('api-2', 'api-3:servicio-1');

      await expect(authorize(['api-1:servicio-2', 'api-3:servicio-1'])).resolves.toEqual({
        outcome: 'invalid_scope',
      });
    });

    it('de un servicio desactivado', async () => {
      registry.addService('api-1', 'servicio-2', 'DISABLED');

      await expect(authorize(['api-1:servicio-2'])).resolves.toEqual({ outcome: 'invalid_scope' });
    });

    it('de una aplicación desactivada', async () => {
      registry.addApplication('api-1', { status: 'DISABLED' });

      await expect(authorize(['api-1:servicio-2'])).resolves.toEqual({ outcome: 'invalid_scope' });
    });
  });
});
