import { fastifySwagger } from '@fastify/swagger';
import { fastify, LogController, type FastifyInstance } from 'fastify';
import type { Config } from '../config/config.ts';
import { loggerOptions } from '../config/logger.ts';
import {
  handleError,
  handleNotFound,
} from '../modules/common/infrastructure/rest/error-handler.ts';
import {
  healthController,
  type ReadinessCheck,
} from '../modules/common/infrastructure/rest/health.controller.ts';
import {
  TRACKING_ID_HEADER,
  trackingIdOf,
} from '../modules/common/infrastructure/rest/tracking-id.ts';
import type { Adapters } from '../routers/adapters.ts';
import { registerTokenRoutes } from '../routers/token/index.ts';
import { openApiOptions } from './openapi.ts';

const READINESS_TIMEOUT_MS = 2000;

export async function buildApp(
  config: Config,
  adapters: Adapters,
  readinessChecks: readonly ReadinessCheck[],
): Promise<FastifyInstance> {
  const app = fastify({
    logger: loggerOptions(config.logLevel),
    logController: new LogController({ requestIdLogLabel: 'codigoSeguimiento' }),
    genReqId: trackingIdOf,
    // Sin proxies de confianza, la IP del cliente es la de la conexión.
    trustProxy: config.trustedProxies.length > 0 ? [...config.trustedProxies] : false,
    frameworkErrors: (error, request, reply) => {
      void handleError(error, request, reply);
    },
  });

  app.addHook('onRequest', (request, reply, done) => {
    reply.header(TRACKING_ID_HEADER, request.id);
    done();
  });
  app.setErrorHandler(handleError);
  app.setNotFoundHandler(handleNotFound);

  await app.register(fastifySwagger, openApiOptions);
  await app.register(healthController, { readinessChecks, timeoutMs: READINESS_TIMEOUT_MS });
  await registerTokenRoutes(app, config, adapters);
  return app;
}
