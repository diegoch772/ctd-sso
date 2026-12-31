import type { RegistryErrorCode } from '../constants/registry-error-code.enum.ts';

/** Una regla del registro impide completar la operación. `code` identifica cuál. */
export class RegistryError extends Error {
  readonly code: RegistryErrorCode;

  constructor(code: RegistryErrorCode, message: string) {
    super(message);
    this.name = 'RegistryError';
    this.code = code;
  }
}

export function applicationNotFound(key: string): RegistryError {
  return new RegistryError('APPLICATION_NOT_FOUND', `No existe la aplicación ${key}`);
}

export function serviceNotFound(scope: string): RegistryError {
  return new RegistryError('SERVICE_NOT_FOUND', `No existe el servicio ${scope}`);
}

export function concurrentUpdate(): RegistryError {
  return new RegistryError(
    'CONCURRENT_UPDATE',
    'Otra operación modificó el registro al mismo tiempo: vuelve a intentarlo',
  );
}
