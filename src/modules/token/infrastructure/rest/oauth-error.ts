import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import { clientErrorStatus } from '../../../common/infrastructure/rest/error-handler.ts';

/** Las descripciones solo usan ASCII, sin comillas dobles, como exige RFC 6749 (sección 5.2). */
const OAUTH_ERRORS = {
  invalid_request: {
    status: 400,
    description:
      'Hacen falta grant_type y scope, una sola vez cada uno, como application/x-www-form-urlencoded',
  },
  unsupported_grant_type: { status: 400, description: 'Solo se admite client_credentials' },
  invalid_client: {
    status: 401,
    description: 'Credenciales de cliente ausentes o incorrectas: usa HTTP Basic',
  },
  invalid_scope: {
    status: 400,
    description: 'El cliente no puede pedir esos scopes, o no son todos de la misma API',
  },
  too_many_requests: {
    status: 429,
    description: 'Demasiadas peticiones: espera e intenta de nuevo',
  },
  server_error: { status: 500, description: 'Error interno' },
} as const;

export type OAuthErrorCode = keyof typeof OAUTH_ERRORS;

export function sendOAuthError(reply: FastifyReply, error: OAuthErrorCode): FastifyReply {
  const { status, description } = OAUTH_ERRORS[error];
  if (error === 'invalid_client') {
    reply.header('WWW-Authenticate', 'Basic realm="sso"');
  }
  return reply.code(status).send({ error, error_description: description });
}

/** Errores sin tratar en los endpoints del protocolo, con el formato de OAuth. */
export function handleOAuthError(
  error: FastifyError,
  request: FastifyRequest,
  reply: FastifyReply,
): FastifyReply {
  const status = clientErrorStatus(error);
  if (status === null) {
    request.log.error({ err: error }, 'Error interno');
    return sendOAuthError(reply, 'server_error');
  }
  return sendOAuthError(reply, status === 429 ? 'too_many_requests' : 'invalid_request');
}
