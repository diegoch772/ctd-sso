import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import { errorEnvelope } from './envelope.ts';

export function handleNotFound(request: FastifyRequest, reply: FastifyReply): FastifyReply {
  return reply
    .code(404)
    .send(errorEnvelope(request, 404, 'El recurso no existe', { code: 'NOT_FOUND' }));
}

/** Errores sin tratar. Un fallo interno se registra completo, pero al cliente no se le detalla. */
export function handleError(
  error: FastifyError,
  request: FastifyRequest,
  reply: FastifyReply,
): FastifyReply {
  const status = clientErrorStatus(error);
  if (status === null) {
    request.log.error({ err: error }, 'Error interno');
    return reply
      .code(500)
      .send(errorEnvelope(request, 500, 'Error interno', { code: 'INTERNAL_ERROR' }));
  }
  return reply
    .code(status)
    .send(errorEnvelope(request, status, 'La petición no es válida', { code: 'INVALID_REQUEST' }));
}

/** Estado HTTP si el error lo causó la petición, o `null` si es un fallo del servidor. */
export function clientErrorStatus({ statusCode }: Pick<FastifyError, 'statusCode'>): number | null {
  return statusCode !== undefined && statusCode >= 400 && statusCode < 500 ? statusCode : null;
}
