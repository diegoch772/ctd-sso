import type { ClockPort } from '../../../../common/domain/port/clock.port.ts';
import type { IdGeneratorPort } from '../../../../common/domain/port/id-generator.port.ts';
import {
  ADMIN_READ_SERVICE_KEY,
  ADMIN_WRITE_SERVICE_KEY,
  SYSTEM_APPLICATION_KEY,
} from '../../../domain/constants/system-application.ts';
import { newApplication } from '../../../domain/model/application.ts';
import { RegistryError } from '../../../domain/model/registry-error.ts';
import { newService } from '../../../domain/model/service.ts';
import type { ApplicationRepositoryPort } from '../../../domain/port/application-repository.port.ts';
import type { GrantRepositoryPort } from '../../../domain/port/grant-repository.port.ts';
import type { ServiceRepositoryPort } from '../../../domain/port/service-repository.port.ts';
import type { CreateClientSecretService } from '../create-client-secret/create-client-secret.service.ts';
import type { BootstrapAdminCommand } from './bootstrap-admin.command.ts';
import type { BootstrapAdminResult } from './bootstrap-admin.result.ts';

/**
 * Crea el primer administrador del registro. Se niega si ya existe alguno, para no servir de puerta
 * trasera.
 *
 * Los `insert` ignoran lo que ya existe y la concesión de escritura va la última: si algo falla a
 * medias, el comando se puede repetir.
 */
export class BootstrapAdminService {
  readonly #applications: ApplicationRepositoryPort;
  readonly #services: ServiceRepositoryPort;
  readonly #grants: GrantRepositoryPort;
  readonly #createClientSecret: Pick<CreateClientSecretService, 'execute'>;
  readonly #ids: IdGeneratorPort;
  readonly #clock: ClockPort;

  constructor(
    applications: ApplicationRepositoryPort,
    services: ServiceRepositoryPort,
    grants: GrantRepositoryPort,
    createClientSecret: Pick<CreateClientSecretService, 'execute'>,
    ids: IdGeneratorPort,
    clock: ClockPort,
  ) {
    this.#applications = applications;
    this.#services = services;
    this.#grants = grants;
    this.#createClientSecret = createClientSecret;
    this.#ids = ids;
    this.#clock = clock;
  }

  async execute({ key }: BootstrapAdminCommand): Promise<BootstrapAdminResult> {
    const now = this.#clock.now();
    const adminRead = newService(
      {
        applicationKey: SYSTEM_APPLICATION_KEY,
        serviceKey: ADMIN_READ_SERVICE_KEY,
        description: 'Consultas de la API de administración',
      },
      now,
    );
    const adminWrite = newService(
      {
        applicationKey: SYSTEM_APPLICATION_KEY,
        serviceKey: ADMIN_WRITE_SERVICE_KEY,
        description: 'Altas, cambios, secretos y concesiones',
      },
      now,
    );
    if ((await this.#grants.listByScope(adminWrite.scope)).length > 0) {
      throw new RegistryError(
        'ADMINISTRATOR_ALREADY_EXISTS',
        'El registro ya tiene un administrador: usa la API de administración',
      );
    }
    const administrator = newApplication(
      { key, name: key, description: 'Administración del registro del SSO' },
      now,
    );

    await this.#applications.insert(
      newApplication(
        {
          key: SYSTEM_APPLICATION_KEY,
          name: 'SSO',
          description: 'Servidor de autorización del grupo',
        },
        now,
      ),
    );
    await this.#services.insert(adminRead);
    await this.#services.insert(adminWrite);
    await this.#applications.insert(administrator);
    const { secret } = await this.#createClientSecret.execute({
      applicationKey: key,
      expiresAt: null,
    });
    for (const { scope } of [adminRead, adminWrite]) {
      await this.#grants.insert({
        id: this.#ids.generate(),
        clientKey: key,
        scope,
        createdAt: now,
      });
    }
    return { clientId: key, clientSecret: secret };
  }
}
