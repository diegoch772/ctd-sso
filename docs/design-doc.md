# Design doc: SSO

| Campo | Valor |
|---|---|
| Estado | Propuesto |
| Fecha | 2026-12-02 |
| Estándar | v1.0.0 |
| Componente | `sso/` |

## 1. Contexto y problema

Los componentes del grupo bsc se llaman entre sí por HTTP: la API de servicios llama al DAO, y en adelante habrá más APIs que consuman servicios de otras. Hoy no existe un mecanismo común para que la API que recibe una llamada sepa quién la hace ni si tiene permiso.

El control que se necesita no es solo por API sino por servicio. Si `api-1` expone cinco servicios y `api-2` solo debe consumir `servicio-2` y `servicio-4`, cualquier otra llamada de `api-2` a `api-1` tiene que rechazarse, y ese permiso tiene que poder concederse y retirarse sin desplegar ninguna de las dos APIs.

El SSO es el componente que resuelve esto: mantiene el registro de aplicaciones, servicios y permisos, y emite tokens de acceso que cada API valida por su cuenta. En terminología OAuth es un **servidor de autorización** para comunicación entre servicios (*machine-to-machine*). El nombre "SSO" se mantiene como nombre del componente, aunque no hay inicio de sesión de personas.

## 2. Objetivos y fuera de alcance

### Objetivos

1. Emitir tokens de acceso con el flujo **client credentials** de OAuth 2.0 (RFC 6749, sección 4.4).
2. Emitir los tokens como **JWT firmados según RFC 9068**, para que cada API los valide en local sin llamar al SSO.
3. Mantener un **registro** de aplicaciones, de los servicios que expone cada una, de sus credenciales y de las concesiones ("`api-2` puede llamar a `api-1:servicio-2`").
4. Decidir los permisos **al emitir el token**: el token solo lleva los servicios concedidos y vale solo ante una API.
5. Publicar las claves públicas de firma (**JWKS**, RFC 7517) y los metadatos del servidor (RFC 8414).
6. Exponer una **API de administración** para gestionar el registro, protegida por tokens del propio SSO.
7. Permitir la **rotación** de claves de firma y de secretos de cliente sin cortes de servicio.
8. Documentar cómo valida una API los tokens, para que todas lo hagan igual.

### Fuera de alcance

- Usuarios humanos: inicio de sesión, OpenID Connect, flujo authorization code. Si aparecen, requieren un design doc nuevo.
- Autorización de grano fino (por tenant, por registro, por importe). Sigue siendo responsabilidad de cada API.
- Introspección (RFC 7662) y endpoint de revocación (RFC 7009). Ver sección 3.1.
- Autenticación de clientes con mTLS o `private_key_jwt`. Se puede añadir más adelante sin romper el contrato.
- Una librería compartida de validación para las APIs. Ver la pregunta abierta 2.
- Rotación de claves de firma desde la API de administración: en esta versión se hace por configuración.
- Interfaz gráfica de administración.

## 3. Alternativas consideradas

### 3.1 Formato del token: JWT frente a token opaco

| | JWT (RFC 9068) | Opaco con introspección (RFC 7662) |
|---|---|---|
| Validación en la API | Local, con el JWKS cacheado | Una llamada al SSO por validación, mitigable con caché |
| Si el SSO cae | Las APIs siguen validando; solo fallan las peticiones de tokens nuevos | Ninguna API puede validar |
| Retirada de un permiso | Efectiva al caducar el token (como mucho, el TTL) | Inmediata, o tras el TTL de la caché |
| Coste operativo | Custodia y rotación de una clave privada | Caché y credenciales de cada API para introspeccionar |

**Decisión: JWT con TTL de 5 minutos.** Con introspección, el SSO y su base de datos quedarían en el camino de cada llamada entre APIs, y una caída del SSO detendría todo el grupo. Una ventana de 5 minutos para que la retirada de un permiso tenga efecto se considera aceptable. Si una API necesita revocación inmediata, se puede añadir introspección más adelante como complemento, sin cambiar el formato del token.

### 3.2 Algoritmo de firma

- **HMAC (`HS256`), descartado.** Con un secreto compartido, cada API que valida podría también fabricar tokens; una API comprometida comprometería todo el grupo.
- **`ES256` o `EdDSA`, descartados por ahora.** Son igual de seguros y con claves más pequeñas, pero RFC 9068 obliga a soportar `RS256` y es el algoritmo con más compatibilidad (gateways, librerías antiguas).
- **Decisión: `RS256` con claves RSA de 2048 bits o más.**

### 3.3 Persistencia del registro

- **A través del DAO, descartada.** Respeta la regla de que solo el DAO accede a la base de datos, pero crea una dependencia circular (el DAO exige tokens del SSO), añade un salto de red a cada emisión y hace que una caída del DAO impida emitir tokens.
- **Registro declarativo en un archivo versionado, descartada.** No requiere base de datos y deja auditoría en git, pero cada cambio de permisos exige desplegar y los hashes de los secretos quedarían en el repositorio.
- **Decisión: base de datos MongoDB propia del SSO.** El SSO es dueño exclusivo de sus datos y nadie más los lee. Es una excepción a la regla del DAO del mapa del sistema y requiere un ADR de grupo en `standards` (ver la sección 5.2).

### 3.4 Construir frente a usar un producto existente

- **Keycloak** o **Ory Hydra** son servidores de autorización maduros que soportan client credentials y JWT. Se descartan porque cubren mucho más de lo que se necesita (usuarios, federación, flujos interactivos), añaden un runtime y una base de datos relacional que el grupo tendría que operar on-premise, y no permiten aplicar el estándar del grupo (arquitectura, pruebas, envelope, logs) a una pieza central del sistema.
- **Decisión: construirlo.** El alcance se limita a client credentials, la criptografía se delega en `jose` (no se implementa a mano) y se sigue la especificación al pie de la letra. El riesgo de construir un componente de seguridad propio se trata en la sección 5.1.

### 3.5 Cómo indica el cliente la API destino

- **Parámetro `resource` (RFC 8707), descartado en esta versión.** Requiere identificar cada API con una URI y separar audiencia y scope en la petición.
- **Decisión: scopes con prefijo de aplicación, `<aplicación>:<servicio>`.** El SSO deriva la audiencia del prefijo. Si el cliente envía `resource`, se ignora, como exige RFC 6749 para los parámetros no reconocidos.

### 3.6 Scopes pedidos y no concedidos

RFC 6749 (sección 3.3) permite emitir el token con solo la parte concedida o rechazar la petición.

**Decisión: rechazar con `invalid_scope`.** Entre servicios, un error al pedir el token es más fácil de diagnosticar que un `403` posterior en la API destino. Por la misma razón, `scope` es obligatorio: no hay scopes por defecto.

### 3.7 Almacenamiento de los secretos de cliente

- **SHA-256 del secreto, descartado.** Sería suficiente para secretos aleatorios de 256 bits, pero los analizadores SAST lo señalan como hash débil para credenciales y obliga a justificarlo en cada auditoría.
- **argon2id, descartado.** Es la opción recomendada para contraseñas, pero requiere un módulo nativo que complica la instalación en Windows y en la imagen Docker.
- **Decisión: scrypt de `node:crypto`**, con sal aleatoria por secreto y comparación en tiempo constante. No añade dependencias y su coste por verificación es asumible, porque los clientes reutilizan el token durante su vigencia y no piden uno por llamada.

### 3.8 Acceso a MongoDB

- **Mongoose, descartado.** Sus schemas duplicarían la validación, que ya hace TypeBox en la frontera HTTP, y sus modelos tienden a filtrarse como modelos de dominio.
- **Decisión: driver oficial `mongodb`**, con modelos de persistencia y mappers explícitos (sección 2.4 del estándar).

## 4. Diseño propuesto

### 4.1 Contexto

```mermaid
flowchart LR
    ADM[Operador] -->|API de administración| SSO
    C[api-2: cliente] -->|1. POST /oauth/token| SSO
    C -->|2. Bearer token| R[api-1: servidor de recursos]
    R -->|JWKS, al arrancar y ante kid desconocido| SSO
    SSO --> DB[(MongoDB del SSO)]
```

Una aplicación puede ser a la vez cliente (llama a otras) y servidor de recursos (expone servicios). El modelo no distingue tipos de aplicación: lo que hace a una aplicación cliente es tener secretos y concesiones, y lo que la hace servidor de recursos es exponer servicios.

### 4.2 Flujo principal

Ejemplo: `api-1` expone `servicio-1` a `servicio-5`, y `api-2` tiene concedidos `api-1:servicio-2` y `api-1:servicio-4`.

```mermaid
sequenceDiagram
    participant C as api-2
    participant S as SSO
    participant R as api-1
    R->>S: GET /.well-known/jwks.json
    S-->>R: claves públicas (se cachean)
    C->>S: POST /oauth/token<br/>Basic api-2:secreto<br/>scope=api-1:servicio-2 api-1:servicio-4
    S->>S: autentica al cliente, comprueba concesiones, firma el JWT
    S-->>C: 200 access_token, expires_in=300
    C->>R: GET /servicio-2, Bearer token
    R->>R: valida firma, typ, iss, aud, exp; exige api-1:servicio-2
    R-->>C: 200
    C->>R: GET /servicio-3, Bearer token
    R-->>C: 403 insufficient_scope
```

El cliente pide un token por cada API destino, con todos los scopes que necesita de ella, y lo reutiliza hasta poco antes de que caduque (se recomienda renovarlo cuando le quede menos de un minuto).

### 4.3 Modelo de dominio

| Concepto | Descripción | Identificador |
|---|---|---|
| `Application` | Aplicación del grupo. Tiene estado y, si actúa como cliente, secretos. | `key`, p. ej. `api-1` |
| `ClientSecret` | Secreto de una aplicación cliente. Solo se guarda su hash. Como máximo dos activos a la vez, para rotar sin cortes. | UUID |
| `Service` | Capacidad que expone una aplicación. Se publica como scope. | `scope` = `<applicationKey>:<serviceKey>` |
| `Grant` | Concesión: una aplicación cliente puede pedir un scope. | Par `clientKey` + `scope` |
| `AccessToken` | Claims del token emitido. Solo existe en memoria: no se persiste. | `jti` |
| `SigningKey` | Clave de firma con su `kid`. Se carga de la configuración, no de la base de datos. | `kid` |

Reglas:

- `key` de aplicación y de servicio: minúsculas, dígitos y guiones, empieza por letra, de 3 a 50 caracteres (`^[a-z][a-z0-9-]{2,49}$`). Es inmutable: forma parte de los scopes y de la audiencia de los tokens.
- Estados de `Application` y `Service`: `ACTIVE` y `DISABLED`. Un elemento desactivado no participa en emisiones nuevas; los tokens ya emitidos caducan solos.
- No se borra una aplicación ni un servicio que tenga concesiones: primero se retiran las concesiones. Así no quedan concesiones huérfanas, ya que MongoDB no tiene claves foráneas.
- Un `ClientSecret` puede tener fecha de caducidad opcional (`expiresAt`).

### 4.4 Emisión del token

Pasos de `POST /oauth/token`:

1. Valida la petición: `application/x-www-form-urlencoded`, `grant_type=client_credentials`, `scope` presente y sin parámetros repetidos.
2. Autentica al cliente con HTTP Basic (`client_secret_basic`, el método que RFC 6749 obliga a soportar). Busca la aplicación por `client_id` y verifica el secreto contra sus secretos activos y no caducados. Si la aplicación no existe, se ejecuta igualmente una verificación scrypt sobre un hash ficticio, para que el tiempo de respuesta no revele qué `client_id` existen.
3. Analiza los scopes: separados por espacios, sin duplicados, con el formato `<aplicación>:<servicio>` y todos de la **misma aplicación**. Esa aplicación es la audiencia.
4. Comprueba que la aplicación destino y cada servicio existen y están activos, y que existe una concesión para cada scope.
5. Firma el JWT con la clave activa y registra en el log el evento de emisión (`client_id`, `aud`, `scope`, `jti`), nunca el token.

Token emitido:

```
header   { "alg": "RS256", "typ": "at+jwt", "kid": "2026-12" }
payload  {
  "iss": "https://sso.<dominio>",
  "sub": "api-2",
  "client_id": "api-2",
  "aud": "api-1",
  "scope": "api-1:servicio-2 api-1:servicio-4",
  "iat": 1764676800,
  "exp": 1764677100,
  "jti": "5f0c6a2e-8d3b-4f61-9a57-2b7e4c1d9e08"
}
```

Respuesta (RFC 6749, sección 5.1), con `Cache-Control: no-store`:

```json
{
  "access_token": "eyJhbGciOiJSUzI1NiIsInR5cCI6ImF0K2p3dCIsImtpZCI6IjIwMjYtMTIifQ...",
  "token_type": "Bearer",
  "expires_in": 300,
  "scope": "api-1:servicio-2 api-1:servicio-4"
}
```

Errores (RFC 6749, sección 5.2):

| Caso | HTTP | `error` |
|---|---|---|
| Falta `grant_type` o `scope`, parámetro repetido, content type incorrecto | 400 | `invalid_request` |
| `grant_type` distinto de `client_credentials` | 400 | `unsupported_grant_type` |
| Cliente inexistente, desactivado o secreto incorrecto | 401, con `WWW-Authenticate: Basic` | `invalid_client` |
| Scope con formato inválido, de varias aplicaciones, inexistente, desactivado o no concedido | 400 | `invalid_scope` |

Los cuatro casos de `invalid_scope` devuelven el mismo `error_description`, para que un cliente no pueda descubrir qué scopes existen probando.

### 4.5 Validación en las APIs

Cada API valida el token antes de llegar al controlador, con un hook común de Fastify:

1. Extrae el token de `Authorization: Bearer` (RFC 6750). Si falta, responde `401` con `WWW-Authenticate: Bearer`.
2. Verifica la firma con el JWKS del SSO, con `jose` (`createRemoteJWKSet` y `jwtVerify`), fijando `algorithms: ['RS256']`, `typ: 'at+jwt'`, `issuer`, `audience` (su propia `key`) y una tolerancia de reloj de 30 segundos.
3. Si la verificación falla, responde `401` con `error="invalid_token"`.
4. Comprueba que `scope` contiene el scope que la ruta declara en su `config`. Si no, responde `403` con `error="insufficient_scope"`.

El SSO no conoce las rutas HTTP de las APIs: la correspondencia entre scope y endpoint vive en cada API. La guía completa, con código, va en `docs/api-reference.md`.

### 4.6 Claves de firma

- Las claves privadas llegan en un archivo JSON montado como secreto, cuya ruta indica `SSO_SIGNING_KEYS_FILE`:

  ```json
  { "activeKid": "2026-12", "keys": [ { "kty": "RSA", "kid": "2026-12", "alg": "RS256", "n": "...", "e": "AQAB", "d": "...", "p": "...", "q": "...", "dp": "...", "dq": "...", "qi": "..." } ] }
  ```

- El SSO firma con `activeKid` y publica en el JWKS la parte pública de **todas** las claves del archivo.
- Al arrancar valida que el archivo existe, que todas las claves son RSA de 2048 bits o más con `kid` único y que `activeKid` está entre ellas. Si algo falla, no arranca (sección 5 del estándar).
- Un comando de línea de comandos genera claves nuevas en este formato, para no depender de herramientas externas.
- Rotación planificada en tres pasos, cada uno un cambio del archivo y un reinicio escalonado: publicar la nueva sin activarla; esperar al menos el TTL de la caché del JWKS de las APIs y activarla; esperar al menos el TTL del token y retirar la vieja. Rotación de urgencia: retirar la clave comprometida y activar la nueva en un solo paso. El procedimiento detallado va en `docs/operational-onboarding-guide.md`.
- Varias instancias del SSO comparten el mismo archivo de claves.

### 4.7 Secretos de cliente

- Los genera el SSO: 32 bytes aleatorios de `crypto.randomBytes` codificados en base64url. Nunca los elige una persona.
- Se devuelven **una sola vez**, en la respuesta que los crea. Después solo existe su hash scrypt (`scrypt$<N>$<r>$<p>$<sal>$<hash>`).
- Para rotar un secreto se crea uno nuevo (como máximo dos activos), se despliega en el cliente y se revoca el viejo.

### 4.8 API de administración

Protegida por tokens del propio SSO: el SSO se registra a sí mismo como aplicación `sso`, con los servicios `admin-read` y `admin-write`, y valida los tokens de administración igual que cualquier otra API (sección 4.5), con sus claves en memoria. Todas las respuestas usan el envelope del estándar.

| Método | Ruta | Scope | Descripción |
|---|---|---|---|
| `POST` | `/admin/v1/applications` | `sso:admin-write` | Registra una aplicación |
| `GET` | `/admin/v1/applications` | `sso:admin-read` | Lista aplicaciones, paginado |
| `GET` | `/admin/v1/applications/{key}` | `sso:admin-read` | Detalle de una aplicación, sin hashes |
| `PATCH` | `/admin/v1/applications/{key}` | `sso:admin-write` | Cambia nombre, descripción o estado |
| `POST` | `/admin/v1/applications/{key}/secrets` | `sso:admin-write` | Crea un secreto y lo devuelve una sola vez |
| `DELETE` | `/admin/v1/applications/{key}/secrets/{secretId}` | `sso:admin-write` | Revoca un secreto |
| `POST` | `/admin/v1/applications/{key}/services` | `sso:admin-write` | Registra un servicio de la aplicación |
| `GET` | `/admin/v1/applications/{key}/services` | `sso:admin-read` | Lista los servicios de la aplicación |
| `PATCH` | `/admin/v1/applications/{key}/services/{serviceKey}` | `sso:admin-write` | Cambia descripción o estado |
| `POST` | `/admin/v1/applications/{key}/grants` | `sso:admin-write` | Concede un scope a la aplicación |
| `GET` | `/admin/v1/applications/{key}/grants` | `sso:admin-read` | Lista lo que la aplicación puede pedir |
| `DELETE` | `/admin/v1/applications/{key}/grants/{scope}` | `sso:admin-write` | Retira una concesión |
| `GET` | `/admin/v1/grants?scope={scope}` | `sso:admin-read` | Lista quién puede pedir un scope |

**Arranque en frío.** Para obtener el primer token de administración hace falta una aplicación con `sso:admin-write`, que solo se puede crear con un token de administración. Lo resuelve un comando de línea de comandos que se ejecuta dentro del contenedor con acceso a la base de datos: crea la aplicación `sso` con sus servicios si no existen, crea la aplicación administradora indicada con las dos concesiones e imprime su secreto una vez. El comando se niega a actuar si ya existe alguna concesión de `sso:admin-write`, para no convertirse en una puerta trasera.

### 4.9 Endpoints del protocolo

| Método | Ruta | Formato | Especificación |
|---|---|---|---|
| `POST` | `/oauth/token` | OAuth | RFC 6749, 4.4 y 5 |
| `GET` | `/.well-known/jwks.json` | JWK Set | RFC 7517 |
| `GET` | `/.well-known/oauth-authorization-server` | Metadatos | RFC 8414 |
| `GET` | `/health/live` | Envelope | Estándar, 4.4. Solo el proceso |
| `GET` | `/health/ready` | Envelope | Estándar, 4.4. Conexión a MongoDB y claves de firma |

Los tres primeros no usan el envelope: sus formatos los fijan las RFC y las librerías cliente dependen de ellos. Es una excepción a la sección 4.1 del estándar y se registra en el ADR 0001 del componente. Aun así, leen y devuelven el header de `codigoSeguimiento` y lo incluyen en sus logs.

### 4.10 Módulos

```
src/
├── modules/
│   ├── registry/   Aplicaciones, servicios, secretos y concesiones
│   ├── token/      Emisión y verificación de tokens, claves de firma, JWKS y metadatos
│   └── common/     Puertos transversales: reloj, generador de IDs, generador de valores aleatorios
├── routers/        Raíz de composición del servidor HTTP
├── cli/            Raíz de composición de los comandos (claves, arranque en frío)
├── config/
└── server/
```

`cli/` es un segundo punto de entrada, análogo a `server/`: instancia los mismos casos de uso con sus adaptadores y los invoca desde la línea de comandos en lugar de desde HTTP.

Casos de uso:

| Módulo | Commands | Queries |
|---|---|---|
| `registry` | `create-application`, `update-application`, `create-client-secret`, `revoke-client-secret`, `register-service`, `update-service`, `grant-scope`, `revoke-grant`, `bootstrap-admin` | `get-application`, `list-applications`, `list-services`, `list-grants`, `authorize-client` |
| `token` | `issue-access-token` | `verify-access-token`, `get-jwks`, `get-server-metadata` |

Puertos principales:

| Módulo | Puerto | Implementación |
|---|---|---|
| `registry` | `ApplicationRepositoryPort`, `ServiceRepositoryPort`, `GrantRepositoryPort` | Repositorios MongoDB |
| `registry` | `SecretHasherPort` | scrypt de `node:crypto` |
| `token` | `ClientAuthorizerPort` | El caso de uso `authorize-client` de `registry`, conectado en la raíz de composición |
| `token` | `TokenSignerPort`, `TokenVerifierPort` | `jose` |
| `token` | `SigningKeyStorePort` | Archivo de claves |
| `common` | `ClockPort`, `IdGeneratorPort`, `RandomGeneratorPort` | `Date`, `crypto.randomUUID`, `crypto.randomBytes` |

**Comunicación entre módulos.** `issue-access-token` necesita saber si un cliente puede pedir ciertos scopes, y eso pertenece a `registry`. Para no acoplar los módulos, `token` declara en su dominio el puerto que necesita (`ClientAuthorizerPort`: dadas unas credenciales y unos scopes, devuelve el cliente, la audiencia y los scopes autorizados, o un error de dominio). El caso de uso `authorize-client` de `registry` cumple ese contrato, y `routers/` los conecta. Ninguno de los dos módulos importa al otro, y dependency-cruiser puede verificarlo.

### 4.11 Persistencia

Base de datos MongoDB exclusiva del SSO, accedida con el driver oficial.

| Colección | Documento | Índices |
|---|---|---|
| `applications` | `_id` (= `key`), `name`, `description`, `status`, `secrets[]` (`id`, `hash`, `createdAt`, `expiresAt`), `createdAt`, `updatedAt` | `_id` |
| `services` | `_id` (= `scope`), `applicationKey`, `serviceKey`, `description`, `status`, `createdAt`, `updatedAt` | `_id`; `applicationKey` |
| `grants` | `_id` (UUID), `clientKey`, `scope`, `createdAt` | Único `{ clientKey, scope }`; `scope` |

- Los secretos van embebidos en la aplicación porque siempre se leen con ella y son como mucho dos.
- Las claves de firma no se guardan en MongoDB.
- Los índices se crean al arrancar, de forma idempotente.
- Una emisión de token hace tres lecturas: aplicación cliente, servicios pedidos (con `$in`) y concesiones del cliente para esos scopes. Con clientes que reutilizan sus tokens, la carga es baja y no se justifica una caché ni Redis en esta versión.

### 4.12 Configuración

| Variable | Descripción | Obligatoria | Por defecto |
|---|---|---|---|
| `SSO_PORT` | Puerto HTTP | No | `3000` |
| `SSO_ISSUER` | URL pública del SSO; valor de `iss` | Sí | — |
| `SSO_MONGO_URI` | Cadena de conexión a MongoDB | Sí | — |
| `SSO_MONGO_DB` | Nombre de la base de datos | No | `sso` |
| `SSO_SIGNING_KEYS_FILE` | Ruta del archivo de claves de firma | Sí | — |
| `SSO_TOKEN_TTL_SECONDS` | Vida de los tokens, entre 60 y 3600 | No | `300` |
| `SSO_TOKEN_RATE_LIMIT` | Peticiones por minuto e IP a `/oauth/token` | No | `60` |
| `SSO_LOG_LEVEL` | Nivel de log de Pino | No | `info` |

La configuración se valida con TypeBox al arrancar.

### 4.13 Seguridad operativa

- Pino con `redact` sobre `authorization`, `client_secret`, `access_token`, `secret` y `hash`.
- Límite de peticiones en `/oauth/token` con `@fastify/rate-limit`, contra fuerza bruta de secretos y contra el coste de scrypt como vector de denegación de servicio.
- TLS obligatorio en todos los endpoints (RFC 6749, sección 10.9). Dónde termina el TLS se documenta en `docs/deployment.md`.
- Ningún endpoint devuelve hashes de secretos ni claves privadas.

## 5. Riesgos y preguntas abiertas

### 5.1 Riesgos

| Riesgo | Impacto | Mitigación |
|---|---|---|
| Filtración de la clave privada de firma | Quien la tenga emite tokens válidos para cualquier API | Archivo montado como secreto con permisos mínimos; procedimiento de rotación de urgencia ensayado; TTL corto |
| Error de seguridad por construir un componente propio | Tokens emitidos o aceptados indebidamente | Alcance mínimo (solo client credentials); criptografía en `jose`; pruebas de todos los casos de rechazo; revisión de seguridad antes de producción |
| Validación incoherente en las APIs | Una API acepta tokens que debería rechazar (sin comprobar `aud`, confiando en `alg`) | Guía con código en `api-reference.md`; ver la pregunta abierta 2 |
| Retirada de permisos no inmediata | Un cliente retirado puede seguir llamando hasta 5 minutos | Aceptado (sección 3.1); TTL configurable |
| Desfase de relojes entre servidores | Tokens rechazados recién emitidos o aceptados ya caducados | NTP en todos los servidores; tolerancia de 30 segundos en la validación |
| Caída de MongoDB | No se emiten tokens nuevos; los vigentes siguen valiendo y el JWKS se sigue sirviendo desde memoria | Reintentos del cliente; `/health/ready` refleja el estado de la conexión |
| Límite de peticiones por instancia | Con varias instancias, el límite efectivo se multiplica | Aceptable en esta versión; un almacén compartido para el límite se valorará si hace falta |

### 5.2 Preguntas abiertas

1. **Identificadores del envelope y header de seguimiento.** El mapa del sistema tiene pendientes los valores de `appId` y `servicio` del SSO y el nombre del header de `codigoSeguimiento`. Se deciden en la sesión de grupo.
2. **Librería de validación compartida.** Si cada API implementa la validación de la sección 4.5, hay riesgo de que diverjan. Una librería npm del grupo lo evitaría, pero sería un componente nuevo con su propio ciclo de versiones. Se decide a nivel de grupo.
3. **Excepción a la regla del DAO.** La base de datos propia del SSO requiere un ADR de grupo en `standards` y actualizar el mapa del sistema.
4. **Cómo se autentica el DAO.** Si el DAO valida los tokens del SSO con el JWKS, no hay dependencia circular. Queda por confirmar en su design doc.
5. **Políticas de caducidad.** Periodicidad de rotación de las claves de firma (se propone 90 días) y si los secretos de cliente deben caducar por defecto (se propone un año).
6. **Auditoría.** Esta versión deja la auditoría en los logs (emisiones y cambios de administración, con `codigoSeguimiento`). Falta confirmar si se exige una colección de auditoría persistente.
7. **URLs por ambiente.** Valor de `SSO_ISSUER` en cert, pre y pro.

## 6. Plan de implementación

1. **Repositorio y herramientas.** Inicializar git, `package.json` con los scripts del perfil Node.js, TypeScript `strict` con `NodeNext`, ESLint, Prettier, Jest con ESM, dependency-cruiser, jscpd, `.env.example` y la configuración validada al arrancar.
2. **ADRs.** ADR 0001 del componente (formatos OAuth en lugar del envelope). Propuesta del ADR de grupo sobre la base de datos propia, para la sesión de grupo.
3. **Dominio y aplicación de `registry`.** Modelos, reglas, puertos y casos de uso con pruebas unitarias.
4. **Dominio y aplicación de `token`.** Claims, emisión, verificación, JWKS y metadatos, con pruebas unitarias. Incluye todos los casos de rechazo de las secciones 4.4 y 4.5.
5. **Infraestructura.** Repositorios MongoDB con mappers e índices, adaptadores de scrypt, `jose` y archivo de claves. Pruebas de integración contra una base de datos de pruebas, en `test/integration/`.
6. **HTTP.** Endpoints del protocolo, API de administración, hook de autenticación, envelope, `codigoSeguimiento`, rate limit y OpenAPI generado.
7. **Línea de comandos.** Generación de claves y arranque en frío.
8. **Documentación.** README, `api-reference.md` (con la guía de validación para las APIs), `technical-documentation.md`, `operational-onboarding-guide.md` (registro de una API de principio a fin y rotación de claves) y `deployment.md`.
9. **Revisión de seguridad** antes del primer despliegue en pre.
