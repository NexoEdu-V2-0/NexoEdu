# Convenciones

> ⚠️ Propuesta inicial. Se ajusta con el equipo y se registra aquí.

## Idioma
- Identificadores, nombres de tablas/columnas y endpoints: **inglés**.
- Comentarios y JSDoc dentro del código: **español**.
- Mensajes de commit: **inglés**.
- UI, documentación, planes y ADRs: **español**.
- Commits, PRs y comentarios **sin ninguna marca de Claude** (ni `Co-Authored-By`, ni "Generated with", ni enlaces de sesión).

## Git
- `main` protegida: solo entra por PR revisado.
- Ramas: `feat/NNN-slug`, `fix/NNN-slug`, `chore/slug`, `docs/slug` (NNN = número del plan en `docs/plans/`).
- Commits (Conventional Commits, en inglés): `<type>(<scope>): <summary>`, con ` [NEXOEDU-123]` al final de forma opcional (Jira no está conectado al repo). Tipos: feat, fix, refactor, test, docs, chore. Ámbitos: api, web, shared, db, infra, docs.
- Un commit por tarea del plan. El PR enlaza el plan y, si existe, la historia de Jira.

## Código legible (equipo junior)
- Lo sencillo gana sobre lo ingenioso: si hay dos formas, la más fácil de leer.
- Funciones cortas con un solo propósito; nombres que digan qué hacen (`findActiveMembership`, no `getM`).
- Nada de abstracciones, genéricos o patrones que no se necesiten hoy.
- JSDoc en español en clases, servicios, controladores y funciones públicas: qué hace, parámetros, qué devuelve y qué errores lanza.
- Comentarios en español que expliquen el **porqué** y los pasos no obvios, en especial resolución de tenant, autorización y SQL. No comentar lo evidente.
- Seguir las convenciones oficiales de NestJS, Prisma y Next.js; sin magia propia.
- Cada módulo nuevo con un README corto (o sección en docs) si su flujo no es obvio.

## Backend (NestJS)
- Un módulo por dominio; servicios delgados y repositorios para persistencia.
- `ValidationPipe` global (`whitelist`, `forbidNonWhitelisted`, `transform`). DTOs de entrada y salida en `packages/shared` cuando los use el front.
- Errores: 401 sin sesión, 403 sin permiso, 404 recurso inexistente o no visible, 409 conflicto, 422 regla de negocio, 429 rate limit, 503 tenant no disponible. Nunca devolver `err.message` interno.
- Paginación por cursor en listados; `select` explícito; nada de N+1.
- Logs estructurados con `correlationId`, sin datos personales.

## Frontend (Next.js)
- ⚠️ Supuesto: App Router, TypeScript estricto, cliente API tipado con los DTOs de `packages/shared`.
- Nunca insertar HTML sin escapar (la v1 tenía XSS por `innerHTML`).
- Tokens de diseño de la v1: navy-600 `#142334`, green-500 `#279b48`, yellow-400 `#ffea00`, surface `#f8f9fa`; tipografías Fredoka (títulos) e Inter (UI).

## Portabilidad (ADR 0002)
- Toda URL, credencial, origen CORS, dominio de cookies o clave va en variables de entorno. Cada app tiene su `.env.example` documentado (en español) y valida sus variables al arrancar.
- `apps/api` y `apps/web` tienen su `Dockerfile` (multi-stage, usuario sin root, healthcheck). Next.js con `output: 'standalone'`.
- `docker-compose.yml` en la raíz levanta todo en local (Postgres, Redis, api, web): es también el ensayo del despliegue en la Alcaldía.
- Supabase se usa **solo como PostgreSQL** por `DATABASE_URL`. Prohibido Supabase Auth, Storage, Realtime, Edge Functions o su SDK.
- Next.js sin APIs exclusivas de Vercel (`@vercel/*`, Edge Config, Vercel KV/Blob/Postgres, Vercel Analytics). Solo funciones que funcionen con `next start` o el servidor standalone.
- Render solo ejecuta el contenedor de la API; nada de configuración que solo exista allí.
- Migraciones: `prisma migrate deploy` (Core) y el `TenantMigrationRunner` son un paso de despliegue aparte; la API nunca migra al arrancar.
- Archivos subidos (logos, banners, importaciones): detrás de una interfaz de almacenamiento con implementación en disco local o S3 compatible, elegida por variable de entorno.
- Cron y colas: BullMQ/Redis dentro de nuestra infraestructura, no crons de la plataforma de hosting.

## Pruebas
- Todo cambio en datos de tenant incluye prueba de acceso cruzado A→B.
- No se omiten ni desactivan pruebas para pasar CI.

## Jira
- Historias con criterios de aceptación verificables. Si se porta algo de la v1, la historia dice "Portar X de la v1".
- Proyecto Jira: clave **NEXOEDU**, sprints de 1 semana. Jira no está conectado al repo; la clave en commits y PRs es opcional.
- Revisión de código: CODEOWNERS asigna todo a `inghabith`; el equipo reparte las responsabilidades por persona.
- Título de PR: mismo formato que los commits, `<type>(<scope>): <summary>` (clave de Jira opcional) en inglés (el CI lo valida y, como se mergea con squash, pasa a ser el commit final); la descripción enlaza el plan, sin ninguna marca de Claude.
- ⚠️ Pendiente: flujo de estados del tablero.
