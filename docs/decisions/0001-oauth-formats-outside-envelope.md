# 0001. Formatos OAuth en los endpoints del protocolo, fuera del envelope

| Campo | Valor |
|---|---|
| Estado | Propuesto |
| Fecha | 2026-12-31 |

## Contexto

La sección 4.1 del estándar exige que toda respuesta HTTP use el envelope del grupo. El SSO expone tres endpoints cuyo formato ya está fijado por una especificación:

| Endpoint | Especificación |
|---|---|
| `POST /oauth/token` | RFC 6749, secciones 5.1 y 5.2 |
| `GET /.well-known/jwks.json` | RFC 7517 |
| `GET /.well-known/oauth-authorization-server` | RFC 8414 |

Las librerías cliente de OAuth y las de validación de JWT leen `access_token`, `error` o `keys` en la raíz del JSON. Dentro de `data` no los encontrarían.

## Decisión

Esos tres endpoints responden con el formato de su RFC, tanto en éxito como en error. El resto de endpoints, incluidos los de salud y la API de administración, usan el envelope.

La excepción es solo de formato del cuerpo. Los tres endpoints cumplen la propagación de `codigoSeguimiento`: leen `X-Codigo-Seguimiento`, lo devuelven en la respuesta y lo incluyen en sus logs.

## Alternativas consideradas

- **Envelope en todos los endpoints.** Cumple el estándar al pie de la letra, pero cada consumidor necesitaría un cliente OAuth propio y un validador de JWT adaptado. Es código de seguridad que ya existe probado en librerías.
- **Dos versiones de cada endpoint, una con envelope y otra sin él.** Duplica el contrato y las pruebas para una versión que nadie necesita.

## Consecuencias

- Las APIs del grupo usan librerías estándar (`jose` y cualquier cliente OAuth) sin adaptarlas.
- Quien consuma el SSO encuentra dos formatos de respuesta. El OpenAPI y `api-reference.md` indican cuál usa cada endpoint.
- La excepción no caduca: no es un contrato legacy (sección 4.3 del estándar), sino el formato definitivo de estos endpoints.
