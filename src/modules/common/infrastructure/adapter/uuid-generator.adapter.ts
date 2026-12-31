import { randomUUID } from 'node:crypto';
import type { IdGeneratorPort } from '../../domain/port/id-generator.port.ts';

export class UuidGeneratorAdapter implements IdGeneratorPort {
  generate(): string {
    return randomUUID();
  }
}
