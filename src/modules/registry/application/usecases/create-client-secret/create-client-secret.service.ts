import type { ClockPort } from '../../../../common/domain/port/clock.port.ts';
import type { IdGeneratorPort } from '../../../../common/domain/port/id-generator.port.ts';
import type { RandomGeneratorPort } from '../../../../common/domain/port/random-generator.port.ts';
import { addSecret } from '../../../domain/model/application.ts';
import { applicationNotFound, concurrentUpdate } from '../../../domain/model/registry-error.ts';
import type { ApplicationRepositoryPort } from '../../../domain/port/application-repository.port.ts';
import type { SecretHasherPort } from '../../../domain/port/secret-hasher.port.ts';
import type { CreateClientSecretCommand } from './create-client-secret.command.ts';
import type { CreateClientSecretResult } from './create-client-secret.result.ts';

const SECRET_BYTES = 32;

export class CreateClientSecretService {
  readonly #applications: ApplicationRepositoryPort;
  readonly #secretHasher: SecretHasherPort;
  readonly #random: RandomGeneratorPort;
  readonly #ids: IdGeneratorPort;
  readonly #clock: ClockPort;

  constructor(
    applications: ApplicationRepositoryPort,
    secretHasher: SecretHasherPort,
    random: RandomGeneratorPort,
    ids: IdGeneratorPort,
    clock: ClockPort,
  ) {
    this.#applications = applications;
    this.#secretHasher = secretHasher;
    this.#random = random;
    this.#ids = ids;
    this.#clock = clock;
  }

  async execute(command: CreateClientSecretCommand): Promise<CreateClientSecretResult> {
    const application = await this.#applications.findByKey(command.applicationKey);
    if (application === null) {
      throw applicationNotFound(command.applicationKey);
    }

    const now = this.#clock.now();
    const secret = this.#random.base64url(SECRET_BYTES);
    const stored = {
      id: this.#ids.generate(),
      hash: await this.#secretHasher.hash(secret),
      createdAt: now,
      expiresAt: command.expiresAt,
    };
    if (!(await this.#applications.update(addSecret(application, stored, now)))) {
      throw concurrentUpdate();
    }
    return { id: stored.id, secret, createdAt: now, expiresAt: stored.expiresAt };
  }
}
