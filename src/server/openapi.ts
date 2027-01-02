import type { FastifyDynamicSwaggerOptions } from '@fastify/swagger';

export const openApiOptions: FastifyDynamicSwaggerOptions = {
  openapi: {
    openapi: '3.1.0',
    info: {
      title: 'SSO',
      description:
        'Servidor de autorización del grupo bsc. Todas las respuestas incluyen el header X-Codigo-Seguimiento: el recibido si era un UUID, o uno nuevo.',
      version: '0.1.0',
    },
    tags: [
      { name: 'OAuth', description: 'Protocolo. Responde con el formato de cada RFC' },
      { name: 'Salud', description: 'Responde con el envelope del grupo' },
    ],
    components: {
      securitySchemes: {
        clientCredentials: {
          type: 'http',
          scheme: 'basic',
          description: 'client_id y client_secret de la aplicación',
        },
      },
    },
  },
};
