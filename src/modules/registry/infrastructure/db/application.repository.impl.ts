import type { Collection, Db } from 'mongodb';
import type { Application } from '../../domain/model/application.ts';
import type {
  ApplicationPage,
  ApplicationRepositoryPort,
} from '../../domain/port/application-repository.port.ts';
import type { ApplicationEntity } from './entity/application.entity.ts';
import { toApplication, toApplicationEntity } from './mapper/application.mapper.ts';
import { applicationsOf } from './registry-collections.ts';
import { insertIfAbsent } from './registry-writes.ts';

export class ApplicationRepositoryImpl implements ApplicationRepositoryPort {
  readonly #collection: Collection<ApplicationEntity>;

  constructor(db: Db) {
    this.#collection = applicationsOf(db);
  }

  async findByKey(key: string): Promise<Application | null> {
    const entity = await this.#collection.findOne({ _id: key });
    return entity && toApplication(entity);
  }

  async list({ offset, limit }: { offset: number; limit: number }): Promise<ApplicationPage> {
    const [entities, total] = await Promise.all([
      this.#collection.find().sort({ _id: 1 }).skip(offset).limit(limit).toArray(),
      this.#collection.countDocuments(),
    ]);
    return { items: entities.map(toApplication), total };
  }

  insert(application: Application): Promise<boolean> {
    return insertIfAbsent(this.#collection, toApplicationEntity(application));
  }

  async update(application: Application): Promise<boolean> {
    const { matchedCount } = await this.#collection.replaceOne(
      { _id: application.key, version: application.version - 1 },
      toApplicationEntity(application),
    );
    return matchedCount === 1;
  }
}
