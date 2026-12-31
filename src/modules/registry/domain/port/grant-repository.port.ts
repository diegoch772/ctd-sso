import type { Grant } from '../model/grant.ts';

export interface GrantRepositoryPort {
  /** Concesiones del cliente limitadas a `scopes`. */
  findByClientAndScopes(clientKey: string, scopes: readonly string[]): Promise<readonly Grant[]>;
  /** Ordenadas por scope. */
  listByClient(clientKey: string): Promise<readonly Grant[]>;
  /** Ordenadas por cliente. */
  listByScope(scope: string): Promise<readonly Grant[]>;
  /** Devuelve `false`, sin escribir, si el cliente ya tiene ese scope. */
  insert(grant: Grant): Promise<boolean>;
  /** Devuelve `false` si la concesión no existe. */
  delete(clientKey: string, scope: string): Promise<boolean>;
}
