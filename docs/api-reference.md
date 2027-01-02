# Guía de consumo de la API

Cómo pedir un token al SSO y cómo validarlo en una API. Los esquemas completos están en [`api/openapi.yaml`](../api/openapi.yaml).

## Qué endpoint usa cada quién

| Quién | Endpoint | Formato |
|---|---|---|
| Aplicación que llama a otra | `POST /oauth/token` | OAuth |
| API que recibe llamadas | `GET /.well-known/jwks.json` | JWK Set |
| Librerías OAuth que se configuran solas | `GET /.well-known/oauth-authorization-server` | Metadatos OAuth |
| Infraestructura | `GET /health/live`, `GET /health/ready` | Envelope |

Los tres primeros no usan el envelope del grupo porque su formato lo fija una RFC ([ADR 0001](decisions/0001-oauth-formats-outside-envelope.md)).

Todas las respuestas llevan el header `X-Codigo-Seguimiento`. Si la petición trae uno y es un UUID, se devuelve el mismo; si no, el SSO genera otro.

## Pedir un token

Ejemplo: `api-2` necesita los servicios `servicio-2` y `servicio-4` de `api-1`, y ya los tiene concedidos.

```http
POST /oauth/token HTTP/1.1
Authorization: Basic YXBpLTI6PHNlY3JldG8+
Content-Type: application/x-www-form-urlencoded
X-Codigo-Seguimiento: 5f0c6a2e-8d3b-4f61-9a57-2b7e4c1d9e08

grant_type=client_credentials&scope=api-1:servicio-2+api-1:servicio-4
```

`Authorization` es `Basic` más `base64(client_id:client_secret)`. El `client_id` es la clave de la aplicación.

```json
{
  "access_token": "eyJhbGciOiJS...",
  "token_type": "Bearer",
  "expires_in": 300,
  "scope": "api-1:servicio-2 api-1:servicio-4"
}
```

- **Un token por API destino.** Todos los scopes de una petición deben ser de la misma aplicación.
- **Todo o nada.** Si falta la concesión de uno solo de los scopes, no se emite el token.
- **Reutiliza el token** hasta poco antes de que pasen los segundos de `expires_in`. Pedir uno por llamada agota el límite de peticiones y añade latencia.
- **Retirar una concesión no anula los tokens ya emitidos.** Siguen valiendo hasta que caducan.

### Errores

```json
{
  "error": "invalid_scope",
  "error_description": "El cliente no puede pedir esos scopes, o no son todos de la misma API"
}
```

| Estado | `error` | Causa | Qué hacer |
|---|---|---|---|
| 400 | `invalid_request` | Falta `grant_type` o `scope`, hay un parámetro repetido o el cuerpo no es un formulario | Corregir la petición |
| 400 | `unsupported_grant_type` | `grant_type` no es `client_credentials` | Corregir la petición |
| 400 | `invalid_scope` | El scope no existe, está desactivado, no está concedido o es de otra API | Revisar las concesiones |
| 401 | `invalid_client` | Credenciales ausentes, incorrectas o caducadas, o aplicación desactivada | Revisar el secreto |
| 429 | `too_many_requests` | Se superó el límite por minuto e IP | Esperar los segundos de `Retry-After` |
| 500 | `server_error` | Fallo del SSO | Reintentar con espera creciente |

`invalid_scope` e `invalid_client` no dicen la causa exacta a propósito: así nadie puede averiguar qué aplicaciones o servicios existen. Para investigarlo, busca el `codigoSeguimiento` en los logs del SSO.

## Validar un token en una API

La API valida en local, sin llamar al SSO en cada petición. Solo descarga las claves públicas, y las librerías las guardan en caché. Ejemplo con `jose` en `api-1`:

```ts
import { createRemoteJWKSet, jwtVerify } from 'jose';

const keys = createRemoteJWKSet(new URL(`${SSO_ISSUER}/.well-known/jwks.json`));

const { payload } = await jwtVerify(token, keys, {
  algorithms: ['RS256'],
  typ: 'at+jwt',
  issuer: SSO_ISSUER,
  audience: 'api-1',
  clockTolerance: 30,
});
const scopes = String(payload.scope).split(' ');
```

| Comprobación | Si falla |
|---|---|
| Firma, algoritmo, `typ`, `iss`, `aud` y `exp` | `401 invalid_token` |
| El scope que exige la ruta está en `scopes` | `403 insufficient_scope` |

Ninguna es opcional. Sin comprobar `aud`, por ejemplo, `api-1` aceptaría un token emitido para otra API. Qué scope exige cada ruta lo define la propia API.

## Salud

| Endpoint | Comprueba | Responde |
|---|---|---|
| `GET /health/live` | Solo el proceso | `200` |
| `GET /health/ready` | `mongodb` y `signing-keys`, con 2 segundos de límite cada una | `200`, o `503` si alguna falla |

```json
{
  "appId": "sso",
  "servicio": "health",
  "secuencia": "02",
  "status": 503,
  "codigoApp": "sso-health-02-503",
  "mensaje": "No puede atender tráfico",
  "fecha": "2027-01-02T10:15:30.000Z",
  "codigoSeguimiento": "5f0c6a2e-8d3b-4f61-9a57-2b7e4c1d9e08",
  "data": null,
  "error": {
    "checks": [
      { "name": "mongodb", "status": "failed" },
      { "name": "signing-keys", "status": "ok" }
    ]
  }
}
```

La causa del fallo solo aparece en los logs, porque estos endpoints no tienen autenticación.

## Valores de `servicio` y `secuencia`

| `servicio` | `secuencia` | Respuesta |
|---|---|---|
| `health` | `01` | `GET /health/live` |
| `health` | `02` | `GET /health/ready` |
| `http` | `00` | Peticiones que no llegan a ninguna ruta: URL inexistente o mal formada |
