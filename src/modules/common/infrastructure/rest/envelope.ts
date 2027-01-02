import type { FastifyRequest } from 'fastify';

const APP_ID = 'sso';

/** Identifica en el envelope qué paso de qué servicio responde. */
export interface EnvelopeOrigin {
  readonly servicio: string;
  readonly secuencia: string;
}

declare module 'fastify' {
  interface FastifyContextConfig {
    /** Obligatorio en toda ruta que responda con el envelope. */
    origin?: EnvelopeOrigin;
  }
}

/** Respuestas que no llegan a ninguna ruta, como una URL inexistente. */
const UNROUTED: EnvelopeOrigin = { servicio: 'http', secuencia: '00' };

/** Formato de respuesta del grupo (sección 4.1 del estándar). `data` o `error`, nunca ambos. */
export interface Envelope<Data, Failure> {
  readonly appId: string;
  readonly servicio: string;
  readonly secuencia: string;
  readonly status: number;
  readonly codigoApp: string;
  readonly mensaje: string;
  readonly fecha: string;
  readonly codigoSeguimiento: string;
  readonly data: Data;
  readonly error: Failure;
}

export function successEnvelope<Data extends object>(
  request: FastifyRequest,
  status: number,
  mensaje: string,
  data: Data,
): Envelope<Data, null> {
  return { ...header(request, status, mensaje), data, error: null };
}

export function errorEnvelope<Failure extends object>(
  request: FastifyRequest,
  status: number,
  mensaje: string,
  error: Failure,
): Envelope<null, Failure> {
  return { ...header(request, status, mensaje), data: null, error };
}

function header(request: FastifyRequest, status: number, mensaje: string) {
  // En una URL mal formada Fastify no llega a asociar ninguna ruta a la petición.
  const route = request.routeOptions as FastifyRequest['routeOptions'] | undefined;
  const { servicio, secuencia } = route?.config.origin ?? UNROUTED;
  return {
    appId: APP_ID,
    servicio,
    secuencia,
    status,
    codigoApp: [APP_ID, servicio, secuencia, status].join('-'),
    mensaje,
    fecha: new Date().toISOString(),
    codigoSeguimiento: request.id,
  };
}
