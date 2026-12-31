import { Writable } from 'node:stream';
import { describe, expect, it } from '@jest/globals';
import { fastify } from 'fastify';
import { loggerOptions } from '../../src/config/logger.ts';

describe('loggerOptions', () => {
  it('enmascara los campos sensibles a cualquiera de los niveles previstos', () => {
    let output = '';
    const stream = new Writable({
      write(chunk: Buffer, _encoding, done) {
        output += chunk.toString();
        done();
      },
    });
    const { log } = fastify({ logger: { ...loggerOptions('info'), stream } });

    log.info({
      client_secret: 'filtrado',
      body: { access_token: 'filtrado', secret: 'filtrado', scope: 'api-1:servicio-2' },
      req: { headers: { authorization: 'filtrado' } },
      stored: { hash: 'filtrado' },
    });

    expect(output).not.toContain('filtrado');
    expect(output).toContain('api-1:servicio-2');
  });
});
