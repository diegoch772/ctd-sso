import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from '@jest/globals';
import { SigningKeyFileAdapter } from '../../../../src/modules/token/infrastructure/adapter/signing-key-file.adapter.ts';
import { keyFile, privateJwk } from '../token-fixture.ts';

const K1 = privateJwk('k1');
const K2 = privateJwk('k2');

describe('SigningKeyFile', () => {
  it('activa la clave indicada y publica todas, sin su parte privada', () => {
    const store = SigningKeyFileAdapter.parse(keyFile('k2', K1, K2));

    expect(store.active.id).toBe('k2');
    expect(store.publicKeys()).toEqual([
      { id: 'k1', modulus: K1.n, exponent: 'AQAB' },
      { id: 'k2', modulus: K2.n, exponent: 'AQAB' },
    ]);
  });

  it('lee el archivo del disco', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'sso-'));
    try {
      const path = join(directory, 'keys.json');
      await writeFile(path, keyFile('k1', K1));
      expect((await SigningKeyFileAdapter.load(path)).active.id).toBe('k1');
      await expect(SigningKeyFileAdapter.load(join(directory, 'otro.json'))).rejects.toThrow(
        'ENOENT',
      );
    } finally {
      await rm(directory, { recursive: true });
    }
  });

  const publicOnly = { kty: K1.kty, alg: K1.alg, kid: K1.kid, n: K1.n, e: K1.e };
  it.each([
    ['no tiene el formato', '{}'],
    ['no tiene el formato', keyFile('k1')],
    ['no tiene el formato', keyFile('k1', publicOnly)],
    ['no tiene el formato', keyFile('k1', { ...K1, alg: 'HS256' })],
    ['mismo kid', keyFile('k1', K1, { ...K2, kid: 'k1' })],
    ['activeKid no corresponde', keyFile('k3', K1, K2)],
    ['no es una clave RSA válida', keyFile('k1', { ...K1, n: 'AA', d: 'AA' })],
    ['menos de 2048 bits', keyFile('k1', privateJwk('k1', 1024))],
  ])('rechaza un archivo: %s', (reason, content) => {
    expect(() => SigningKeyFileAdapter.parse(content)).toThrow(reason);
  });

  it('no cita el contenido cuando el JSON está mal formado', () => {
    expect(() => SigningKeyFileAdapter.parse('clave-privada')).toThrow(
      new Error('Archivo de claves de firma inválido: no es JSON válido'),
    );
  });
});
