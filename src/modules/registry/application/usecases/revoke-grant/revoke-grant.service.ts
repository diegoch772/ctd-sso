import { RegistryError } from '../../../domain/model/registry-error.ts';
import type { GrantRepositoryPort } from '../../../domain/port/grant-repository.port.ts';
import type { RevokeGrantCommand } from './revoke-grant.command.ts';

export class RevokeGrantService {
  readonly #grants: GrantRepositoryPort;

  constructor(grants: GrantRepositoryPort) {
    this.#grants = grants;
  }

  async execute({ clientKey, scope }: RevokeGrantCommand): Promise<void> {
    if (!(await this.#grants.delete(clientKey, scope))) {
      throw new RegistryError('GRANT_NOT_FOUND', `${clientKey} no tiene concedido ${scope}`);
    }
  }
}
