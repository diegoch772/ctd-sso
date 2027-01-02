import { randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';

export const TRACKING_ID_HEADER = 'X-Codigo-Seguimiento';

const UUID_PATTERN = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * `codigoSeguimiento` de la petición, o uno nuevo si falta o no es un UUID. El recibido se descarta
 * para que nadie pueda escribir texto arbitrario en los logs.
 */
export function trackingIdOf({ headers }: Pick<IncomingMessage, 'headers'>): string {
  const received = headers[TRACKING_ID_HEADER.toLowerCase()];
  return typeof received === 'string' && UUID_PATTERN.test(received) ? received : randomUUID();
}
