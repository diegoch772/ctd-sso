import { Type, type Static } from 'typebox';
import { Value } from 'typebox/value';

const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;

const EnvironmentSchema = Type.Object({
  SSO_PORT: Type.Integer({ minimum: 1, maximum: 65535, default: 3000 }),
  SSO_LOG_LEVEL: Type.Enum(LOG_LEVELS, { default: 'info' }),
  // RFC 8414: el emisor no lleva query ni fragmento. Sin barra final, para que iss sea único.
  SSO_ISSUER: Type.String({ pattern: '^https?://[^/?#\\s]+(/[^/?#\\s]+)*$' }),
  SSO_MONGO_URI: Type.String({ pattern: '^mongodb(\\+srv)?://.+' }),
  SSO_MONGO_DB: Type.String({ minLength: 1, default: 'sso' }),
  SSO_SIGNING_KEYS_FILE: Type.String({ minLength: 1 }),
  SSO_TOKEN_TTL_SECONDS: Type.Integer({ minimum: 60, maximum: 3600, default: 300 }),
  SSO_TOKEN_RATE_LIMIT: Type.Integer({ minimum: 1, default: 60 }),
  SSO_TRUSTED_PROXIES: Type.String({ default: '' }),
});

export interface Config {
  readonly port: number;
  readonly logLevel: (typeof LOG_LEVELS)[number];
  readonly issuer: string;
  readonly mongo: { readonly uri: string; readonly database: string };
  readonly signingKeysFile: string;
  readonly token: { readonly ttlSeconds: number; readonly rateLimitPerMinute: number };
  /** IP o rangos CIDR cuyo `X-Forwarded-For` se acepta. */
  readonly trustedProxies: readonly string[];
}

/**
 * Lee la configuración del entorno. Si algo falta o es inválido, lanza un error que nombra las
 * variables pero no sus valores, porque algunas son secretas.
 */
export function loadConfig(environment: NodeJS.ProcessEnv): Config {
  const values = parseEnvironment(environment);
  return {
    port: values.SSO_PORT,
    logLevel: values.SSO_LOG_LEVEL,
    issuer: values.SSO_ISSUER,
    mongo: { uri: values.SSO_MONGO_URI, database: values.SSO_MONGO_DB },
    signingKeysFile: values.SSO_SIGNING_KEYS_FILE,
    token: {
      ttlSeconds: values.SSO_TOKEN_TTL_SECONDS,
      rateLimitPerMinute: values.SSO_TOKEN_RATE_LIMIT,
    },
    trustedProxies: values.SSO_TRUSTED_PROXIES.split(',')
      .map((proxy) => proxy.trim())
      .filter((proxy) => proxy !== ''),
  };
}

function parseEnvironment(environment: NodeJS.ProcessEnv): Static<typeof EnvironmentSchema> {
  const defined: Record<string, unknown> = {};
  for (const [name, schema] of Object.entries(EnvironmentSchema.properties)) {
    const value = environment[name];
    // Una variable definida pero vacía cuenta como ausente: SSO_PORT= usa el valor por defecto.
    if (value !== undefined && value !== '') {
      // Value.Convert truncaría 80.5 a 80; con Number, el schema lo rechaza.
      defined[name] = Type.IsInteger(schema) ? Number(value) : value;
    }
  }
  const values = Value.Default(EnvironmentSchema, { ...defined }) as Record<string, unknown>;
  if (Value.Check(EnvironmentSchema, values)) {
    return values;
  }

  const names = Object.entries(EnvironmentSchema.properties)
    .filter(([name, schema]) => !Value.Check(schema, values[name]))
    .map(([name]) => (name in defined ? `${name} (valor inválido)` : `${name} (falta)`));
  throw new Error(`Configuración inválida: ${names.join(', ')}`);
}
