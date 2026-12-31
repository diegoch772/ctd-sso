import { fastify, type FastifyInstance } from 'fastify';
import type { Config } from '../config/config.ts';
import { loggerOptions } from '../config/logger.ts';

export function buildApp(config: Config): FastifyInstance {
  return fastify({ logger: loggerOptions(config.logLevel) });
}
