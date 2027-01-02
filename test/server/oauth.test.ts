import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import type { FastifyInstance } from 'fastify';
import { createLocalJWKSet, jwtVerify, type JSONWebKeySet } from 'jose';
import { NOW } from '../modules/registry/registry-fixture.ts';
import { ISSUER } from '../modules/token/token-fixture.ts';
import { buildTestApp, exampleRegistry } from './http-fixture.ts';

let app: FastifyInstance;

beforeEach(async () => {
  app = await buildTestApp();
});

afterEach(async () => {
  await app.close();
});

const basic = (id: string, secret: string) =>
  `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`;

const requestToken = ({
  authorization = basic('api-2', 'vigente'),
  payload = 'grant_type=client_credentials&scope=api-1:servicio-2+api-1:servicio-4',
  contentType = 'application/x-www-form-urlencoded',
  headers = {},
}: {
  authorization?: string | undefined;
  payload?: string;
  contentType?: string;
  headers?: Record<string, string>;
} = {}) =>
  app.inject({
    method: 'POST',
    url: '/oauth/token',
    headers: { authorization, 'content-type': contentType, ...headers },
    payload,
  });

describe('POST /oauth/token', () => {
  it('emite un token que se valida con el JWKS publicado', async () => {
    const response = await requestToken();
    const body = response.json<{ access_token: string }>();

    expect(response.statusCode).toBe(200);
    expect(body).toEqual({
      access_token: expect.any(String),
      token_type: 'Bearer',
      expires_in: 300,
      scope: 'api-1:servicio-2 api-1:servicio-4',
    });
    expect(response.headers).toMatchObject({ 'cache-control': 'no-store', pragma: 'no-cache' });

    const jwks = (await app.inject('/.well-known/jwks.json')).json<JSONWebKeySet>();
    await expect(
      jwtVerify(body.access_token, createLocalJWKSet(jwks), {
        algorithms: ['RS256'],
        typ: 'at+jwt',
        issuer: ISSUER,
        audience: 'api-1',
        currentDate: NOW,
      }),
    ).resolves.toMatchObject({ payload: { client_id: 'api-2' } });
  });

  it.each([
    ['sin scope', { payload: 'grant_type=client_credentials' }],
    ['con scope vacío', { payload: 'grant_type=client_credentials&scope=' }],
    ['sin grant_type', { payload: 'scope=api-1:servicio-2' }],
    [
      'con un parámetro repetido',
      { payload: 'grant_type=client_credentials&scope=api-1:servicio-2&scope=api-1:servicio-4' },
    ],
    ['sin cuerpo', { payload: '' }],
    [
      'en JSON',
      {
        contentType: 'application/json',
        payload: '{"grant_type":"client_credentials","scope":"api-1:servicio-2"}',
      },
    ],
    [
      'demasiado grande',
      { payload: `grant_type=client_credentials&scope=api-1:servicio-2&x=${'x'.repeat(9000)}` },
    ],
  ])('responde invalid_request a una petición %s', async (_case, request) => {
    const response = await requestToken(request);

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ error: 'invalid_request' });
  });

  it('solo admite client_credentials', async () => {
    const response = await requestToken({ payload: 'grant_type=password&scope=api-1:servicio-2' });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ error: 'unsupported_grant_type' });
  });

  it.each([
    ['ausentes', ''],
    ['de otro esquema', 'Bearer abc'],
    ['que no son base64', 'Basic ???'],
    ['sin separador', `Basic ${Buffer.from('api-2').toString('base64')}`],
    ['mal codificadas', basic('api-2', '%zz')],
    ['de un cliente desconocido', basic('api-9', 'vigente')],
    ['con otro secreto', basic('api-2', 'otro')],
  ])('responde invalid_client a credenciales %s', async (_case, authorization) => {
    const response = await requestToken({ authorization });

    expect(response.statusCode).toBe(401);
    expect(response.headers['www-authenticate']).toBe('Basic realm="sso"');
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.json()).toMatchObject({ error: 'invalid_client' });
  });

  it('decodifica las credenciales como formulario, según RFC 6749', async () => {
    const response = await requestToken({ authorization: basic('api%2D2', 'vigente') });

    expect(response.statusCode).toBe(200);
  });

  it('da la misma respuesta a un scope inexistente y a uno no concedido', async () => {
    const [missing, notGranted] = await Promise.all(
      ['api-1:servicio-9', 'api-1:servicio-3'].map((scope) =>
        requestToken({ payload: `grant_type=client_credentials&scope=${scope}` }),
      ),
    );

    expect(missing?.statusCode).toBe(400);
    expect(missing?.json()).toMatchObject({ error: 'invalid_scope' });
    expect(notGranted?.json()).toEqual(missing?.json());
  });

  it('usa en las descripciones solo los caracteres que permite RFC 6749', async () => {
    const responses = await Promise.all([
      requestToken({ payload: 'grant_type=client_credentials' }),
      requestToken({ payload: 'grant_type=password&scope=a' }),
      requestToken({ authorization: '' }),
      requestToken({ payload: 'grant_type=client_credentials&scope=a' }),
    ]);

    for (const response of responses) {
      expect(response.json<{ error_description: string }>().error_description).toMatch(
        /^[\x20-\x21\x23-\x5B\x5D-\x7E]+$/,
      );
    }
  });

  it('un fallo interno responde server_error sin detalles', async () => {
    const registry = exampleRegistry();
    registry.applications.findByKey = () => Promise.reject(new Error('mongodb.interno:27017'));
    await app.close();
    app = await buildTestApp({ registry });

    const response = await requestToken();

    expect(response.statusCode).toBe(500);
    expect(response.json()).toMatchObject({ error: 'server_error' });
    expect(response.body).not.toContain('mongodb.interno');
  });
});

describe('límite de peticiones', () => {
  it('responde 429 al superarlo, sin afectar al JWKS', async () => {
    await app.close();
    app = await buildTestApp({ environment: { SSO_TOKEN_RATE_LIMIT: '2' } });

    const statuses = [];
    for (let request = 0; request < 3; request += 1) {
      statuses.push((await requestToken()).statusCode);
    }
    const limited = await requestToken();

    expect(statuses).toEqual([200, 200, 429]);
    expect(limited.json()).toMatchObject({ error: 'too_many_requests' });
    expect(limited.headers['retry-after']).toBeDefined();
    expect((await app.inject('/.well-known/jwks.json')).statusCode).toBe(200);
  });

  const fromClients = async (trustedProxies: string) => {
    await app.close();
    app = await buildTestApp({
      environment: { SSO_TOKEN_RATE_LIMIT: '1', SSO_TRUSTED_PROXIES: trustedProxies },
    });
    const first = await requestToken({ headers: { 'x-forwarded-for': '10.0.0.1' } });
    const second = await requestToken({ headers: { 'x-forwarded-for': '10.0.0.2' } });
    return [first.statusCode, second.statusCode];
  };

  it('cuenta por cliente real si la petición llega de un proxy de confianza', async () => {
    await expect(fromClients('127.0.0.1, 192.168.0.0/16')).resolves.toEqual([200, 200]);
  });

  it('ignora X-Forwarded-For si no: falsearlo no sirve para esquivar el límite', async () => {
    await expect(fromClients('')).resolves.toEqual([200, 429]);
  });
});

describe('metadatos', () => {
  it('publica solo la parte pública de las claves', async () => {
    const response = await app.inject('/.well-known/jwks.json');

    expect(response.json()).toEqual({
      keys: [
        {
          kty: 'RSA',
          use: 'sig',
          alg: 'RS256',
          kid: 'k1',
          n: expect.any(String),
          e: 'AQAB',
        },
      ],
    });
  });

  it('describe el servidor según RFC 8414', async () => {
    const response = await app.inject('/.well-known/oauth-authorization-server');

    expect(response.json()).toEqual({
      issuer: ISSUER,
      token_endpoint: `${ISSUER}/oauth/token`,
      jwks_uri: `${ISSUER}/.well-known/jwks.json`,
      grant_types_supported: ['client_credentials'],
      response_types_supported: [],
      token_endpoint_auth_methods_supported: ['client_secret_basic'],
    });
  });
});
