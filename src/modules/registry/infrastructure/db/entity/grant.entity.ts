export interface GrantEntity {
  /** UUID. */
  _id: string;
  clientKey: string;
  scope: string;
  createdAt: Date;
}
