export interface ClientCredentials {
  readonly clientId: string;
  readonly clientSecret: string;
}

/** Extrae las credenciales de `Authorization: Basic`. Devuelve `null` si falta o está mal formado. */
export function parseBasicCredentials(header: string | undefined): ClientCredentials | null {
  const encoded = /^Basic +([A-Za-z0-9+/]+={0,2})$/i.exec(header ?? '')?.[1];
  if (encoded === undefined) {
    return null;
  }
  const decoded = Buffer.from(encoded, 'base64').toString('utf8');
  const separator = decoded.indexOf(':');
  if (separator === -1) {
    return null;
  }
  try {
    return {
      clientId: formDecode(decoded.slice(0, separator)),
      clientSecret: formDecode(decoded.slice(separator + 1)),
    };
  } catch {
    return null;
  }
}

/** RFC 6749 (2.3.1) codifica ambos valores como en un formulario antes de pasarlos a base64. */
function formDecode(value: string): string {
  return decodeURIComponent(value.replaceAll('+', ' '));
}
