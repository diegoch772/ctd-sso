import type { FastifyBaseLogger } from 'fastify';
import type { FastifyPluginCallbackTypebox } from '@fastify/type-provider-typebox';
import { errorEnvelopeDto, successEnvelopeDto } from './dto/envelope.dto.ts';
import { HealthReportDto } from './dto/health.dto.ts';
import { errorEnvelope, successEnvelope } from './envelope.ts';

/** Dependencia sin la que el componente no puede atender ninguna petición. */
export interface ReadinessCheck {
  readonly name: string;
  /** Falla, o lanza, si la dependencia no está disponible. */
  readonly check: () => Promise<void>;
}

export interface HealthOptions {
  readonly readinessChecks: readonly ReadinessCheck[];
  readonly timeoutMs: number;
}

/** Endpoints de salud (sección 4.4 del estándar). */
export const healthController: FastifyPluginCallbackTypebox<HealthOptions> = (
  app,
  { readinessChecks, timeoutMs },
  done,
) => {
  app.get(
    '/health/live',
    {
      logLevel: 'warn',
      config: { origin: { servicio: 'health', secuencia: '01' } },
      schema: {
        operationId: 'getLiveness',
        summary: 'Indica si el proceso está vivo, sin comprobar dependencias',
        tags: ['Salud'],
        response: { 200: successEnvelopeDto(HealthReportDto) },
      },
    },
    (request) =>
      successEnvelope(request, 200, 'El proceso está vivo', {
        checks: [{ name: 'process', status: 'ok' as const }],
      }),
  );

  app.get(
    '/health/ready',
    {
      logLevel: 'warn',
      config: { origin: { servicio: 'health', secuencia: '02' } },
      schema: {
        operationId: 'getReadiness',
        summary: 'Indica si puede atender tráfico: comprueba MongoDB y las claves de firma',
        tags: ['Salud'],
        response: {
          200: successEnvelopeDto(HealthReportDto),
          503: errorEnvelopeDto(HealthReportDto),
        },
      },
    },
    async (request, reply) => {
      const checks = await Promise.all(
        readinessChecks.map((check) => runCheck(check, timeoutMs, request.log)),
      );
      return checks.every(({ status }) => status === 'ok')
        ? successEnvelope(request, 200, 'Puede atender tráfico', { checks })
        : reply.code(503).send(errorEnvelope(request, 503, 'No puede atender tráfico', { checks }));
    },
  );

  done();
};

async function runCheck(
  { name, check }: ReadinessCheck,
  timeoutMs: number,
  log: FastifyBaseLogger,
): Promise<{ name: string; status: 'ok' | 'failed' }> {
  const timeout = Promise.withResolvers<never>();
  const timer = setTimeout(() => {
    timeout.reject(new Error(`Sin respuesta en ${String(timeoutMs)} ms`));
  }, timeoutMs);
  try {
    await Promise.race([check(), timeout.promise]);
    return { name, status: 'ok' };
  } catch (error) {
    // La causa va al log y no a la respuesta: el endpoint no tiene autenticación.
    log.warn({ err: error, check: name }, 'Falla una comprobación de salud');
    return { name, status: 'failed' };
  } finally {
    clearTimeout(timer);
  }
}
