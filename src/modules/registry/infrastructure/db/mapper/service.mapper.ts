import type { Service } from '../../../domain/model/service.ts';
import type { ServiceEntity } from '../entity/service.entity.ts';

export function toServiceEntity({ scope, ...service }: Service): ServiceEntity {
  return { _id: scope, ...service };
}

export function toService({ _id, ...entity }: ServiceEntity): Service {
  return { scope: _id, ...entity };
}
