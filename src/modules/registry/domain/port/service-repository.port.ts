import type { Service } from '../model/service.ts';

export interface ServiceRepositoryPort {
  findByScope(scope: string): Promise<Service | null>;
  /** Los scopes que no existen no aparecen en el resultado. */
  findByScopes(scopes: readonly string[]): Promise<readonly Service[]>;
  /** Ordenados por scope. */
  listByApplication(applicationKey: string): Promise<readonly Service[]>;
  /** Devuelve `false`, sin escribir, si el scope ya existe. */
  insert(service: Service): Promise<boolean>;
  /**
   * Guarda el servicio. Devuelve `false`, sin escribir, si la versión guardada no es la
   * inmediatamente anterior a `service.version`: otra operación escribió entre la lectura y este
   * cambio.
   */
  update(service: Service): Promise<boolean>;
}
