export interface CreateClientSecretCommand {
  readonly applicationKey: string;
  readonly expiresAt: Date | null;
}
