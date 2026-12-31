import { scryptSync } from 'node:crypto';
import { describe, expect, it } from '@jest/globals';
import { ScryptSecretHasherAdapter } from '../../../../src/modules/registry/infrastructure/adapter/scrypt-secret-hasher.adapter.ts';

const hasher = new ScryptSecretHasherAdapter();

describe('ScryptSecretHasher', () => {
  it('verifica el secreto correcto y rechaza cualquier otro', async () => {
    const hash = await hasher.hash('secreto');

    await expect(hasher.verify('secreto', hash)).resolves.toBe(true);
    await expect(hasher.verify('Secreto', hash)).resolves.toBe(false);
    await expect(hasher.verify('', hash)).resolves.toBe(false);
  });

  it('usa una sal distinta cada vez y guarda los parámetros, no el secreto', async () => {
    const hash = await hasher.hash('secreto');

    expect(hash).toMatch(/^scrypt\$16384\$8\$1\$[\w-]{22}\$[\w-]{43}$/);
    await expect(hasher.hash('secreto')).resolves.not.toBe(hash);
  });

  it('verifica hashes guardados con otro coste', async () => {
    const salt = Buffer.alloc(16, 1);
    const key = scryptSync('secreto', salt, 32, { N: 1024, r: 8, p: 1 });
    const hash = `scrypt$1024$8$1$${salt.toString('base64url')}$${key.toString('base64url')}`;

    await expect(hasher.verify('secreto', hash)).resolves.toBe(true);
  });

  it.each(['', 'bcrypt$1$2$3$c2Fs$aGFzaA', 'scrypt$16384$8$1$c2Fs$'])(
    'falla con un hash guardado corrupto (%s), sin citarlo',
    async (hash) => {
      await expect(hasher.verify('secreto', hash)).rejects.toThrow(
        'El hash guardado de un secreto de cliente no tiene el formato esperado',
      );
    },
  );

  it('falla si los parámetros guardados no son válidos', async () => {
    const hash = (await hasher.hash('secreto')).replace('$16384$', '$1000$');

    await expect(hasher.verify('secreto', hash)).rejects.toThrow();
  });

  it('la verificación de señuelo termina sin error', async () => {
    await expect(hasher.verifyDecoy('secreto')).resolves.toBeUndefined();
  });
});
