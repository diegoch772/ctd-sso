import { describe, expect, it } from '@jest/globals';
import { loadConfig } from '../../src/config/config.ts';

const REQUIRED = {
  SSO_ISSUER: 'https://sso.example.com',
  SSO_MONGO_URI: 'mongodb://usuario:clave-secreta@servidor:27017',
  SSO_SIGNING_KEYS_FILE: '/run/secrets/signing-keys.json',
};

describe('loadConfig', () => {
  it('aplica los valores por defecto', () => {
    expect(loadConfig(REQUIRED)).toEqual({
      port: 3000,
      logLevel: 'info',
      issuer: REQUIRED.SSO_ISSUER,
      mongo: { uri: REQUIRED.SSO_MONGO_URI, database: 'sso' },
      signingKeysFile: REQUIRED.SSO_SIGNING_KEYS_FILE,
      token: { ttlSeconds: 300, rateLimitPerMinute: 60 },
      trustedProxies: [],
    });
  });

  it('convierte los números y trata una variable vacía como ausente', () => {
    const config = loadConfig({ ...REQUIRED, SSO_PORT: '8080', SSO_TOKEN_TTL_SECONDS: '' });

    expect(config.port).toBe(8080);
    expect(config.token.ttlSeconds).toBe(300);
  });

  it('separa los proxies de confianza por comas', () => {
    const config = loadConfig({ ...REQUIRED, SSO_TRUSTED_PROXIES: '10.0.0.5, 10.1.0.0/16,' });

    expect(config.trustedProxies).toEqual(['10.0.0.5', '10.1.0.0/16']);
  });

  it('nombra todas las variables que faltan', () => {
    expect(() => loadConfig({})).toThrow(
      'Configuración inválida: SSO_ISSUER (falta), SSO_MONGO_URI (falta), SSO_SIGNING_KEYS_FILE (falta)',
    );
  });

  it.each([
    ['SSO_PORT', 'abc'],
    ['SSO_PORT', '70000'],
    ['SSO_PORT', '80.5'],
    ['SSO_LOG_LEVEL', 'verbose'],
    ['SSO_ISSUER', 'sso.example.com'],
    ['SSO_ISSUER', 'https://sso.example.com/'],
    ['SSO_ISSUER', 'https://sso.example.com?a=1'],
    ['SSO_MONGO_URI', 'postgres://servidor'],
    ['SSO_TOKEN_TTL_SECONDS', '59'],
    ['SSO_TOKEN_TTL_SECONDS', '3601'],
    ['SSO_TOKEN_RATE_LIMIT', '0'],
  ])('rechaza %s=%s', (name, value) => {
    expect(() => loadConfig({ ...REQUIRED, [name]: value })).toThrow(`${name} (valor inválido)`);
  });

  it('no muestra los valores en el error', () => {
    const environment = { ...REQUIRED, SSO_MONGO_URI: 'usuario:clave-secreta@servidor' };

    expect(() => loadConfig(environment)).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining('clave-secreta') }),
    );
  });
});
