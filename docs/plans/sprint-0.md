# Sprint 0 — Fundaciones (miércoles 9 a domingo 13 de diciembre de 2026)

**Objetivo del sprint:** dejar la base sobre la que se construye todo: reglas del repo funcionando, entorno local de un comando, lint y pruebas en CI, el modelo de datos aprobado (ERD), el esquema Core migrado en las tres bases (local, CI y Supabase), los catálogos cargados, la estrategia de Prisma por colegio **probada** y el sistema de diseño listo para que S1 construya pantallas.

**Por qué importa para S1:** en S1 cinco personas escriben auth, multitenancy y pantallas al mismo tiempo. Si al terminar S0 no hay ERD, esquema Core, paquete `shared`, ESLint/Jest y componentes base, cada uno inventará los suyos y en S2 nada encaja.

Documentos de referencia: [`contratos.md`](contratos.md) (secciones 2, 3.1, 3.2, 4, 6.1, 9, 10, 11) los ADR 0001–0004 y el ADR 0011 (web en React + Vite).

## Estado al iniciar (9 dic)

- Ya hecho: rama `develop`, ruleset de `main` y `develop`, CI (lint, typecheck, test, build y título del PR), esqueleto NestJS + web (el 9 dic la web pasó de Next.js a React + Vite, ADR 0011), Dockerfiles, `docker-compose.yml`, despliegue funcionando (Vercel `nexoedu-ashen.vercel.app` + Render `nexoedu-api.onrender.com` + Supabase), workflow que migra y despliega.
- Ya hecho también (8–9 dic, PR #5, #6 y #12): README en inglés; Swagger con usuario y contraseña (se apaga en producción sin credenciales); comodín de CORS limitado a `[a-z0-9-]` con pruebas; CodeQL, dependency review, `pnpm audit` en CI, `minimumReleaseAge` de 3 días, `SECURITY.md` y checklist de seguridad en la plantilla de PR.
- Falta: ESLint no existe (el CI corre `lint` sin scripts); las pruebas de la API usan `node:test` con TypeScript nativo de Node, que **no soporta decoradores** de NestJS (no sirve para probar servicios ni e2e); no hay modelos Prisma ni `packages/shared`.

## Tareas

### T0.1 — HU-01 Reglas del repo y CI (Habith) · NEXOEDU-13 · 2 pts

- **Qué falta:** confirmar que el CI bloquea de verdad con el primer PR real (T0.3 de Daniel), cambiar la rama por defecto del repo a `develop` (Settings → General), y activar a mano Dependabot alerts, Dependabot security updates y secret scanning con push protection (Settings → Code security). Esto último es parte de HU-71, pero conviene hacerlo ya.
- **Además (orquestación):** ya hecho el 9 dic: plan aprobado (PR #13), reasignaciones decididas, subtareas de los "adelantos" creadas en Jira, Daniel y José asignados y Sprint 0 iniciado. Queda revisar los PR del sprint.
- **Hecho cuando:** un PR con lint roto queda bloqueado; un PR con título inválido falla; `develop` es la rama por defecto.

### T0.2 — HU-02 Swagger protegido y cierre del despliegue (Daniel) · NEXOEDU-14 · 5 pts

> **Ya implementado en el PR #6** (basic auth en `/docs` y `/docs-json`, apagado en producción sin credenciales, pruebas). Habith ya cargó `SWAGGER_USER` y `SWAGGER_PASSWORD` en Render (9 dic). Lo que queda: verificar `/docs` (401 sin credenciales) y `/health` en Render, y cerrar la historia en Jira. Los pasos de abajo quedan como referencia de lo que se hizo.

- **Depende de:** nada. **Bloquea:** nada (cierra la historia).
- **Cómo:**
  1. En `src/config/env.ts` agregar `swaggerUser` y `swaggerPassword` (desde `SWAGGER_USER`, `SWAGGER_PASSWORD`). Si `swaggerEnabled` y `NODE_ENV=production` y falta alguna, lanzar error al arrancar.
  2. En `src/swagger.ts`, antes de `SwaggerModule.setup`, montar un middleware de autenticación básica sobre `/docs` y `/docs-json` (`app.use(['/docs', '/docs-json'], basicAuth)`). Escribirlo a mano con `crypto.timingSafeEqual` (10–15 líneas, comentado) en `src/common/middleware/basic-auth.middleware.ts`; no agregar dependencia.
  3. Documentar las dos variables en `apps/api/.env.example` y en `render.yaml` (`sync: false`).
  4. Prueba unitaria de `loadConfig` para el caso "Swagger encendido en producción sin credenciales → error".
  5. Cargar `SWAGGER_USER` y `SWAGGER_PASSWORD` en Render (hecho por Habith el 9 dic).
- **Hecho cuando:** `GET https://nexoedu-api.onrender.com/docs` sin credenciales responde 401 y con credenciales muestra Swagger; `/health` sigue respondiendo.
- **No tocar:** CORS (es HU-12, S1).

### T0.3 — HU-03 Entorno local, lint y pruebas base (Daniel) · NEXOEDU-15 · 3 pts

- **Depende de:** nada. **Bloquea:** todos los PR del sprint (deben pasar lint y test). **Va primero.**
- **Cómo:**
  1. **ESLint (flat config) + Prettier en la raíz:** `eslint.config.mjs` con `typescript-eslint` (recomendado), `eslint-config-prettier`; para `apps/web` agregar `eslint-plugin-react-hooks` y `eslint-plugin-react-refresh` (las reglas que trae la plantilla de Vite). Reglas mínimas: `no-console` en `warn` (excepto `main.ts` y scripts), `@typescript-eslint/no-explicit-any` en `error`, `no-restricted-imports` que prohíba importar `PrismaClient` desde `generated/` fuera de `src/core/prisma` y `src/tenant-platform` (regla de HU-19 adelantada). `.prettierrc` con `singleQuote: true`, `printWidth: 100`, `trailingComma: 'all'`.
  2. Scripts `lint` en `apps/api`, `apps/web` y (cuando exista) `packages/shared`; `pnpm format` y `pnpm format:check` en la raíz.
  3. **Jest en la API:** `jest.config.ts` con `ts-jest`, `testRegex: '.*\\.spec\\.ts$'`, raíz `src`. Script `test`. Pasar las pruebas existentes de `test/env.test.ts` (`node:test`) a `src/config/env.spec.ts` sin perder ningún caso. Motivo: el TypeScript nativo de Node no soporta los decoradores de NestJS, así que `node:test` no sirve para servicios ni e2e; un solo runner es más simple para el equipo.
  4. **Vitest en la web:** ya viene con el esqueleto (config en `vite.config.ts`, script `test` y pruebas de `src/lib/health.ts`). Falta agregar `jsdom` y `@testing-library/react`, cambiar `test.environment` a `'jsdom'` y sumar una prueba de ejemplo de un componente simple.
  5. `docker-compose.yml`: dejar claro en comentarios que para desarrollar basta `docker compose up db` (y luego `pnpm dev`), y que `docker compose up --build` levanta todo como en un servidor.
  6. **README (en inglés):** sección "Getting started in 10 minutes": requisitos (Node 22, pnpm 10 con `corepack enable`, Docker), clonar, `pnpm install`, copiar `.env.example`, `docker compose up db`, `pnpm --filter api db:migrate:core`, `pnpm dev`. Sección "Common Windows issues" (finales de línea, WSL2, puertos ocupados).
  7. Comentar cada variable de los `.env.example`.
  8. Sesión de onboarding de 30 minutos (después del daily del jueves 10): las cinco personas corren el proyecto en su máquina.
- **Contrato que deja:** `pnpm lint`, `pnpm test`, `pnpm format` funcionan en la raíz; patrón de pruebas `*.spec.ts` (API) y `*.test.tsx` (web).
- **Hecho cuando:** CI en verde ejecutando lint y test reales; las cinco personas confirman en el daily del viernes 11 que corren el proyecto.

### T0.4 — HU-05 ERD de Core y tenant (Jorge) · NEXOEDU-17 · 5 pts

- **Depende de:** nada. **Bloquea:** T0.5 (Daniel necesita la parte Core aprobada el **jueves 10**), S1 HU-08 (tablas tenant).
- **Punto de partida:** [`contratos.md` §3](contratos.md). Jorge **valida y completa** ese modelo; no empieza de cero. Si quiere cambiar algo del contrato, lo propone en su PR y Habith decide.
- **Cómo:**
  1. Inventario de las 17 tablas de la v1 (`NexoEDU-Capstone-Project/Database_Structure` y `project-files/contexto/nexoedu-v1-estado-actual.md`): una tabla con columnas `Tabla v1 | Destino v2 (migrada / rediseñada / descartada) | Schema | Motivo`. Ojo: `credentials`, `people`, `personal_contacts` tienen datos sensibles; no copiar datos, solo estructura.
  2. Revisar las 45 reglas de negocio RN-001…RN-045 de la v1 y marcar cuáles siguen vigentes y en qué tabla o servicio se cumplen.
  3. Dibujar el ERD en **Mermaid** (`erDiagram`) dentro de `docs/data-model.md`, separado en dos diagramas: `public` y `tenant_<hex>`. Cada tabla con PK, FK, UNIQUE y tipos. Mermaid se ve en GitHub y se versiona como texto.
  4. Diccionario de datos en el mismo archivo: por tabla, para qué sirve y qué datos personales contiene (sirve para HU-72 y la Ley 1581).
  5. ADR `docs/decisions/0005-modelo-de-datos.md` con la plantilla `_TEMPLATE.md`: qué va en Core, qué va en tenant, por qué catálogos en `public`, UUID, documento único global, y una sola membresía activa por usuario con historial (diferencia con el PDF: sin selector de colegio; ver `contratos.md §3.2.1`).
  6. Revisión con todo el equipo (15 min después del daily del viernes 11).
- **Entregas por fecha:** **jueves 10, 6 p. m.:** PR borrador con el diagrama `public` para que Daniel arranque. **viernes 11:** PR completo (tenant + inventario + ADR) listo para revisión.
- **Hecho cuando:** las cuatro casillas de criterios de HU-05 se cumplen y el ADR 0005 está en `develop`.

### T0.5 — HU-06 Esquema Prisma Core y primera migración (Daniel) · NEXOEDU-18 · 5 pts

- **Depende de:** T0.3 (lint/test), diagrama `public` de T0.4 (jueves 10). Puede empezar el miércoles con `contratos.md §3.2` como borrador. **Bloquea:** T0.6 (semillas), todo S1.
- **Cómo:**
  1. Reorganizar Prisma: mover `prisma/schema.prisma` a `prisma/core/schema.prisma` con `output = "../../src/generated/core"`. Renombrar `prisma.config.ts` a `prisma.core.config.ts` (schema `prisma/core/schema.prisma`, migraciones `prisma/core/migrations`, `url: DIRECT_URL`).
  2. Escribir los modelos de `contratos.md §3.2` marcados **[S0]** y sus enums, con `@@map`/`@map` a `snake_case`, `@db.Uuid`, `@db.Timestamptz(3)`, índices y UNIQUE. El `CHECK` de `schema_name` y el índice único parcial `UNIQUE (user_id) WHERE status = 'ACTIVE'` de `tenant_memberships` van editando el SQL de la migración generada (Prisma no los genera solos) y se comenta por qué.
  3. Generar la migración `0001_core_init` con `prisma migrate dev --config prisma.core.config.ts --name core_init` y revisar el SQL: nada de extensiones ni funciones de Supabase.
  4. Renombrar `PrismaService` a `CorePrismaService` en `src/core/prisma/` (mover `PrismaModule` también, como `@Global()`), con JSDoc en español. Actualizar `HealthController`.
  5. Scripts en `apps/api/package.json`: `db:generate` (`prisma generate --config prisma.core.config.ts`), `db:migrate:core` (`prisma migrate deploy --config prisma.core.config.ts`), `db:migrate:core:dev`. Quitar `db:migrate:deploy` y actualizar quien lo use: `.github/workflows/deploy-api.yml`, la etapa `migrator` del `Dockerfile`, `docker-compose.yml`, `docs/deploy.md`, README.
  6. CI: agregar al workflow `ci.yml` un servicio `postgres:17-alpine` y el paso `pnpm --filter api db:migrate:core` con `DIRECT_URL` del servicio, **antes** de los tests. (Así S1 ya tiene base de datos en CI para las e2e.)
  7. Verificar en local con `docker compose up db` y, tras el merge, que el workflow "Deploy API" migra Supabase en verde.
- **Contrato que deja:** tablas Core de S0, `CorePrismaService`, scripts `db:generate`, `db:migrate:core`, Postgres en CI.
- **Hecho cuando:** `prisma migrate deploy` crea las tablas en local, en CI y en Supabase; el SQL no usa nada propio del proveedor; `/health` sigue en verde en Render.
- **No tocar:** modelos tenant (S1), auth (S1).

### T0.6 — HU-07 Catálogos, geografía y endpoint de catálogos (Oscar datos y seed, Daniel endpoint) · NEXOEDU-19 · 3 pts

- **Depende de:** T0.5 para correr el seed (puede preparar los datos desde el miércoles). **Bloquea:** formularios de S1/S2 (selector localidad → barrio), validaciones de la carga masiva.
- **Cómo:**
  1. Extraer de los CSV de la v1 (`Database_Structure/CSV para insercion de datos/`) **solo** localidades, barrios, tipos de documento, géneros y grados. **Prohibido** abrir o copiar `credentials.csv` o cualquier archivo con personas.
  2. Limpiar: nombres con mayúscula inicial y tildes correctas, sin espacios dobles, barrios sin duplicados, cada barrio con su localidad. Guardar como JSON en `apps/api/prisma/seed/data/` (`localities.json`, `neighborhoods.json`, `document-types.json`, `genders.json`, `grades.json`). Agregar un `README.md` en esa carpeta con la fuente y la fecha.
  3. `apps/api/prisma/seed/seed.ts`: usa `CorePrismaService` (o el cliente Core generado con el adaptador pg) y `upsert` por clave natural, así correrlo dos veces no duplica nada. Imprime los conteos al final. Script `db:seed` (`tsx prisma/seed/seed.ts`).
  4. Verificar conteos: 5 localidades, 187 barrios. Si los datos de la v1 no dan 187, reportarlo en el daily con la diferencia.
  5. **(Daniel, después de T0.5)** `src/core/catalogs/`: `CatalogsModule`, `CatalogsRepository`, `CatalogService` (`getAll()` con caché en memoria y `assertValid()`, ver `contratos.md §7`) y `CatalogsController` con `GET /catalogs` (`@Public()` cuando exista; en S0 todo es público). Tipos de respuesta en `@nexoedu/shared/catalogs.ts`.
  6. (Daniel) Prueba unitaria de `assertValid` (barrio que no pertenece a la localidad → error).
  7. Agregar `pnpm --filter api db:seed` al workflow "Deploy API" después de migrar.
- **Hecho cuando:** criterios de HU-07 cumplidos, `GET /catalogs` responde en Render.

### T0.7 — Paquete `@nexoedu/shared` (Oscar) · subtarea adelantada de HU-60

- **Depende de:** T0.3 (lint). **Bloquea:** S1 completo. **Va el miércoles 9.**
- **Cómo:**
  1. `packages/shared/package.json` (`name: "@nexoedu/shared"`, `main: dist/index.js`, `types: dist/index.d.ts`, scripts `build: tsc -p tsconfig.json`, `dev: tsc -p tsconfig.json --watch`, `lint`, `typecheck`, `test`), `tsconfig.json` (CommonJS, `declaration: true`, `strict: true`).
  2. Archivos de S0 según `contratos.md §2.3`: `roles.ts` (`Role` como objeto `as const` + tipo), `errors.ts` (`ErrorCode` con los códigos base y `ApiErrorBody`), `pagination.ts` (`PageQuery`, `PageResult<T>`), `catalogs.ts`, `index.ts`. Todo con JSDoc en español.
  3. Agregar `"@nexoedu/shared": "workspace:*"` a `apps/api` y `apps/web`. La API y la web consumen la versión compilada (`dist/`): después de clonar o de cambiar `shared` hay que correr `pnpm --filter @nexoedu/shared build` una vez; con `pnpm dev` el script `dev` de `shared` lo recompila solo. Documentarlo en el README del paquete y en CONTRIBUTING.
  4. Verificar que `pnpm build` compila `shared` antes que `api` y `web` (`pnpm -r` sigue el orden de dependencias del workspace).
  5. **Verificar en Vite** que la web importa `Role` tanto con `pnpm --filter web dev` como con `pnpm --filter web build`. Como `shared` es CommonJS y está enlazado en el workspace, Vite puede no pre-empaquetarlo en dev. Si falla, agregar en `vite.config.ts` `optimizeDeps: { include: ['@nexoedu/shared'] }` (y, si el build también falla, `build.commonjsOptions.include: [/shared/, /node_modules/]`) con un comentario que explique por qué. Ver la guía de Vite sobre dependencias enlazadas en monorepos.
  6. Actualizar los Dockerfiles: copiar `packages/shared/package.json` en la etapa de dependencias y `packages/shared` antes de compilar, **en los dos** (`apps/api/Dockerfile` y `apps/web/Dockerfile`; hoy el de la web no lo copia). `--filter api...` y `--filter web...` ya incluyen las dependencias del workspace.
- **Hecho cuando:** la API y la web importan `Role` desde `@nexoedu/shared` (en dev y en build), las dos imágenes Docker construyen y el CI pasa.

### T0.8 — HU-70 Spike de Prisma con schemas dinámicos (Jorge) · NEXOEDU-305 · 3 pts

- **Depende de:** nada técnico (usa su propia carpeta). **Bloquea:** S1 HU-08 y HU-19 (si el spike falla, S1 cambia de estrategia antes de empezar).
- **Hipótesis a probar (estrategia por defecto de `contratos.md §4.1`):** un mismo cliente generado desde un `schema.prisma` de tenant, instanciado una vez por schema con `new PrismaPg({ connectionString }, { schema: 'tenant_alpha' })`, consulta solo las tablas de ese schema, incluso a través del pooler de transacciones de Supabase.
- **Cómo:**
  1. Carpeta `apps/api/spikes/prisma-dynamic-schema/` con su propio `schema.prisma` mínimo (tabla `students(id, name)`), su `README.md` y scripts `tsx`. No se importa desde `src/`.
  2. Base local (Docker) y la de Supabase de pruebas (con schemas `tenant_spike_alpha` y `tenant_spike_beta` que se **borran al terminar**; avisar a Habith antes de crearlos).
  3. Prueba 1 — aislamiento: insertar "Ana (alpha)" en alpha y "Beto (beta)" en beta con el mismo cliente generado; leer con cada cliente; el de Core (`public`) no ve ninguno.
  4. Prueba 2 — concurrencia: 500 consultas alternadas y en paralelo (`Promise.all`) contra ambos schemas por el **pooler de transacciones (6543)** y por el **de sesión (5432)**; contar respuestas mezcladas (debe ser 0). Activar `log: ['query']` y confirmar que el SQL sale calificado (`"tenant_spike_alpha"."students"`).
  5. Prueba 3 — migraciones: generar una migración en el schema de desarrollo y aplicarla a los dos schemas con `prisma migrate deploy` usando la URL con `?schema=tenant_spike_alpha` (y beta). Confirmar que cada schema tiene su propia `_prisma_migrations`. Si `?schema=` no funciona con `prisma.config.ts` en Prisma 7, probar el plan B: el runner lee los `migration.sql` y los ejecuta en una transacción con `SET LOCAL search_path` sobre una conexión **dedicada** (no compartida), registrando en una tabla propia.
  6. Medir: memoria y conexiones con 20 clientes de colegio abiertos (`TENANT_DB_POOL_MAX=2`).
  7. ADR `docs/decisions/0006-estrategia-prisma-tenants.md`: estrategia elegida, resultados (tabla con números), límites (máximo de clientes en caché, conexiones), y qué cambia en HU-08 y HU-19. Actualizar `contratos.md §4` si cambia algo.
  8. Actualizar en Jira la descripción de HU-08 y HU-19 con la estrategia.
- **Hecho cuando:** criterios de HU-70 cumplidos, ADR 0006 en `develop`, schemas de prueba borrados de Supabase.
- **Si falla todo:** avisar a Habith el mismo día. Plan C: `$queryRaw` con nombres calificados generados por un helper (más trabajo en S1, hay que replanear).

### T0.9 — HU-58 Sistema de diseño (José) · NEXOEDU-70 · 5 pts

- **Depende de:** T0.3 (lint), T0.7 (para importar tipos, opcional). **Bloquea:** todas las pantallas de S1.
- **Cómo:**
  1. **Miércoles 9:** dos propuestas de paleta derivadas del logo y de la identidad v1 (`navy-600 #142334`, `green-500 #279b48`, `yellow-400 #ffea00`, `surface #f8f9fa`), con mejores tonalidades: escala 50–950 por color, contraste AA verificado (texto normal ≥ 4.5:1). Entregar como imagen o página simple; **Habith elige el jueves 10**.
  2. Tailwind v4 en `apps/web` con el plugin `@tailwindcss/vite`, tokens en `src/index.css` con `@theme` (colores, tipografías Jost para títulos y Source Sans 3 para UI con `@fontsource-variable/jost` y `@fontsource-variable/source-sans-3`, radios, sombras, espaciado). La franja tricolor de Barranquilla como componente `BrandStripe`. *(Cambio aprobado por Habith el 11 dic: antes eran Fredoka e Inter; paleta y tipografía siguen el MIV 2024. Ver ADR 0013 y `docs/design-system.md`.)*
  3. Inicializar **shadcn/ui** siguiendo su guía para Vite (pide el alias `@/` → `src/` en `tsconfig.json` y `vite.config.ts`; copia los componentes a `src/components/ui/`) y adaptar a los tokens: `Button`, `Input`, `Select`, `Table` (+ paginación), `Dialog` (modal), `Toaster` (sonner), `Card`, `Badge`, `Skeleton`, `EmptyState`, `FormField` (label + error), `FreshnessChip` (verde/amarillo/rojo con texto, no solo color, para accesibilidad).
  4. Página `/design-system` (`src/pages/DesignSystemPage.tsx`, registrada en `src/router.tsx`) que muestra todos los componentes con sus variantes. En producción puede quedar (no tiene datos), pero sin enlace en el menú.
- **Contrato que deja:** componentes en `src/components/ui/` con props tipadas y JSDoc; tokens en `src/index.css`. Nadie crea botones o inputs propios en S1 en adelante.
- **Hecho cuando:** criterios de HU-58 cumplidos y la vitrina se ve en el preview de Vercel.
- **No tocar:** `apps/api`.

## Calendario y orden de merge

| Día | Habith | Jorge | Oscar | José | Daniel |
|---|---|---|---|---|---|
| Mié 9 | Plan, reasignaciones y Jira (hecho) · rama por defecto y Code security | Inventario v1 + ERD public | T0.7 shared (PR) | Dos paletas | T0.3 lint/test (PR, **primero**) · T0.2 (solo verificar) |
| Jue 10 | Elige paleta; revisa PR | ERD public (PR borrador 6 p. m.) | Limpia catálogos | Tokens + Tailwind | T0.5 arranca · onboarding |
| Vie 11 | Revisa ERD con el equipo | ERD tenant + ADR 0005 (PR) · spike arranca | Seed (espera T0.5) | Componentes base | T0.5 (PR) |
| Sáb 12 | Revisa PR | Spike pruebas 2 y 3 | Seed (PR) | Componentes + vitrina | `/catalogs` · despliegue verde |
| Dom 13 | Review del sprint + planning S1 | ADR 0006 (PR) | Verifica conteos en Supabase | Vitrina (PR) | Apoyo a Oscar con el seed |

Orden de merge obligatorio: **T0.3 → T0.7 → T0.4 (public) → T0.5 → T0.6 → T0.4 (final) → T0.9 → T0.8.**

## Entregables que consume el Sprint 1 (criterio de salida)

- [ ] `pnpm lint`, `pnpm test`, `pnpm format:check` funcionan y corren en CI con Postgres.
- [ ] `@nexoedu/shared` publicado en el workspace con `Role`, `ErrorCode`, `PageResult`, tipos de catálogos.
- [ ] Tablas Core de S0 migradas en local, CI y Supabase; `CorePrismaService` en `src/core/prisma`.
- [ ] Catálogos cargados (5 localidades, 187 barrios) y `GET /catalogs` funcionando.
- [ ] ERD aprobado (`docs/data-model.md`) + ADR 0005.
- [ ] Estrategia de tenant probada + ADR 0006 (o plan B decidido por Habith).
- [ ] Componentes base en `apps/web/src/components/ui` y tokens en `apps/web/src/index.css`.
- [x] Swagger con usuario y contraseña en Render (9 dic).

## Riesgos y qué hacer

| Riesgo | Señal | Acción |
|---|---|---|
| El spike falla con el pooler de transacciones | Respuestas mezcladas o error en la prueba 2 | Usar el pooler de sesión (5432) para los clientes de colegio en pruebas y documentarlo; en la Alcaldía no hay pooler. Decide Habith el domingo 13. |
| Los datos de barrios de la v1 están incompletos | Conteo ≠ 187 | Completar con la fuente oficial de la Alcaldía; mientras tanto seguir con lo que hay. |
| ERD se retrasa | Sin PR el jueves 10 | Daniel migra con `contratos.md §3.2` tal cual; los cambios del ERD van en una segunda migración. |
| José o Daniel sin acceso a Jira | — | Habith asigna en Jira cuando entren; el trabajo sigue con este plan. |
