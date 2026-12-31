import { loadConfig } from '../config/config.ts';
import { buildApp } from './app.ts';

const config = loadConfig(process.env);
const app = buildApp(config);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    app.log.info({ signal }, 'Cerrando el servidor');
    void app.close();
  });
}

await app.listen({ port: config.port, host: '0.0.0.0' });
