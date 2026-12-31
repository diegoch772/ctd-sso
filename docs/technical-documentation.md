# Documentación técnica

Describe el estado actual del código. Los principios de arquitectura están en el [estándar del grupo](../../standards/README.md); aquí solo se explica cómo se aplican en el SSO.

## Responsabilidades y límites

El SSO es un servidor de autorización OAuth 2.0 para llamadas entre aplicaciones. Decide si una aplicación puede consumir un servicio de otra.

No gestiona usuarios ni inicios de sesión, no conoce las rutas HTTP de las APIs (la correspondencia entre scope y endpoint vive en cada API) y no autoriza por datos de la petición, como un tenant o un registro concreto.

## Módulos

| Módulo | Responsabilidad | Estado |
|---|---|---|
| `registry` | Aplicaciones, servicios, secretos de cliente y concesiones | Dominio y casos de uso |
| `token` | Emisión y verificación de tokens, claves de firma, JWKS y metadatos | Pendiente |
| `common` | Puertos transversales: reloj, identificadores y valores aleatorios | Puertos |

Un módulo no importa a otro. Cuando `token` necesite autorizar a un cliente declarará su propio puerto, y la raíz de composición lo conectará con el caso de uso `authorize-client` de `registry`.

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

Los commands y las consultas de administración lanzan `RegistryError`, con un `code` que la capa HTTP traducirá a su respuesta. `authorize-client` es la excepción: devuelve el rechazo como un resultado tipado, porque es un desenlace normal y porque lo consume otro módulo, que así no necesita conocer los errores de `registry`.

### Escrituras concurrentes

`Application` y `Service` llevan una `version` que sube con cada cambio. El repositorio solo guarda si la versión almacenada es la inmediatamente anterior; si no, la operación falla con `CONCURRENT_UPDATE`. Sin esta comprobación, cambiar el nombre de una aplicación mientras otra persona revoca uno de sus secretos podría devolver a la vida el secreto revocado, porque los secretos se guardan dentro de la aplicación.

### Primer administrador

`bootstrap-admin` registra la aplicación `sso` con los servicios `admin-read` y `admin-write`, y crea una aplicación administradora con ambas concesiones. Se niega si alguna aplicación ya tiene `sso:admin-write`. La concesión de escritura es lo último que guarda, así que se puede repetir si falla a medias.

## Pruebas

Las unitarias están en `test/`, con la misma estructura que `src/`. Los casos de uso se prueban contra repositorios en memoria (`test/modules/registry/registry-fixture.ts`) que cumplen el contrato de los puertos, incluida la comprobación de versión.
