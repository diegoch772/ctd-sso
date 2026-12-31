import type { Application } from '../../../domain/model/application.ts';
import type { ApplicationEntity } from '../entity/application.entity.ts';

export function toApplicationEntity(application: Application): ApplicationEntity {
  return {
    _id: application.key,
    name: application.name,
    description: application.description,
    status: application.status,
    secrets: application.secrets.map(({ id, hash, createdAt, expiresAt }) => ({
      id,
      hash,
      createdAt,
      expiresAt,
    })),
    createdAt: application.createdAt,
    updatedAt: application.updatedAt,
    version: application.version,
  };
}

export function toApplication({ _id, ...entity }: ApplicationEntity): Application {
  return { key: _id, ...entity };
}
