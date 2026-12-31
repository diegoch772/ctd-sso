import type { RegistryStatus } from '../../../domain/constants/registry-status.enum.ts';

export interface ClientSecretEntity {
  id: string;
  hash: string;
  createdAt: Date;
  expiresAt: Date | null;
}

/** Los secretos van embebidos: son como mucho dos activos y siempre se leen con su aplicación. */
export interface ApplicationEntity {
  /** Clave de la aplicación. */
  _id: string;
  name: string;
  description: string;
  status: RegistryStatus;
  secrets: ClientSecretEntity[];
  createdAt: Date;
  updatedAt: Date;
  version: number;
}
