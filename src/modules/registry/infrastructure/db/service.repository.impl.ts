import type { Collection, Db } from 'mongodb';
import type { Service } from '../../domain/model/service.ts';
import type { ServiceRepositoryPort } from '../../domain/port/service-repository.port.ts';
import type { ServiceEntity } from './entity/service.entity.ts';
import { toService, toServiceEntity } from './mapper/service.mapper.ts';
import { servicesOf } from './registry-collections.ts';
import { insertIfAbsent } from './registry-writes.ts';

export class ServiceRepositoryImpl implements ServiceRepositoryPort {
  readonly #collection: Collection<ServiceEntity>;

  constructor(db: Db) {
    this.#collection = servicesOf(db);
  }

  async findByScope(scope: string): Promise<Service | null> {
    const entity = await this.#collection.findOne({ _id: scope });
    return entity && toService(entity);
  }

  async findByScopes(scopes: readonly string[]): Promise<readonly Service[]> {
    const entities = await this.#collection.find({ _id: { $in: scopes } }).toArray();
    return entities.map(toService);
  }

  async listByApplication(applicationKey: string): Promise<readonly Service[]> {
    const entities = await this.#collection.find({ applicationKey }).sort({ _id: 1 }).toArray();
    return entities.map(toService);
  }

  insert(service: Service): Promise<boolean> {
    return insertIfAbsent(this.#collection, toServiceEntity(service));
  }

  async update(service: Service): Promise<boolean> {
    const { matchedCount } = await this.#collection.replaceOne(
      { _id: service.scope, version: service.version - 1 },
      toServiceEntity(service),
    );
    return matchedCount === 1;
  }
}
