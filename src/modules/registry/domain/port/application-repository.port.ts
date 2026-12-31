import type { Application } from '../model/application.ts';

export interface ApplicationPage {
  readonly items: readonly Application[];
  readonly total: number;
}

export interface ApplicationRepositoryPort {
  findByKey(key: string): Promise<Application | null>;
  /** Página ordenada por clave. */
  list(page: { offset: number; limit: number }): Promise<ApplicationPage>;
  /** Devuelve `false`, sin escribir, si la clave ya existe. */
  insert(application: Application): Promise<boolean>;
  /**
   * Guarda la aplicación. Devuelve `false`, sin escribir, si la versión guardada no es la
   * inmediatamente anterior a `application.version`: otra operación escribió entre la lectura y
   * este cambio.
   */
  update(application: Application): Promise<boolean>;
}
