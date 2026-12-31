import type { ClockPort } from '../../../src/modules/common/domain/port/clock.port.ts';
import type { IdGeneratorPort } from '../../../src/modules/common/domain/port/id-generator.port.ts';
import type { RandomGeneratorPort } from '../../../src/modules/common/domain/port/random-generator.port.ts';
import type { RegistryStatus } from '../../../src/modules/registry/domain/constants/registry-status.enum.ts';
import {
  newApplication,
  type Application,
} from '../../../src/modules/registry/domain/model/application.ts';
import type { ClientSecret } from '../../../src/modules/registry/domain/model/client-secret.ts';
import type { Grant } from '../../../src/modules/registry/domain/model/grant.ts';
import { newService, type Service } from '../../../src/modules/registry/domain/model/service.ts';
import type { ApplicationRepositoryPort } from '../../../src/modules/registry/domain/port/application-repository.port.ts';
import type { GrantRepositoryPort } from '../../../src/modules/registry/domain/port/grant-repository.port.ts';
import type { SecretHasherPort } from '../../../src/modules/registry/domain/port/secret-hasher.port.ts';
import type { ServiceRepositoryPort } from '../../../src/modules/registry/domain/port/service-repository.port.ts';

export const NOW = new Date('2026-12-31T12:00:00.000Z');
export const EARLIER = new Date('2026-12-01T12:00:00.000Z');
export const LATER = new Date('2027-01-31T12:00:00.000Z');

export class InMemoryApplications implements ApplicationRepositoryPort {
  readonly stored = new Map<string, Application>();

  findByKey(key: string) {
    return Promise.resolve(this.stored.get(key) ?? null);
  }

  list({ offset, limit }: { offset: number; limit: number }) {
    const all = [...this.stored.values()].sort(by('key'));
    return Promise.resolve({ items: all.slice(offset, offset + limit), total: all.length });
  }

  insert(application: Application) {
    return Promise.resolve(insertInto(this.stored, application.key, application));
  }

  update(application: Application) {
    return Promise.resolve(replaceIn(this.stored, application.key, application));
  }
}

export class InMemoryServices implements ServiceRepositoryPort {
  readonly stored = new Map<string, Service>();

  findByScope(scope: string) {
    return Promise.resolve(this.stored.get(scope) ?? null);
  }

  findByScopes(scopes: readonly string[]) {
    return Promise.resolve([...this.stored.values()].filter(({ scope }) => scopes.includes(scope)));
  }

  listByApplication(applicationKey: string) {
    return Promise.resolve(
      [...this.stored.values()]
        .filter((service) => service.applicationKey === applicationKey)
        .sort(by('scope')),
    );
  }

  insert(service: Service) {
    return Promise.resolve(insertInto(this.stored, service.scope, service));
  }

  update(service: Service) {
    return Promise.resolve(replaceIn(this.stored, service.scope, service));
  }
}

export class InMemoryGrants implements GrantRepositoryPort {
  readonly stored = new Map<string, Grant>();

  findByClientAndScopes(clientKey: string, scopes: readonly string[]) {
    return Promise.resolve(
      this.#all().filter((grant) => grant.clientKey === clientKey && scopes.includes(grant.scope)),
    );
  }

  listByClient(clientKey: string) {
    return Promise.resolve(
      this.#all()
        .filter((grant) => grant.clientKey === clientKey)
        .sort(by('scope')),
    );
  }

  listByScope(scope: string) {
    return Promise.resolve(
      this.#all()
        .filter((grant) => grant.scope === scope)
        .sort(by('clientKey')),
    );
  }

  insert(grant: Grant) {
    return Promise.resolve(insertInto(this.stored, `${grant.clientKey} ${grant.scope}`, grant));
  }

  delete(clientKey: string, scope: string) {
    return Promise.resolve(this.stored.delete(`${clientKey} ${scope}`));
  }

  #all() {
    return [...this.stored.values()];
  }
}

/** El hash es el secreto con un prefijo, y cuenta las verificaciones de señuelo. */
export class FakeSecretHasher implements SecretHasherPort {
  decoys = 0;

  hash(secret: string) {
    return Promise.resolve(`hashed:${secret}`);
  }

  verify(secret: string, hash: string) {
    return Promise.resolve(hash === `hashed:${secret}`);
  }

  verifyDecoy() {
    this.decoys += 1;
    return Promise.resolve();
  }
}

export class SequentialIds implements IdGeneratorPort {
  #next = 1;

  generate() {
    return `id-${String(this.#next++)}`;
  }
}

/** Registro en memoria con los demás puertos fijados, para construir cualquier caso de uso. */
export class RegistryFixture {
  readonly applications = new InMemoryApplications();
  readonly services = new InMemoryServices();
  readonly grants = new InMemoryGrants();
  readonly hasher = new FakeSecretHasher();
  readonly ids = new SequentialIds();
  readonly clock: ClockPort = { now: () => NOW };
  readonly random: RandomGeneratorPort = {
    base64url: (byteLength) => `random-${String(byteLength)}`,
  };

  addApplication(key: string, overrides: Partial<Application> = {}): Application {
    const application = {
      ...newApplication({ key, name: key, description: '' }, EARLIER),
      ...overrides,
    };
    this.applications.stored.set(key, application);
    return application;
  }

  addService(
    applicationKey: string,
    serviceKey: string,
    status: RegistryStatus = 'ACTIVE',
  ): Service {
    const service = {
      ...newService({ applicationKey, serviceKey, description: '' }, EARLIER),
      status,
    };
    this.services.stored.set(service.scope, service);
    return service;
  }

  addGrant(clientKey: string, scope: string): void {
    this.grants.stored.set(`${clientKey} ${scope}`, {
      id: `${clientKey}-${scope}`,
      clientKey,
      scope,
      createdAt: EARLIER,
    });
  }
}

export function secret(id: string, expiresAt: Date | null = null): ClientSecret {
  return { id, hash: `hashed:${id}`, createdAt: EARLIER, expiresAt };
}

function by<K extends string>(field: K) {
  return (a: Record<K, string>, b: Record<K, string>) => (a[field] < b[field] ? -1 : 1);
}

function insertInto<T>(map: Map<string, T>, key: string, value: T): boolean {
  if (map.has(key)) {
    return false;
  }
  map.set(key, value);
  return true;
}

function replaceIn<T extends { version: number }>(
  map: Map<string, T>,
  key: string,
  value: T,
): boolean {
  if (map.get(key)?.version !== value.version - 1) {
    return false;
  }
  map.set(key, value);
  return true;
}
