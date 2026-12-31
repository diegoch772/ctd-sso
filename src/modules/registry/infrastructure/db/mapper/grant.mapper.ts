import type { Grant } from '../../../domain/model/grant.ts';
import type { GrantEntity } from '../entity/grant.entity.ts';

export function toGrantEntity({ id, ...grant }: Grant): GrantEntity {
  return { _id: id, ...grant };
}

export function toGrant({ _id, ...entity }: GrantEntity): Grant {
  return { id: _id, ...entity };
}
