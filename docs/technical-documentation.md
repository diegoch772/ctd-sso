# Documentación técnica

Describe el estado actual del código. Los principios de arquitectura están en el [estándar del grupo](../../standards/README.md); aquí solo se explica cómo se aplican en el SSO.

## Responsabilidades y límites

El SSO es un servidor de autorización OAuth 2.0 para llamadas entre aplicaciones. Decide si una aplicación puede consumir un servicio de otra.

No gestiona usuarios ni inicios de sesión, no conoce las rutas HTTP de las APIs (la correspondencia entre scope y endpoint vive en cada API) y no autoriza por datos de la petición, como un tenant o un registro concreto.

## Módulos

| Módulo | Responsabilidad | Estado |
|---|---|---|
| `registry` | Aplicaciones, servicios, secretos de cliente y concesiones | Falta la API |
| `token` | Emisión y verificación de tokens, claves de firma y JWKS | Completo |
| `common` | Reloj, identificadores, valores aleatorios y piezas HTTP compartidas: envelope, errores y salud | Completo |

Un módulo no importa a otro. `token` declara el puerto `ClientAuthorizerPort` con lo que necesita, y el caso de uso `authorize-client` de `registry` lo cumple. La raíz de composición los conecta en `src/routers/token/index.ts`.

Las reglas de dependencias entre capas y módulos están en `.dependency-cruiser.js` y se comprueban con `npm run deps`.

## Módulo registry

### Modelo

| Concepto | Descripción | Identificador |
|---|---|---|
| `Application` | Aplicación del grupo. Es cliente si tiene secretos y concesiones, y servidor de recursos si expone servicios | `key`, p. ej. `api-1` |
| `ClientSecret` | Credencial de una aplicación cliente. Solo se guarda el hash | UUID |
| `Service` | Capacidad que expone una aplicación | `scope` = `<applicationKey>:<serviceKey>` |
| `Grant` | Permiso de una aplicación para pedir un scope | `clientKey` + `scope` |

### Reglas

- Las claves de aplicación y de servicio cumplen `^[a-z][a-z0-9-]{2,49}$` y no cambian: forman parte de los scopes y de la audiencia de los tokens.
- Una aplicación tiene como máximo dos secretos activos, lo justo para rotar sin cortes. Los caducados no cuentan y se descartan al crear otro.
- El secreto en claro solo existe en la respuesta que lo crea. Ninguna consulta devuelve hashes.
- Una aplicación o un servicio desactivado no participa en autorizaciones nuevas.
- La aplicación `sso` y sus servicios no se pueden desactivar: nadie podría volver a obtener un token de administración.

### Casos de uso

| Commands | Queries |
|---|---|
| `create-application`, `update-application` | `get-application`, `list-applications` |
| `create-client-secret`, `revoke-client-secret` | `list-services` |
| `register-service`, `update-service` | `list-grants` (por cliente o por scope) |
| `grant-scope`, `revoke-grant` | `authorize-client` |
| `bootstrap-admin` | |

### Autorización de un cliente

`authorize-client` recibe las credenciales y los scopes pedidos, y concede todo o nada:

1. Autentica a la aplicación contra sus secretos activos. Si no existe, está desactivada o no tiene secretos, hace igualmente una verificación de señuelo, para que el tiempo de respuesta no revele qué clientes existen.
2. Exige que todos los scopes sean de una misma aplicación, que será la audiencia del token.
3. Exige que esa aplicación y cada servicio estén activos, y que el cliente tenga una concesión para cada scope.

Un rechazo devuelve `invalid_client` o `invalid_scope` sin más detalle. No distingue un scope inexistente de uno no concedido, para que un cliente no pueda averiguar qué servicios existen.

### Errores

Los commands y las consultas de administración lanzan `RegistryError`, con un `code` que la capa HTTP traducirá a su respuesta (por ejemplo, `APPLICATION_NOT_FOUND` a un 404). `authorize-client` es la excepción: devuelve el rechazo como un resultado tipado, porque es un desenlace normal y porque lo consume otro módulo, que así no necesita conocer los errores de `registry`.

### Escrituras concurrentes

`Application` y `Service` llevan una `version` que sube con cada cambio. El repositorio solo guarda si la versión almacenada es la inmediatamente anterior; si no, la operación falla con `CONCURRENT_UPDATE`. Sin esta comprobación, cambiar el nombre de una aplicación mientras otra persona revoca uno de sus secretos podría devolver a la vida el secreto revocado, porque los secretos se guardan dentro de la aplicación.

Cada aplicación y cada servicio tiene su propia `version`, y son independientes: cambiar un servicio no altera la de su aplicación. Las concesiones no la llevan porque no se modifican, solo se crean y se retiran. Es un dato interno: la API de administración no lo pedirá ni lo mostrará.

### Primer administrador

`bootstrap-admin` registra la aplicación `sso` con los servicios `admin-read` y `admin-write`, y crea una aplicación administradora con ambas concesiones. Se niega si alguna aplicación ya tiene `sso:admin-write`. La concesión de escritura es lo último que guarda, así que se puede repetir si falla a medias.

### Secretos de cliente

`ScryptSecretHasherAdapter` guarda `scrypt$N$r$p$sal$hash`. Como los parámetros van con cada hash, se puede subir el coste sin invalidar los secretos existentes.

### Persistencia

El SSO tiene su propia base de datos MongoDB, que nadie más lee ([ADR de grupo 0001](../../standards/docs/system/decisions/0001-sso-own-database.md)).

| Colección | `_id` | Índices adicionales |
|---|---|---|
| `applications` | Clave de la aplicación | Ninguno. Los secretos van embebidos |
| `services` | Scope | `applicationKey` |
| `grants` | UUID | Único `{ clientKey, scope }`; `scope` |

- `ensureRegistryIndexes` crea los índices que falten y debe ejecutarse antes de aceptar peticiones: sin el índice único podrían guardarse concesiones repetidas.
- La unicidad la garantiza la base de datos, no una consulta previa: `insert` intenta escribir y devuelve `false` si la clave ya existe. Consultar primero dejaría un hueco entre la consulta y la escritura.
- Si MongoDB no responde, `connectMongo` falla a los 5 segundos.

## Módulo token

### Emisión

`issue-access-token` pide la autorización a `ClientAuthorizerPort`, construye el token y lo firma. Si se rechaza al cliente o los scopes, devuelve el mismo `invalid_client` o `invalid_scope` y no firma nada.

El token es un JWT con el perfil de RFC 9068, firmado con `RS256`:

| Campo | Valor |
|---|---|
| `typ` (header) | `at+jwt` |
| `kid` (header) | Clave activa |
| `iss` | `SSO_ISSUER` |
| `sub`, `client_id` | Aplicación cliente |
| `aud` | Aplicación destino, una sola |
| `scope` | Scopes concedidos, separados por espacios |
| `iat`, `exp` | Emisión y caducidad, en segundos |
| `jti` | UUID |

### Verificación

`verify-access-token` protegerá la API de administración, que es una API más del grupo con la audiencia `sso`. Comprueba firma, algoritmo, tipo, emisor, audiencia y vigencia, con 30 segundos de tolerancia de reloj, y después el scope exigido. Devuelve `invalid_token` o `insufficient_scope`, los dos casos de RFC 6750.

### Claves de firma

`SigningKeyFileAdapter` lee al arrancar el archivo indicado en `SSO_SIGNING_KEYS_FILE`:

```json
{ "activeKid": "2026-12", "keys": [{ "kty": "RSA", "alg": "RS256", "kid": "2026-12", "n": "...", "e": "AQAB", "d": "...", "p": "...", "q": "...", "dp": "...", "dq": "...", "qi": "..." }] }
```

- Firma la clave `activeKid` y se publican todas en el JWKS. Durante una rotación, los tokens de la clave anterior valen mientras esa clave siga en el archivo.
- Exige claves RSA privadas de 2048 bits o más, con `kid` único. Si algo no cumple, falla sin citar el contenido del archivo.

## Capa HTTP

`src/server/main.ts` carga la configuración y las claves, conecta con MongoDB, crea los índices y solo entonces escucha. Si algo de eso falla, el proceso termina. `src/routers/` instancia los adaptadores y los casos de uso, y `buildApp` monta el servidor con ellos.

- **Seguimiento.** `codigoSeguimiento` es el identificador de petición de Fastify, así que aparece en todas las líneas de log de esa petición.
- **Errores.** Fuera del protocolo OAuth se responde con el envelope; dentro, con el formato de RFC 6749. En ambos casos un fallo interno se registra completo y al cliente solo se le dice que lo hubo.
- **Origen del envelope.** Cada ruta que usa el envelope declara su `servicio` y su `secuencia` en `config.origin`.
- **Cuerpo de `/oauth/token`.** Solo acepta formularios de hasta 8 KB.
- **Límite de peticiones.** Solo se aplica a `/oauth/token`, donde cada intento cuesta un cálculo de scrypt. Cuenta por IP y en memoria: con varias instancias, el límite efectivo se multiplica por su número.
- **Proxies.** `X-Forwarded-For` se ignora salvo que la conexión llegue de una dirección de `SSO_TRUSTED_PROXIES`. Aceptarlo siempre permitiría esquivar el límite cambiando el header en cada petición.
- **Auditoría.** Cada emisión registra `tokenId` (`jti`), cliente, audiencia y scopes; cada rechazo, el cliente y el motivo. Nunca el token ni el secreto.

`api/openapi.yaml` se genera desde los esquemas de las rutas con `npm run openapi`. Una prueba falla si el archivo no coincide con ellas.

## Pruebas

Las unitarias están en `test/`, con la misma estructura que `src/`. Los casos de uso se prueban contra repositorios en memoria (`test/modules/registry/registry-fixture.ts`) que cumplen el contrato de los puertos.

Ese contrato está escrito como pruebas en `test/modules/registry/repository-contract.ts` y se ejecuta dos veces: contra los repositorios en memoria (`npm test`) y contra MongoDB (`npm run test:integration`). Un cambio en el comportamiento de un repositorio empieza por ahí.

Los endpoints se prueban en `test/server/` con `app.inject`, que pasa la petición a Fastify sin abrir un puerto, y con los repositorios en memoria.

Las de integración necesitan `SSO_TEST_MONGO_URI`, con un usuario que pueda crear y borrar bases de datos. Cada ejecución usa una base nueva, `sso_test_<aleatorio>`, y la borra al terminar.
