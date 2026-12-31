import { describe, expect, it } from '@jest/globals';
import { assertValidKey, isValidKey } from '../../../../src/modules/registry/domain/model/key.ts';
import { buildScope, parseScope } from '../../../../src/modules/registry/domain/model/scope.ts';

describe('claves', () => {
  it.each(['api', 'api-1', 'a23', `a${'b'.repeat(49)}`])('acepta %s', (key) => {
    expect(isValidKey(key)).toBe(true);
  });

  it.each(['', 'ab', '1api', '-api', 'API-1', 'api_1', 'api 1', 'api:1', `a${'b'.repeat(50)}`])(
    'rechaza "%s"',
    (key) => {
      expect(isValidKey(key)).toBe(false);
      expect(() => {
        assertValidKey(key);
      }).toThrow(expect.objectContaining({ code: 'INVALID_KEY' }));
    },
  );

  it('rechaza un salto de línea final', () => {
    expect(isValidKey('api-1\n')).toBe(false);
  });
});

describe('scopes', () => {
  it('construye y separa el mismo scope', () => {
    const parts = { applicationKey: 'api-1', serviceKey: 'servicio-2' };
    expect(buildScope(parts)).toBe('api-1:servicio-2');
    expect(parseScope('api-1:servicio-2')).toEqual(parts);
  });

  it.each(['', 'api-1', 'api-1:', ':servicio-2', 'api-1:servicio-2:x', 'api-1:*', 'API:servicio'])(
    'no reconoce "%s"',
    (scope) => {
      expect(parseScope(scope)).toBeNull();
    },
  );
});
