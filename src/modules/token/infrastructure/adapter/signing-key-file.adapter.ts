import { createPrivateKey, createPublicKey, type KeyObject } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Type, type Static } from 'typebox';
import { Value } from 'typebox/value';
import type { PublicSigningKey } from '../../domain/model/public-signing-key.ts';
import type { SigningKeyStorePort } from '../../domain/port/signing-key-store.port.ts';
import { SIGNING_ALGORITHM } from './jwt-profile.ts';

const MIN_MODULUS_BITS = 2048;

const Base64Url = Type.String({ pattern: '^[A-Za-z0-9_-]+$' });

const SigningKeyFileSchema = Type.Object({
  activeKid: Type.String({ minLength: 1 }),
  keys: Type.Array(
    Type.Object({
      kty: Type.Literal('RSA'),
      alg: Type.Literal(SIGNING_ALGORITHM),
      kid: Type.String({ minLength: 1 }),
      n: Base64Url,
      e: Base64Url,
      d: Base64Url,
      p: Base64Url,
      q: Base64Url,
      dp: Base64Url,
      dq: Base64Url,
      qi: Base64Url,
    }),
    { minItems: 1 },
  ),
});

type PrivateJwk = Static<typeof SigningKeyFileSchema>['keys'][number];

export interface ActiveSigningKey {
  readonly id: string;
  readonly privateKey: KeyObject;
}

/**
 * Claves de firma leídas de un archivo al arrancar. Firma la activa y se publican todas, para que
 * los tokens firmados con la anterior sigan siendo válidos durante una rotación.
 *
 * Ningún error incluye contenido del archivo: son claves privadas.
 */
export class SigningKeyFileAdapter implements SigningKeyStorePort {
  readonly active: ActiveSigningKey;
  readonly #publicKeys: readonly PublicSigningKey[];

  private constructor(active: ActiveSigningKey, publicKeys: readonly PublicSigningKey[]) {
    this.active = active;
    this.#publicKeys = publicKeys;
  }

  static async load(path: string): Promise<SigningKeyFileAdapter> {
    return SigningKeyFileAdapter.parse(await readFile(path, 'utf8'));
  }

  static parse(content: string): SigningKeyFileAdapter {
    const file = parseJson(content);
    if (!Value.Check(SigningKeyFileSchema, file)) {
      throw invalidFile('no tiene el formato { activeKid, keys: [claves privadas RSA] }');
    }
    if (new Set(file.keys.map(({ kid }) => kid)).size !== file.keys.length) {
      throw invalidFile('hay varias claves con el mismo kid');
    }

    const keys = file.keys.map((jwk) => ({ id: jwk.kid, privateKey: importKey(jwk) }));
    const active = keys.find(({ id }) => id === file.activeKid);
    if (active === undefined) {
      throw invalidFile('activeKid no corresponde a ninguna clave');
    }
    return new SigningKeyFileAdapter(active, keys.map(toPublicKey));
  }

  publicKeys(): readonly PublicSigningKey[] {
    return this.#publicKeys;
  }
}

function parseJson(content: string): unknown {
  try {
    return JSON.parse(content);
  } catch {
    // El mensaje de JSON.parse cita un fragmento del texto, que aquí sería parte de una clave.
    throw invalidFile('no es JSON válido');
  }
}

function importKey(jwk: PrivateJwk): KeyObject {
  let key: KeyObject;
  try {
    key = createPrivateKey({ key: jwk, format: 'jwk' });
  } catch {
    throw invalidFile(`la clave ${jwk.kid} no es una clave RSA válida`);
  }
  if ((key.asymmetricKeyDetails?.modulusLength ?? 0) < MIN_MODULUS_BITS) {
    throw invalidFile(`la clave ${jwk.kid} tiene menos de ${String(MIN_MODULUS_BITS)} bits`);
  }
  return key;
}

function toPublicKey({ id, privateKey }: ActiveSigningKey): PublicSigningKey {
  const { n = '', e = '' } = createPublicKey(privateKey).export({ format: 'jwk' });
  return { id, modulus: n, exponent: e };
}

function invalidFile(reason: string): Error {
  return new Error(`Archivo de claves de firma inválido: ${reason}`);
}
