import { readFile } from 'node:fs/promises';
import { afterEach, describe, expect, it } from '@jest/globals';
import type { FastifyInstance } from 'fastify';
import { MongoClient } from 'mongodb';
import { openApiDocument } from '../../scripts/openapi-document.ts';
import { buildAdapters } from '../../src/routers/adapters.ts';
import { buildTestApp, signingKeys } from './http-fixture.ts';

const UUID = '5f0c6a2e-8d3b-4f61-9a57-2b7e4c1d9e08';
const UUID_PATTERN = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

let app: FastifyInstance;

afterEach(async () => {
  await app.close();
});

describe('salud', () => {
  const ok = (name: string) => ({ name, check: () => Promise.resolve() });

  it('live responde con el envelope y sin comprobar dependencias', async () => {
    app = await buildTestApp({
      checks: [{ name: 'mongodb', check: () => Promise.reject(new Error('caída')) }],
    });

    const response = await app.inject('/health/live');

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      appId: 'sso',
      servicio: 'health',
      secuencia: '01',
      status: 200,
      codigoApp: 'sso-health-01-200',
      mensaje: 'El proceso está vivo',
      fecha: expect.stringMatching(/^\d{4}-\d\d-\d\dT.*Z$/),
      codigoSeguimiento: response.headers['x-codigo-seguimiento'],
      data: { checks: [{ name: 'process', status: 'ok' }] },
      error: null,
    });
  });

  it('ready responde 200 si todo está disponible', async () => {
    app = await buildTestApp({ checks: [ok('mongodb'), ok('signing-keys')] });

    const response = await app.inject('/health/ready');

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      codigoApp: 'sso-health-02-200',
      data: {
        checks: [
          { name: 'mongodb', status: 'ok' },
          { name: 'signing-keys', status: 'ok' },
        ],
      },
      error: null,
    });
  });

  it('ready responde 503 si algo falla, sin revelar la causa', async () => {
    app = await buildTestApp({
      checks: [
        { name: 'mongodb', check: () => Promise.reject(new Error('mongodb.interno:27017')) },
        ok('signing-keys'),
      ],
    });

    const response = await app.inject('/health/ready');

    expect(response.statusCode).toBe(503);
    expect(response.json()).toMatchObject({
      codigoApp: 'sso-health-02-503',
      data: null,
      error: {
        checks: [
          { name: 'mongodb', status: 'failed' },
          { name: 'signing-keys', status: 'ok' },
        ],
      },
    });
    expect(response.body).not.toContain('mongodb.interno');
  });

  it('ready no se queda esperando a una dependencia que no contesta', async () => {
    app = await buildTestApp({
      checks: [{ name: 'mongodb', check: () => new Promise(() => undefined) }],
    });
    const start = Date.now();

    const response = await app.inject('/health/ready');

    expect(response.statusCode).toBe(503);
    expect(Date.now() - start).toBeLessThan(3000);
  });
});

describe('codigoSeguimiento', () => {
  const trackingIdFor = async (received?: string) => {
    app = await buildTestApp();
    const response = await app.inject({
      url: '/.well-known/jwks.json',
      headers: received === undefined ? {} : { 'x-codigo-seguimiento': received },
    });
    return response.headers['x-codigo-seguimiento'];
  };

  it('devuelve el recibido, también en los endpoints del protocolo', async () => {
    await expect(trackingIdFor(UUID)).resolves.toBe(UUID);
  });

  it('genera uno si falta', async () => {
    await expect(trackingIdFor()).resolves.toMatch(UUID_PATTERN);
  });

  it('descarta el que no es un UUID', async () => {
    await expect(trackingIdFor(`${UUID} texto inyectado`)).resolves.toMatch(UUID_PATTERN);
  });
});

describe('errores fuera de las rutas', () => {
  it('una ruta inexistente responde 404 con el envelope', async () => {
    app = await buildTestApp();

    const response = await app.inject({
      url: '/no-existe',
      headers: { 'x-codigo-seguimiento': UUID },
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({
      codigoApp: 'sso-http-00-404',
      codigoSeguimiento: UUID,
      data: null,
      error: { code: 'NOT_FOUND' },
    });
  });

  it('una URL mal formada responde 400 con el envelope', async () => {
    app = await buildTestApp();

    const response = await app.inject('/%zz');

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({
      codigoApp: 'sso-http-00-400',
      error: { code: 'INVALID_REQUEST' },
    });
  });

  it('un fallo inesperado responde 500 sin detalles', async () => {
    app = await buildTestApp();
    app.get('/rota', () => {
      throw new Error('detalle interno');
    });

    const response = await app.inject('/rota');

    expect(response.statusCode).toBe(500);
    expect(response.json()).toMatchObject({ error: { code: 'INTERNAL_ERROR' } });
    expect(response.body).not.toContain('detalle interno');
  });
});

it('api/openapi.yaml coincide con las rutas (si falla: npm run openapi)', async () => {
  app = await buildTestApp();

  expect(await readFile('api/openapi.yaml', 'utf8')).toBe(await openApiDocument());
});

it('los adaptadores de producción cubren todos los puertos', async () => {
  app = await buildTestApp();
  const adapters = buildAdapters(new MongoClient('mongodb://sin-usar').db(), signingKeys);

  expect(Object.values(adapters).every((adapter) => typeof adapter === 'object')).toBe(true);
  expect(adapters.signingKeys).toBe(signingKeys);
});
