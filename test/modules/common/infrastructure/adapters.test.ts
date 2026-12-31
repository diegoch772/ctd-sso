import { describe, expect, it } from '@jest/globals';
import { CryptoRandomGeneratorAdapter } from '../../../../src/modules/common/infrastructure/adapter/crypto-random-generator.adapter.ts';
import { SystemClockAdapter } from '../../../../src/modules/common/infrastructure/adapter/system-clock.adapter.ts';
import { UuidGeneratorAdapter } from '../../../../src/modules/common/infrastructure/adapter/uuid-generator.adapter.ts';

describe('adaptadores comunes', () => {
  it('el reloj devuelve la hora actual', () => {
    const before = Date.now();
    const now = new SystemClockAdapter().now().getTime();
    expect(now).toBeGreaterThanOrEqual(before);
    expect(now).toBeLessThanOrEqual(Date.now());
  });

  it('los identificadores son UUID distintos', () => {
    const ids = new UuidGeneratorAdapter();
    const first = ids.generate();
    expect(first).toMatch(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
    expect(ids.generate()).not.toBe(first);
  });

  it('los valores aleatorios tienen los bytes pedidos y no se repiten', () => {
    const random = new CryptoRandomGeneratorAdapter();
    const first = random.base64url(32);
    expect(Buffer.from(first, 'base64url')).toHaveLength(32);
    expect(random.base64url(32)).not.toBe(first);
  });
});
