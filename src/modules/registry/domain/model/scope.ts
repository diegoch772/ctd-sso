import { isValidKey } from './key.ts';

const SEPARATOR = ':';

export interface ScopeParts {
  readonly applicationKey: string;
  readonly serviceKey: string;
}

export function buildScope({ applicationKey, serviceKey }: ScopeParts): string {
  return `${applicationKey}${SEPARATOR}${serviceKey}`;
}

/** Separa un scope `<aplicación>:<servicio>`. Devuelve `null` si no tiene ese formato. */
export function parseScope(scope: string): ScopeParts | null {
  const [applicationKey, serviceKey, ...rest] = scope.split(SEPARATOR);
  if (applicationKey === undefined || serviceKey === undefined || rest.length > 0) {
    return null;
  }
  return isValidKey(applicationKey) && isValidKey(serviceKey)
    ? { applicationKey, serviceKey }
    : null;
}
