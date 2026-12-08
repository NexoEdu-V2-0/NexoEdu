# Convenciones

> ⚠️ Propuesta inicial. Se ajusta con el equipo y se registra aquí.

## Idioma
- Código, identificadores, nombres de tablas/columnas y endpoints: **inglés**.
- UI, documentación, planes, ADRs, mensajes de commit y PRs: **español**.

## Git
- `main` protegida: solo entra por PR revisado.
- Ramas: `feat/NNN-slug`, `fix/NNN-slug`, `chore/slug`, `docs/slug` (NNN = número del plan en `docs/plans/`).
- Commits (Conventional Commits): `<tipo>(<ámbito>): <resumen> [<CLAVE-JIRA>]`. Tipos: feat, fix, refactor, test, docs, chore. Ámbitos: api, web, shared, db, infra, docs.
- Un commit por tarea del plan. El PR enlaza la historia de Jira y el plan.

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

## Pruebas
- Todo cambio en datos de tenant incluye prueba de acceso cruzado A→B.
- No se omiten ni desactivan pruebas para pasar CI.

## Jira
- Historias con criterios de aceptación verificables. Si se porta algo de la v1, la historia dice "Portar X de la v1".
- ⚠️ Pendiente: clave del proyecto Jira y flujo de estados.
