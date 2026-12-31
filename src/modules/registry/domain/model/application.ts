import type { RegistryStatus } from '../constants/registry-status.enum.ts';
import { SYSTEM_APPLICATION_KEY } from '../constants/system-application.ts';
import { isActiveSecret, type ClientSecret } from './client-secret.ts';
import { assertValidKey } from './key.ts';
import { RegistryError } from './registry-error.ts';

/** Dos secretos permiten rotar sin cortes: se crea el nuevo, se despliega y se revoca el viejo. */
export const MAX_ACTIVE_SECRETS = 2;

/**
 * Aplicación del grupo. Actúa como cliente si tiene secretos y concesiones, y como servidor de
 * recursos si expone servicios; puede ser ambas cosas.
 */
export interface Application {
  readonly key: string;
  readonly name: string;
  readonly description: string;
  readonly status: RegistryStatus;
  readonly secrets: readonly ClientSecret[];
  readonly createdAt: Date;
  readonly updatedAt: Date;
  /** Sube con cada cambio, para detectar escrituras concurrentes al guardar. */
  readonly version: number;
}

/** Aplicación tal como puede salir del módulo: sin los hashes de sus secretos. */
export interface ApplicationSummary extends Omit<Application, 'secrets'> {
  readonly secrets: readonly Omit<ClientSecret, 'hash'>[];
}

export interface ApplicationChanges {
  readonly name?: string | undefined;
  readonly description?: string | undefined;
  readonly status?: RegistryStatus | undefined;
}

export function newApplication(
  data: Pick<Application, 'key' | 'name' | 'description'>,
  now: Date,
): Application {
  assertValidKey(data.key);
  return {
    key: data.key,
    name: data.name,
    description: data.description,
    status: 'ACTIVE',
    secrets: [],
    createdAt: now,
    updatedAt: now,
    version: 1,
  };
}

export function changeApplication(
  application: Application,
  changes: ApplicationChanges,
  now: Date,
): Application {
  if (changes.status === 'DISABLED') {
    assertNotSystemApplication(application.key);
  }
  return {
    ...application,
    name: changes.name ?? application.name,
    description: changes.description ?? application.description,
    status: changes.status ?? application.status,
    updatedAt: now,
    version: application.version + 1,
  };
}

/** Desactivar el SSO o sus servicios dejaría a todos sin acceso a la administración. */
export function assertNotSystemApplication(applicationKey: string): void {
  if (applicationKey === SYSTEM_APPLICATION_KEY) {
    throw new RegistryError(
      'SYSTEM_APPLICATION_PROTECTED',
      'La aplicación del SSO y sus servicios no se pueden desactivar',
    );
  }
}

export function activeSecrets(application: Application, now: Date): readonly ClientSecret[] {
  return application.secrets.filter((secret) => isActiveSecret(secret, now));
}

/** Añade un secreto y descarta los caducados, que ya no autentican a nadie. */
export function addSecret(application: Application, secret: ClientSecret, now: Date): Application {
  if (!isActiveSecret(secret, now)) {
    throw new RegistryError(
      'SECRET_EXPIRATION_NOT_IN_FUTURE',
      'La caducidad del secreto debe ser una fecha futura',
    );
  }
  const current = activeSecrets(application, now);
  if (current.length >= MAX_ACTIVE_SECRETS) {
    throw new RegistryError(
      'SECRET_LIMIT_REACHED',
      `La aplicación ya tiene ${String(MAX_ACTIVE_SECRETS)} secretos activos: revoca uno antes de crear otro`,
    );
  }
  return {
    ...application,
    secrets: [...current, secret],
    updatedAt: now,
    version: application.version + 1,
  };
}

export function removeSecret(application: Application, secretId: string, now: Date): Application {
  const secrets = application.secrets.filter(({ id }) => id !== secretId);
  if (secrets.length === application.secrets.length) {
    throw new RegistryError('SECRET_NOT_FOUND', 'La aplicación no tiene ese secreto');
  }
  return { ...application, secrets, updatedAt: now, version: application.version + 1 };
}

export function summarizeApplication(application: Application): ApplicationSummary {
  return {
    ...application,
    secrets: application.secrets.map(({ id, createdAt, expiresAt }) => ({
      id,
      createdAt,
      expiresAt,
    })),
  };
}
