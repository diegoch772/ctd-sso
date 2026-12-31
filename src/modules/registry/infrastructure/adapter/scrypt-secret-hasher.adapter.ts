import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import type { SecretHasherPort } from '../../domain/port/secret-hasher.port.ts';

interface Cost {
  readonly N: number;
  readonly r: number;
  readonly p: number;
}

/**
 * 16 MB de memoria por verificación. Es menos de lo recomendado para contraseñas humanas, pero los
 * secretos son 256 bits aleatorios: no se pueden adivinar por fuerza bruta.
 */
const COST: Cost = { N: 16_384, r: 8, p: 1 };
const SALT_BYTES = 16;
const HASH_BYTES = 32;

const DECOY_HASH = format(COST, Buffer.alloc(SALT_BYTES), Buffer.alloc(HASH_BYTES));

/**
 * Guarda los hashes como `scrypt$N$r$p$sal$hash`, para poder subir el coste sin invalidar los
 * viejos.
 */
export class ScryptSecretHasherAdapter implements SecretHasherPort {
  async hash(secret: string): Promise<string> {
    const salt = randomBytes(SALT_BYTES);
    return format(COST, salt, await derive(secret, salt, COST));
  }

  async verify(secret: string, hash: string): Promise<boolean> {
    const { cost, salt, expected } = parse(hash);
    return timingSafeEqual(await derive(secret, salt, cost), expected);
  }

  async verifyDecoy(secret: string): Promise<void> {
    await this.verify(secret, DECOY_HASH);
  }
}

function format({ N, r, p }: Cost, salt: Buffer, hash: Buffer): string {
  return ['scrypt', N, r, p, salt.toString('base64url'), hash.toString('base64url')].join('$');
}

function parse(stored: string): { cost: Cost; salt: Buffer; expected: Buffer } {
  const [algorithm, N, r, p, salt = '', hash = ''] = stored.split('$');
  const expected = Buffer.from(hash, 'base64url');
  if (algorithm !== 'scrypt' || expected.length !== HASH_BYTES) {
    throw new Error('El hash guardado de un secreto de cliente no tiene el formato esperado');
  }
  return {
    cost: { N: Number(N), r: Number(r), p: Number(p) },
    salt: Buffer.from(salt, 'base64url'),
    expected,
  };
}

function derive(secret: string, salt: Buffer, cost: Cost): Promise<Buffer> {
  // scrypt ocupa 128 * N * r bytes. El límite por defecto de Node impediría subir el coste.
  const options = { ...cost, maxmem: 256 * cost.N * cost.r };
  return new Promise((resolve, reject) => {
    scrypt(secret, salt, HASH_BYTES, options, (error, key) => {
      if (error) {
        reject(error);
      } else {
        resolve(key);
      }
    });
  });
}
