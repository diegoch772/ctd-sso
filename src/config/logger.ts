import type { FastifyLoggerOptions } from 'fastify';
import type { Config } from './config.ts';

const SENSITIVE_FIELDS = ['authorization', 'client_secret', 'access_token', 'secret', 'hash'];

/** Opciones de Pino: JSON a stdout, con los campos sensibles enmascarados hasta dos niveles. */
export function loggerOptions(level: Config['logLevel']) {
  return {
    level,
    redact: SENSITIVE_FIELDS.flatMap((field) => [field, `*.${field}`, `*.*.${field}`]),
  } satisfies FastifyLoggerOptions & { redact: string[] };
}
