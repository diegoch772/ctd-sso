import { RegistryError } from './registry-error.ts';

const KEY_PATTERN = /^[a-z][a-z0-9-]{2,49}$/;

export function isValidKey(value: string): boolean {
  return KEY_PATTERN.test(value);
}

/**
 * Comprueba la clave de una aplicación o de un servicio. Es inmutable: forma parte de los scopes y
 * de la audiencia de los tokens.
 */
export function assertValidKey(value: string): void {
  if (!isValidKey(value)) {
    throw new RegistryError(
      'INVALID_KEY',
      'La clave debe tener de 3 a 50 caracteres, empezar por letra y usar solo minúsculas, dígitos y guiones',
    );
  }
}
