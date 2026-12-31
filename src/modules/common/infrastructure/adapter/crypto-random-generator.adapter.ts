import { randomBytes } from 'node:crypto';
import type { RandomGeneratorPort } from '../../domain/port/random-generator.port.ts';

export class CryptoRandomGeneratorAdapter implements RandomGeneratorPort {
  base64url(byteLength: number): string {
    return randomBytes(byteLength).toString('base64url');
  }
}
