import type { Collection, Db } from 'mongodb';
import type { Grant } from '../../domain/model/grant.ts';
import type { GrantRepositoryPort } from '../../domain/port/grant-repository.port.ts';
import type { GrantEntity } from './entity/grant.entity.ts';
import { toGrant, toGrantEntity } from './mapper/grant.mapper.ts';
import { grantsOf } from './registry-collections.ts';
import { insertIfAbsent } from './registry-writes.ts';

export class GrantRepositoryImpl implements GrantRepositoryPort {
  readonly #collection: Collection<GrantEntity>;

  constructor(db: Db) {
    this.#collection = grantsOf(db);
  }

  async findByClientAndScopes(
    clientKey: string,
    scopes: readonly string[],
  ): Promise<readonly Grant[]> {
    const entities = await this.#collection.find({ clientKey, scope: { $in: scopes } }).toArray();
    return entities.map(toGrant);
  }

  async listByClient(clientKey: string): Promise<readonly Grant[]> {
    const entities = await this.#collection.find({ clientKey }).sort({ scope: 1 }).toArray();
    return entities.map(toGrant);
  }

  async listByScope(scope: string): Promise<readonly Grant[]> {
    const entities = await this.#collection.find({ scope }).sort({ clientKey: 1 }).toArray();
    return entities.map(toGrant);
  }

  insert(grant: Grant): Promise<boolean> {
    return insertIfAbsent(this.#collection, toGrantEntity(grant));
  }

  async delete(clientKey: string, scope: string): Promise<boolean> {
    const { deletedCount } = await this.#collection.deleteOne({ clientKey, scope });
    return deletedCount === 1;
  }
}
