import { loadConfig } from '../config/config.ts';
import { connectMongo } from '../config/mongo.ts';
import { ensureRegistryIndexes } from '../modules/registry/infrastructure/db/registry-collections.ts';
import { SigningKeyFileAdapter } from '../modules/token/infrastructure/adapter/signing-key-file.adapter.ts';
import { buildAdapters } from '../routers/adapters.ts';
import { buildApp } from './app.ts';

const config = loadConfig(process.env);
const signingKeys = await SigningKeyFileAdapter.load(config.signingKeysFile);
const mongo = await connectMongo(config.mongo);
const db = mongo.db(config.mongo.database);
await ensureRegistryIndexes(db);

const app = await buildApp(config, buildAdapters(db, signingKeys), [
  {
    name: 'mongodb',
    check: async () => {
      await db.command({ ping: 1 });
    },
  },
  // El arranque falla si no se pueden cargar: si el proceso escucha, las claves están listas.
  { name: 'signing-keys', check: () => Promise.resolve() },
]);
app.addHook('onClose', () => mongo.close());

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    app.log.info({ signal }, 'Cerrando el servidor');
    void app.close();
  });
}

await app.listen({ port: config.port, host: '0.0.0.0' });
