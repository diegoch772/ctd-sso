export interface IdGeneratorPort {
  /** Devuelve un UUID nuevo. */
  generate(): string;
}
