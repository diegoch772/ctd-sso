import { describe, expect, it } from '@jest/globals';
import { GetJwksService } from '../../../../src/modules/token/application/usecases/get-jwks/get-jwks.service.ts';
import { IssueAccessTokenService } from '../../../../src/modules/token/application/usecases/issue-access-token/issue-access-token.service.ts';
import { VerifyAccessTokenService } from '../../../../src/modules/token/application/usecases/verify-access-token/verify-access-token.service.ts';
import type { AccessToken } from '../../../../src/modules/token/domain/model/access-token.ts';
import type { ClientAuthorization } from '../../../../src/modules/token/domain/port/client-authorizer.port.ts';
import { ISSUER, NOW, TOKEN } from '../token-fixture.ts';

describe('IssueAccessToken', () => {
  const signed: AccessToken[] = [];
  const issue = (authorization: ClientAuthorization, now = NOW) => {
    signed.length = 0;
    return new IssueAccessTokenService(
      { execute: () => Promise.resolve(authorization) },
      {
        sign: (token) => {
          signed.push(token);
          return Promise.resolve('firmado');
        },
      },
      { generate: () => 'token-1' },
      { now: () => now },
      { issuer: ISSUER, ttlSeconds: 300 },
    ).execute({ clientId: 'api-2', clientSecret: 'secreto', scopes: [] });
  };
  const authorized: ClientAuthorization = {
    outcome: 'authorized',
    clientKey: TOKEN.clientId,
    audience: TOKEN.audience,
    scopes: TOKEN.scopes,
  };

  it('firma un token con lo autorizado y la vida configurada', async () => {
    await expect(issue(authorized)).resolves.toEqual({
      outcome: 'issued',
      signedToken: 'firmado',
      expiresInSeconds: 300,
      token: TOKEN,
    });
    expect(signed).toEqual([TOKEN]);
  });

  it('trunca los instantes a segundos, como exige el protocolo', async () => {
    await issue(authorized, new Date(NOW.getTime() + 999));

    expect(signed).toEqual([TOKEN]);
  });

  it.each(['invalid_client', 'invalid_scope'] as const)(
    'no firma nada si la autorización responde %s',
    async (outcome) => {
      await expect(issue({ outcome })).resolves.toEqual({ outcome });
      expect(signed).toEqual([]);
    },
  );
});

describe('VerifyAccessToken', () => {
  const verify = (verified: AccessToken | null, requiredScope: string) =>
    new VerifyAccessTokenService(
      { verify: () => Promise.resolve(verified) },
      { issuer: ISSUER, audience: 'api-1' },
    ).execute({ signedToken: 'firmado', requiredScope });

  it('acepta un token válido con el scope exigido', async () => {
    await expect(verify(TOKEN, 'api-1:servicio-2')).resolves.toEqual({
      outcome: 'valid',
      token: TOKEN,
    });
  });

  it('distingue un token inválido de uno sin permiso', async () => {
    await expect(verify(null, 'api-1:servicio-2')).resolves.toEqual({ outcome: 'invalid_token' });
    await expect(verify(TOKEN, 'api-1:servicio-3')).resolves.toEqual({
      outcome: 'insufficient_scope',
    });
  });

  it('exige el scope completo, no un prefijo', async () => {
    await expect(verify(TOKEN, 'api-1:servicio')).resolves.toEqual({
      outcome: 'insufficient_scope',
    });
  });
});

it('GetJwks devuelve las claves públicas del almacén', () => {
  const keys = [{ id: '2026-12', modulus: 'n', exponent: 'AQAB' }];

  expect(new GetJwksService({ publicKeys: () => keys }).execute()).toEqual(keys);
});
