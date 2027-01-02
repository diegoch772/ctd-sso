# SSO

Decide qué aplicación del grupo bsc puede consumir qué servicio de otra, y lo acredita con tokens de acceso que cada API valida por su cuenta.

> En desarrollo. El SSO emite tokens y publica sus claves. Faltan la API de administración y la línea de comandos, así que todavía no hay forma de registrar aplicaciones ni de generar las claves de firma desde fuera del código.

## Documentación

| Documento | Contenido |
|---|---|
| [Design doc](docs/design-doc.md) | Diseño inicial, alternativas descartadas y plan de implementación |
| [Guía de consumo](docs/api-reference.md) | Cómo pedir un token y cómo validarlo en una API |
| [OpenAPI](api/openapi.yaml) | Contrato formal, generado desde las rutas |
| [Documentación técnica](docs/technical-documentation.md) | Módulos, modelo, reglas y casos de uso |
| [Decisiones](docs/decisions/) | ADRs del componente |
| [Mapa del sistema](../standards/docs/system-map.md) | Relación con el resto de componentes del grupo |

## Arquitectura

```mermaid
flowchart LR
    C[Aplicación cliente] -->|1. credenciales y scopes| SSO
    SSO -->|2. token| C
    C -->|3. token| R[API destino]
    R -.->|claves públicas| SSO
    SSO --> DB[(MongoDB del SSO)]
```

## Stack tecnológico

| Tecnología | Versión | Categoría |
|---|---|---|
| Node.js | 24 | Runtime |
| TypeScript | 6.0 | Lenguaje |
| Fastify | 5 | HTTP |
| TypeBox | 1 | Validación |
| MongoDB (driver oficial) | 8 | Persistencia |
| jose | 6 | JWT y JWKS |
| Jest | 30 | Pruebas |

TypeScript se queda en la 6.0 hasta que `ts-jest` y `typescript-eslint` admitan la 7.

## Resumen de API

| Módulo | Método | Ruta |
|---|---|---|
| `token` | `POST` | `/oauth/token` |
| `token` | `GET` | `/.well-known/jwks.json` |
| `token` | `GET` | `/.well-known/oauth-authorization-server` |
| `common` | `GET` | `/health/live` |
| `common` | `GET` | `/health/ready` |

## Variables de entorno

| Variable | Descripción | Obligatoria | Por defecto |
|---|---|---|---|
| `SSO_ISSUER` | URL pública del SSO, sin barra final. Es el emisor de los tokens | Sí | |
| `SSO_MONGO_URI` | Cadena de conexión a MongoDB | Sí | |
| `SSO_SIGNING_KEYS_FILE` | Ruta del archivo con las claves privadas de firma | Sí | |
| `SSO_MONGO_DB` | Nombre de la base de datos | No | `sso` |
| `SSO_PORT` | Puerto HTTP | No | `3000` |
| `SSO_TOKEN_TTL_SECONDS` | Vida de los tokens, de 60 a 3600 | No | `300` |
| `SSO_TOKEN_RATE_LIMIT` | Peticiones de token por minuto e IP | No | `60` |
| `SSO_TRUSTED_PROXIES` | IP o rangos CIDR de los proxies delante del SSO, separados por comas. Sin ella, el límite de peticiones cuenta a todos los clientes de un proxy como uno solo | No | |
| `SSO_LOG_LEVEL` | Nivel de log de Pino | No | `info` |

El servidor no arranca si falta una variable obligatoria o alguna tiene un valor inválido.

## Inicio rápido

Requiere Node.js 24. Con nvm, `nvm install` lee la versión de `.nvmrc`.

```bash
npm ci
```

Copia `.env.example` como `.env`, ajusta los valores y arranca en desarrollo:

```bash
cp .env.example .env
npm run dev
```

| Comando | Qué hace |
|---|---|
| `npm run check` | Todas las comprobaciones: tipos, lint, formato, dependencias, duplicación y pruebas unitarias |
| `npm test` | Pruebas unitarias con cobertura (mínimo 90 %) |
| `npm run test:integration` | Pruebas de integración. Necesitan `SSO_TEST_MONGO_URI` |
| `npm run openapi` | Regenera `api/openapi.yaml`. Hace falta al cambiar una ruta |
| `npm run format` | Aplica el formato |
| `npm run build` | Compila a `dist/` |
| `npm start` | Ejecuta lo compilado |
