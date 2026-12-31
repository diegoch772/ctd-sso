import { MongoClient } from 'mongodb';
import type { Config } from './config.ts';

const SERVER_SELECTION_TIMEOUT_MS = 5000;

/** Abre la conexión y comprueba que el servidor responde. Falla en segundos si no está disponible. */
export async function connectMongo({ uri }: Pick<Config['mongo'], 'uri'>): Promise<MongoClient> {
  const client = new MongoClient(uri, {
    appName: 'sso',
    serverSelectionTimeoutMS: SERVER_SELECTION_TIMEOUT_MS,
  });
  return client.connect();
}
