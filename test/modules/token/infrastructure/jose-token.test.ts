import { createHmac, createPublicKey } from 'node:crypto';
import { describe, expect, it } from '@jest/globals';
import { decodeProtectedHeader, decodeJwt, SignJWT, type JWTPayload } from 'jose';
import { JoseTokenSignerAdapter } from '../../../../src/modules/token/infrastructure/adapter/jose-token-signer.adapter.ts';
import { JoseTokenVerifierAdapter } from '../../../../src/modules/token/infrastructure/adapter/jose-token-verifier.adapter.ts';
import { SigningKeyFileAdapter } from '../../../../src/modules/token/infrastructure/adapter/signing-key-file.adapter.ts';
import { ISSUER, keyFile, NOW, privateJwk, TOKEN } from '../token-fixture.ts';

const K1 = privateJwk('k1');
const K2 = privateJwk('k2');
const keys = SigningKeyFileAdapter.parse(keyFile('k1', K1));
const signer = new JoseTokenSignerAdapter(keys.active);
const API_1 = { issuer: ISSUER, audience: 'api-1' };

const verify = (token: string, { store = keys, now = NOW, expected = API_1 } = {}) =>
  new JoseTokenVerifierAdapter(store, { now: () => now }).verify(token, expected);

const secondsAfterExpiry = (seconds: number) =>
  new Date(TOKEN.expiresAt.getTime() + seconds * 1000);

describe('firma', () => {
  it('produce un JWT con el perfil de RFC 9068', async () => {
    const token = await signer.sign(TOKEN);

    expect(decodeProtectedHeader(token)).toEqual({ alg: 'RS256', typ: 'at+jwt', kid: 'k1' });
    expect(decodeJwt(token)).toEqual({
      iss: ISSUER,
      sub: 'api-2',
      client_id: 'api-2',
      aud: 'api-1',
      scope: 'api-1:servicio-2 api-1:servicio-4',
      iat: NOW.getTime() / 1000,
      exp: NOW.getTime() / 1000 + 300,
      jti: 'token-1',
    });
  });
});

describe('verificación', () => {
  it('recupera el contenido de un token propio', async () => {
    await expect(verify(await signer.sign(TOKEN))).resolves.toEqual(TOKEN);
  });

  it('tolera 30 segundos de desfase de reloj, no más', async () => {
    const token = await signer.sign(TOKEN);

    await expect(verify(token, { now: secondsAfterExpiry(29) })).resolves.toEqual(TOKEN);
    await expect(verify(token, { now: secondsAfterExpiry(31) })).resolves.toBeNull();
  });

  it('rechaza un token para otra audiencia o de otro emisor', async () => {
    const token = await signer.sign(TOKEN);

    await expect(verify(token, { expected: { ...API_1, audience: 'api-3' } })).resolves.toBeNull();
    await expect(
      verify(token, { expected: { ...API_1, issuer: 'https://otro.example.com' } }),
    ).resolves.toBeNull();
  });

  it('rechaza un payload modificado, por ejemplo para añadirse un scope', async () => {
    const [header, payload = '', signature] = (await signer.sign(TOKEN)).split('.');
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString()) as JWTPayload;
    const forged = encode({ ...claims, scope: 'api-1:servicio-3' });

    await expect(verify([header, forged, signature].join('.'))).resolves.toBeNull();
  });

  it('rechaza un token sin firma (alg: none)', async () => {
    const payload = encode(decodeJwt(await signer.sign(TOKEN)));

    await expect(
      verify(`${encode({ alg: 'none', typ: 'at+jwt', kid: 'k1' })}.${payload}.`),
    ).resolves.toBeNull();
  });

  it('rechaza un HMAC firmado con la clave pública (algorithm confusion)', async () => {
    const publicPem = createPublicKey(keys.active.privateKey).export({
      format: 'pem',
      type: 'spki',
    });
    const payload = encode(decodeJwt(await signer.sign(TOKEN)));
    const content = `${encode({ alg: 'HS256', typ: 'at+jwt', kid: 'k1' })}.${payload}`;
    const signature = createHmac('sha256', publicPem).update(content).digest('base64url');

    await expect(verify(`${content}.${signature}`)).resolves.toBeNull();
  });

  it('rechaza otro tipo de JWT firmado con la misma clave', async () => {
    const idToken = await new SignJWT(decodeJwt(await signer.sign(TOKEN)))
      .setProtectedHeader({ alg: 'RS256', typ: 'JWT', kid: 'k1' })
      .sign(keys.active.privateKey);

    await expect(verify(idToken)).resolves.toBeNull();
  });

  it.each(['client_id', 'scope', 'jti', 'iat', 'exp'])('rechaza un token sin %s', async (claim) => {
    const claims = decodeJwt(await signer.sign(TOKEN));
    const incomplete = await new SignJWT({ ...claims, [claim]: undefined })
      .setProtectedHeader({ alg: 'RS256', typ: 'at+jwt', kid: 'k1' })
      .sign(keys.active.privateKey);

    await expect(verify(incomplete)).resolves.toBeNull();
  });

  it.each(['', 'no-es-un-jwt', 'a.b.c'])('rechaza "%s"', async (token) => {
    await expect(verify(token)).resolves.toBeNull();
  });

  it('no confunde un fallo interno con un token inválido', async () => {
    const verifier = new JoseTokenVerifierAdapter(keys, {
      now: () => {
        throw new RangeError('reloj averiado');
      },
    });

    await expect(verifier.verify(await signer.sign(TOKEN), API_1)).rejects.toThrow(RangeError);
  });
});

describe('rotación de claves', () => {
  it('acepta los tokens de la clave anterior mientras siga publicada, y los rechaza después', async () => {
    const signedWithK1 = await signer.sign(TOKEN);
    const rotating = SigningKeyFileAdapter.parse(keyFile('k2', K1, K2));
    const rotated = SigningKeyFileAdapter.parse(keyFile('k2', K2));
    const signedWithK2 = await new JoseTokenSignerAdapter(rotating.active).sign(TOKEN);

    await expect(verify(signedWithK1, { store: rotating })).resolves.toEqual(TOKEN);
    await expect(verify(signedWithK2, { store: rotating })).resolves.toEqual(TOKEN);
    await expect(verify(signedWithK1, { store: rotated })).resolves.toBeNull();
    await expect(verify(signedWithK2, { store: rotated })).resolves.toEqual(TOKEN);
  });
});

function encode(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}
