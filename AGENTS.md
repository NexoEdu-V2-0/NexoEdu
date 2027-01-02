# AGENTS.md: reglas para cualquier IA que trabaje en NexoEdu v2

Este archivo lo leen solas las herramientas de IA que abren el repo (Claude Code lo carga desde `CLAUDE.md`; Copilot, Cursor, Codex y otras lo leen directamente). Resume las reglas del proyecto para que no haya que pegar el XML en cada conversación.

- Si algo de aquí choca con [`docs/plans/contratos.md`](docs/plans/contratos.md), **manda `contratos.md`** y hay que avisar a Habith para corregir este archivo.
- Para hacer una tarea concreta del sprint, además de este archivo se usa el XML de la persona: `docs/plans/agents/sprint-N/<nombre>.xml` (pasos, archivos, criterios y qué no tocar de esa tarea).
- Responde en **español**. Identificadores y mensajes de commit en **inglés**.

> **Sin marcas de IA en ninguna parte del repo.** Ninguna IA (Claude, Copilot, Cursor, Codex, ChatGPT…) puede aparecer como autora o coautora: nada de `Co-Authored-By` de una IA, autor `Claude` o `noreply@anthropic.com`, "Generated with …", enlaces de sesión ni firmas de herramientas en commits, títulos o descripciones de PR, comentarios en GitHub, código ni documentos. El trabajo lo firma la persona que usa la IA. El CI lo revisa en cada PR (workflow `No AI marks`) y un PR con marcas no se mergea. Detalle en la §14.

> **Antes de cualquier otra petición, aplica el flujo de la §18** (orquestador y ejecutores; cerrar los hilos que no lo sigan y avisar por qué).

---

## 1. Qué es el proyecto

NexoEdu v2.0 es una plataforma multi-colegio para que la **Alcaldía de Barranquilla** (Secretaría de Educación) mantenga actualizados los datos de estudiantes y egresados mediante **campañas**, con indicadores por colegio y distritales. Es la reescritura de NexoEdu v1, portando su lógica (ADR 0001). También es el proyecto integrador del equipo.

- **Equipo junior de 5 personas.** Todo el código debe poder explicarlo cualquiera del equipo en la sustentación.
  - Habith: Scrum Master, datos y analítica, revisa y aprueba los PR.
  - Jorge: datos y analítica, apoyo backend. Oscar: datos y analítica; apoyo frontend en S0-S1 y apoyo backend desde S2.
  - José: frontend (desde el 14 dic, **todo** el frontend de S2 a S4). Daniel: backend.
- **Calendario:** sprints de una semana (S0 9-13 dic, S1 14-20, S2 21-27, S3 28 dic-3 ene, S4 4-9 ene). Code freeze el 6 de enero de 2027; sustentaciones desde el 10 de enero.
- **Jira:** proyecto `NEXOEDU`. Las historias se llaman HU-NN y sus claves son `NEXOEDU-n`.
- **Alcance (ADR 0004):** solo colegios. Roles: `SUPER_ADMIN` (global), `INSTITUTION_ADMIN` y `STUDENT` (por colegio). Egresado es un **estado** del estudiante, no un rol. No hay docentes ni padres como usuarios.

## 2. Qué leer antes de escribir código

> **Antes de leer, trae lo último de `develop`.** El plan y los contratos cambian mientras vamos trabajando, así que antes de leer `contratos.md`, `sprint-N.md` o tu XML, y antes de empezar cada tarea, corre `git checkout develop && git pull`. Si ya estás en tu rama, rebásala: `git fetch origin && git rebase origin/develop`. Si tu IA trabaja fuera del repo (por ejemplo ChatGPT en el navegador), descarga los archivos de `develop` en GitHub justo antes de la tarea; nunca le pases una copia vieja que tengas guardada.

| Archivo | Para qué |
|---|---|
| [`docs/plans/contratos.md`](docs/plans/contratos.md) | **Fuente única de verdad**: carpetas, tablas, enums, endpoints, tipos compartidos, errores, variables de entorno, scripts, ADR reservados. Si algo no está ahí, **no lo inventes: pregunta.** |
| `docs/plans/sprint-N.md` | Tareas del sprint (T<sprint>.<n>), dependencias, día a día, **orden de merge** y criterio de salida. |
| [`docs/plans/guia-frontend.md`](docs/plans/guia-frontend.md) | Si tocas `apps/web`: cómo conecta cada pantalla con la API y por qué (resumen de `contratos.md` para el front). |
| [`docs/plans/agents/_common.xml`](docs/plans/agents/_common.xml) | Versión completa de estas reglas (con ejemplos de comentarios). |
| [`docs/context/ARCHITECTURE.md`](docs/context/ARCHITECTURE.md), [`STACK.md`](docs/context/STACK.md), [`DEBT.md`](docs/context/DEBT.md) | Arquitectura resumida, versiones y decisiones abiertas. |
| [`docs/decisions/`](docs/decisions/) | ADR aceptados (hoy 0001 a 0019). Un ADR aceptado manda sobre cualquier opinión, incluida la tuya. |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | Ramas, commits, PR y definición de terminado. |
| [`docs/deploy.md`](docs/deploy.md) | Cómo se despliega (Vercel, Render, Supabase) y por qué hay dos URLs de base de datos. |

Orden de autoridad cuando hay dudas: **ADR aceptado > `contratos.md` > `sprint-N.md` > `docs/context/` > el PDF de arquitectura > este archivo.** Si encuentras una contradicción entre ellos o con el código, **detente y repórtala**; no decidas tú. Ejemplo conocido: `docs/context/STACK.md` menciona la cabecera `X-Tenant-Id` como selector, pero `contratos.md §5.1` dice que el colegio sale de la membresía y que `X-Tenant-Id` solo se acepta en S4 para el superadmin con acceso contextual. Vale lo de `contratos.md`.

> **Frontend:** desde el 9 dic la web es una SPA de **React + Vite** desplegada en Vercel (ADR 0011). No hay Next.js en el proyecto. Si algún documento todavía menciona Next.js, ignora esa parte y avísale a Habith.

## 3. Forma de trabajar

1. **Primero un plan corto**: pasos, archivos que vas a crear o tocar y cómo lo vas a probar. Espera la aprobación de la persona antes de escribir código.
2. **Haz solo la tarea pedida.** No refactorices, no renombres, no "mejores" código ajeno, no actualices dependencias que la tarea no pide. Si quieres proponer otra librería, estructura o contrato, se pregunta a Habith antes.
3. Si la tarea depende de algo que aún no está en `develop`, construye contra el contrato de `contratos.md` con datos simulados y deja un TODO con la tarea que lo completa: `// TODO(T1.3): usar AuthService real`.
4. **Un PR por tarea.** Si pasa de ~1000 líneas (sin contar el lockfile ni migraciones generadas), divídelo.
5. Antes de abrir el PR deben pasar en local: `pnpm lint`, `pnpm typecheck`, `pnpm test` y `pnpm build`.
6. **Una HU, un dueño.** Cada historia y todas sus subtareas son de una sola persona. Si una historia tiene back y pantalla, se parte: la HU de back conserva la clave y su pantalla es la HU hermana con sufijo F (por ejemplo HU-14 y HU-14F). La primera subtarea de cada HU de back es publicar el contrato (tipos en `@nexoedu/shared` y fila en `contratos.md`) el primer día del sprint; la HU F arranca contra ese contrato con datos simulados.
7. **Traspasos entre personas.** Si tu HU arranca sobre lo que dejó otra persona, el punto de partida es lo que ya está mergeado en `develop`: un servicio exportado (`contratos.md §7` y §7.1), una fila de `contratos.md §6.2` o un estado de datos (por ejemplo, un lote `VALID`). Lee la sección "Traspasos" de tu `sprint-N.md` y el bloque `<starts-from>` de tu XML: dicen qué entrega quién, cuándo y con qué reglas. Usa esos servicios sin modificarlos; si te falta algo, pídeselo al dueño. Si lo que recibes no está mergeado el día acordado, trabaja contra el contrato con datos simulados y deja un TODO con la tarea, como en el punto 3.

## 4. Stack

| Capa | Tecnología |
|---|---|
| Monorepo | pnpm 10 (workspaces), **sin Turborepo**: los scripts de la raíz usan `pnpm -r`. Node 24, TypeScript 6.0 strict. **Nunca `npm` ni `yarn`.** |
| API (`apps/api`) | NestJS 12, Prisma 7 con `@prisma/adapter-pg`, PostgreSQL 17, class-validator, `@nestjs/swagger`, Vitest + supertest (Vitest con `unplugin-swc` porque NestJS 12 es solo ESM y Jest no lo carga; reemplazó a Jest en S0). JWT con `@nestjs/jwt` y guards propios, Argon2id. |
| Web (`apps/web`) | SPA con Vite + React 19 + TypeScript, React Router (`createBrowserRouter`), desplegada en Vercel (ADR 0011; no agregues Next.js). Tailwind v4 con `@tailwindcss/vite`, componentes shadcn/ui en `src/components/ui`, TanStack Query, react-hook-form + zod, sonner, lucide-react, Vitest. Recharts y Leaflet + react-leaflet (GeoJSON local y teselas de OpenStreetMap) solo en S4. |
| Compartido (`packages/shared`, `@nexoedu/shared`) | Solo tipos, enums, constantes y funciones puras. **Sin dependencias** (ni Nest, ni React, ni Prisma). |
| Colas | BullMQ + Redis (desde S2). En pruebas, Redis es Render Key Value; en local y en la Alcaldía, un contenedor `redis`. **Opcional**: la API debe arrancar sin Redis. |
| Tareas programadas | `@nestjs/schedule` dentro de la API (métricas, recordatorios). En pruebas se corren a mano porque Render Free se duerme. |
| Proxy inverso (Alcaldía) | Nginx. |
| Correo | `MailService` con adaptadores `console` · `smtp` (Mailpit en local) · `brevo` (API HTTP, porque Render Free bloquea SMTP). |
| Archivos (S3) | `StorageService` (`src/infrastructure/storage`) con adaptadores `local` (volumen de Docker, Alcaldía) y `s3` (S3 estándar; en pruebas Supabase Storage por protocolo S3, bucket privado y URLs firmadas). Solo ese adaptador importa `@aws-sdk/client-s3`. Imágenes validadas y sin EXIF con `sharp` (ADR 0012 y 0016). |

**Prohibido:** el paquete npm `xlsx` (usar `exceljs`), Passport, Supabase JS y cualquier servicio de Supabase que no sea Postgres (Auth, Storage, RLS de Supabase, Data API, Edge Functions), salvo Storage por el protocolo S3 estándar (ADR 0016), APIs exclusivas de Vercel o Render, otro ORM o query builder distinto de Prisma, otra librería de UI distinta de shadcn/ui, Next.js, Turborepo, Playwright u otras pruebas e2e en navegador, Caddy, workflows programados de GitHub y monitores externos como UptimeRobot.

Para agregar una dependencia: `pnpm --filter <app> add <paquete>`. Que esté mantenida y sin alertas de seguridad.

## 5. Estructura del monorepo

```
apps/api/        API NestJS (Dockerfile propio)
apps/web/        Web React SPA (Dockerfile propio)
packages/shared/ Tipos compartidos front/back (llega en S0, tarea T0.7)
docs/            plans/ (contratos, sprints, XML por persona), context/, decisions/ (ADR), deploy.md
.github/         CI, plantillas de PR e issues, rulesets, CODEOWNERS
docker-compose.yml  db + migrate + api + web, igual que en un servidor propio
render.yaml      Servicio de la API en Render
deploy/alcaldia/ Compose de producción, proxy nginx y .env de ejemplo para la Alcaldía (ADR 0010)
```

El repo arrancó como un esqueleto (8 dic). Desde la tarea T0.5 (HU-06), el schema `public` vive en `apps/api/prisma/core/` (con `prisma.core.config.ts`) y se usa por `CorePrismaService` en `src/core/prisma/`. La estructura **objetivo** completa, carpeta por carpeta y con el sprint en que nace cada una, está en `contratos.md §2`. Crea los archivos donde dice ahí, no en otro lugar.

## 6. Arquitectura (ADR 0003)

**Monolito modular en capas, multitenant por schema.** Una sola aplicación NestJS; nada de microservicios, ni arquitectura hexagonal o clean completa.

- **Capas:** `Controller` (HTTP, DTO, Swagger, **sin lógica**) → `Service` (reglas de negocio, **sin Prisma**) → `Repository` (Prisma, **sin reglas**). Cada capa solo llama a la de abajo.
- **Módulos por dominio** en `src/core/` (lo que vive en `public`), `src/tenant-platform/` (la maquinaria multitenant), `src/modules/` (estudiantes, campañas, cargas, indicadores…) y `src/infrastructure/` (correo, colas, alertas, observabilidad). Un módulo usa otro **solo** por los servicios que ese módulo exporta. Nunca importes el repositorio de otro módulo.
- **Lógica compleja** (elegibilidad de campañas, semáforo de vigencia, validación de la carga masiva, diff del historial) va en **funciones puras** en archivos `*.rules.ts`, con pruebas unitarias.
- **Prisma solo a través de `CorePrismaService`** (schema `public`) **o `TenantPrismaFactory`** (schema del colegio). Prohibido `new PrismaClient()` fuera de `src/core/prisma` y `src/tenant-platform`.

### Multitenancy

- Un schema `public` (Core: usuarios, colegios, membresías, perfiles de estudiante, auditoría, catálogos, métricas) y un schema `tenant_<hex>` **por colegio**, todos con la misma estructura y hermanos entre sí (no anidados). El nombre se valida con `^tenant_[0-9a-f]{12}$`.
- **El colegio siempre sale de la membresía del usuario** (`RequestContext`), **nunca** de un parámetro, body o cabecera que mande el cliente. El frontend jamás envía el `schemaName`.
- **Nunca `SET search_path`** en una conexión compartida. Estrategia confirmada (ADR 0006): un `PrismaClient` por schema con `PrismaPg({ connectionString, max }, { schema })`, cacheado con límite. Los clientes de colegio usan `DATABASE_URL` (pooler 6543), nunca `DIRECT_URL`.
- Sin contexto de colegio se **falla cerrado** (se deniega). Nada de estado global tipo `currentTenant`.
- No hay FK entre schemas: el vínculo con `public.users` es por UUID y se valida en el servicio.
- Las métricas distritales no consultan todos los schemas en vivo: un proceso programado publica agregados en tablas de `public`.

### Reglas de datos que no se negocian

- **Una sola membresía activa por usuario** (`contratos.md §3.2.1`). `tenant_memberships` guarda historial, con índice único parcial `WHERE status = 'ACTIVE'`. Un traslado de colegio = cerrar la membresía actual (`ended_at`, `end_reason = TRANSFER`) y abrir otra. Lo hacen los colegios, no el superadmin: el anterior lo retira y el nuevo lo matricula con su documento (ADR 0017). No hay selector de colegio. El superadmin se marca con `users.is_super_admin`.
- **Documento del estudiante único en todo el sistema**: `UNIQUE` en `public.student_profiles.document_number`, y además se valida dentro del archivo de carga y contra la base. Solo dígitos y letras, sin puntos ni espacios.
- **Correo** en minúsculas y sin espacios, único en `public.users`.
- **Carga masiva todo o nada** (ADR 0004): plantilla fija Excel/CSV, validación previa; si una fila falla no se guarda nada y se devuelven los errores por fila.
- **Consentimiento** (Ley 1581): el menor lo da su acudiente desde la cuenta del estudiante; el mayor de edad consiente solo. Los registros de consentimiento y la auditoría solo se agregan; nunca se editan ni se borran.
- **Graduados**: campaña del sistema que nace con cada colegio (por migración tenant con `INSERT … ON CONFLICT`), visible solo para grado 11 marcado "por graduarse".
- Estados = enums de Prisma (espejados en `@nexoedu/shared`); catálogos = tablas en `public`.

## 7. Reglas de la API

- Rutas **sin prefijo** (`/auth/login`). El navegador siempre llama a `/api/...` en el mismo dominio del front, y algo en medio lo manda a la API quitando `/api`: en local, el proxy de Vite (`vite.config.ts`); en Vercel, el rewrite de `apps/web/vercel.json`; en Docker y en la Alcaldía, el nginx del contenedor de la web. Así la cookie de sesión queda en el dominio del front.
- **Todo endpoint es privado por defecto.** Se abre con `@Public()`, se restringe con `@Roles()` y, si usa datos del colegio, lleva `@TenantScoped()`. Orden de guards: Throttler → JwtAuth → Roles → Tenant → Consent.
- **DTO con class-validator que implementa el tipo compartido**: `class CreateStudentDto implements CreateStudentRequest`. `ValidationPipe` global con `whitelist` y `forbidNonWhitelisted` (rechaza campos extra).
- **Errores** siempre con el cuerpo `ApiErrorBody`: `{ statusCode, code, message (en español), correlationId, details }`. Nunca stack traces ni nombres de tablas. Los `ErrorCode` nuevos se agregan en `packages/shared/src/errors.ts` en el mismo PR.
- Listas **paginadas en el servidor**: `page`, `pageSize` (máximo 100), `search`, `sort` → `PageResult<T>`.
- Si un estudiante pide datos que no son suyos: **404, no 403** (así no puede adivinar qué ids existen).
- **Swagger** en cada endpoint: `@ApiTags`, `@ApiOperation` en español y tipos de respuesta.
- Las acciones sensibles llaman `AuditService.log()`. Nunca guardes contraseñas, tokens ni datos personales en `metadata` ni en logs.
- JSON en `camelCase`; fechas ISO 8601 en UTC; fechas sin hora como `YYYY-MM-DD`. Edad y "días desde la última actualización" se calculan con la fecha de `America/Bogota`.
- Sesión: access token JWT corto (solo en memoria en el front) + refresh token rotatorio en la cookie `nx_refresh` (`HttpOnly`, `Secure`, `SameSite=Strict`). Detalle en `contratos.md §5`.

## 8. Reglas de la web

- La web es una **SPA de React**, no Next.js: no hay código de servidor ni Server Components. Todo lo que llega al navegador es público, así que ahí no van secretos.
- Todas las rutas se declaran en un solo lugar, `src/router.tsx` (`createBrowserRouter`). Cada página es un componente `XxxPage.tsx` en `src/pages/`. Las privadas van como hijas de `RequireAuth` → `AppLayout` (`src/routes/`, `src/layouts/`); `RequireAuth` al cargar intenta `POST /api/auth/refresh` y si no hay sesión manda a `/login?redirectTo=<ruta>`. Es solo experiencia de usuario: la seguridad real la pone la API.
- El navegador llama a la API **solo con `apiFetch`** (`src/lib/api/client.ts`) en rutas `/api/...`. Nunca `fetch` directo ni la URL de Render.
- Datos con TanStack Query desde `src/features/<dominio>/api.ts`. Formularios con react-hook-form + zod, tipados con el tipo de `@nexoedu/shared` (`z.ZodType<CreateStudentRequest>`).
- Solo componentes de `src/components/ui` y tokens de `src/index.css` (`@theme`). No crees botones, inputs ni colores propios.
- **Prohibido `dangerouslySetInnerHTML` e `innerHTML`.** El texto de usuarios se muestra como texto.
- Cada pantalla nueva se registra en `src/router.tsx` (y en el menú del layout si aplica) y funciona en **360 px** de ancho.
- Toda pantalla con datos tiene estado de carga (`Skeleton`), vacío (`EmptyState`) y error (`toastApiError`).
- Textos de la interfaz en español.

## 9. Portabilidad (ADR 0002)

Hoy las pruebas corren en **Vercel** (web), **Render** (API en Docker) y **Supabase** (PostgreSQL, y Storage solo por el protocolo S3, ADR 0016). Producción será el servidor de la Alcaldía. Todo tiene que poder mudarse sin reescribir nada:

- Web y API en **Docker** (un `Dockerfile` por app). La web es el `dist` de Vite servido por nginx, que además hace de proxy de `/api/`. Tiene que funcionar igual en `docker compose up`, en Vercel + Render + Supabase y en los servidores de la Alcaldía.
- **Configuración solo por variables de entorno.** En la API se leen **únicamente** en `apps/api/src/config/env.ts`; en la web, el navegador no lee variables: `API_URL` solo la usan `vite.config.ts` (desarrollo) y la plantilla de nginx del contenedor (se resuelve con `envsubst` al arrancar). Si algún día hace falta una variable pública, va como `VITE_*` y se lee solo en `src/config/env.ts`; nunca secretos, porque terminan en el navegador. Toda variable nueva va, en el mismo PR, en el `.env.example` de la app, en `render.yaml` (si aplica) y en la tabla de `contratos.md §9`.
- **PostgreSQL estándar.** Permitido: `plpgsql` para triggers, `gen_random_uuid()`, arreglos, `jsonb`. Prohibido: extensiones que no traiga Postgres y cualquier función o API de un proveedor.
- **Migraciones con el CLI de Prisma**, como paso aparte del despliegue. **La API nunca migra al arrancar.** Orden en cada despliegue: migrar Core → seed → migrar tenants → `roles.sql` (ADR 0009, con `psql`) → desplegar la API.
- Dos URLs de base de datos: `DATABASE_URL` (pooler de transacciones, la usa la API) y `DIRECT_URL` (pooler de sesión, la usan migraciones y provisioning). En un Postgres propio pueden ser la misma.
- Todo PR que agregue infraestructura (Redis, cron, colas, archivos) debe funcionar en `docker compose up` **y** explicar en el PR cómo se configura en Render.

## 10. Comandos

| Comando | Qué hace |
|---|---|
| `pnpm install` | Instala todo el workspace (Node 24, pnpm 10). |
| `pnpm dev` | Levanta API (puerto 3001) y web (puerto 3000) en paralelo con `pnpm -r`. |
| `pnpm lint` · `pnpm typecheck` · `pnpm test` · `pnpm build` | Lo mismo que corre el CI (`pnpm -r` en cada paquete). Deben pasar antes del PR. |
| `pnpm format` · `pnpm format:check` | Prettier: formatea el código o solo revisa el formato (el CI corre `format:check`). Los `.md` no se formatean. |
| `docker compose up --build` | Todo en local como en un servidor: Postgres 17, migraciones, API y web. |
| `pnpm --filter api db:generate` | Genera los clientes de Prisma. |
| `pnpm --filter api db:migrate:core` | Migraciones del schema `public` (reemplaza a `db:migrate:deploy` desde HU-06). |
| `pnpm --filter api db:migrate:tenant:dev` | Crea una migración tenant contra `tenant_000000000000` en local (S1). |
| `pnpm --filter api db:migrate:tenant:new <nombre>` | Crea una migración tenant ya envuelta en el `DO` (S2, ADR 0015). |
| `pnpm --filter api db:check:tenant-migrations` | Revisa que toda migración tenant tenga el `DO` (ADR 0015); el CI lo corre. |
| `pnpm --filter api db:migrate:tenants` | Runner: aplica migraciones tenant a todos los colegios registrados (S1). |
| `pnpm --filter api db:seed` | Catálogos y superadmin, idempotente (S0). `db:seed:demo` llega en S3. |
| `pnpm --filter api test:e2e` | Pruebas e2e con Postgres real, incluida la suite de aislamiento (S1). Desde HU-73 necesita el cliente `psql`. |
| `pnpm --filter api metrics:run` | Calcula las métricas a mano, igual que el cron de la API (S3). |
| `pnpm --filter api names:format` | Corrige las mayúsculas de los nombres guardados antes de HU-80; solo guarda con `--apply` (S5). |
| `pnpm --filter api reminders:run` | Manda a mano el recordatorio semanal, igual que el cron `REMINDERS_CRON` (S4). |
| `pnpm --filter api documents:purge` | Borra a mano los documentos de campañas vencidos, igual que el cron `DOCUMENT_PURGE_CRON` (S5, ADR 0019). |
| `pnpm --filter api mfa:disable <correo>` | Soporte: quita el MFA de un superadmin que perdió el celular y le cierra las sesiones (S4). |

Algunos scripts aún no existen: nacen en la tarea que indica `contratos.md §10`. Si un script no está en el `package.json`, no lo reemplaces con otro comando sin preguntar.

### Migraciones

- Nunca edites una migración ya mergeada. Única excepción: una migración tenant que falló y no se aplicó en ningún colegio (ADR 0015).
- Cada migración tenant nueva va dentro de `DO $migration$ BEGIN … END $migration$;` (ADR 0015). Créala con `pnpm --filter api db:migrate:tenant:new <nombre>`, que la envuelve sola; el CI (`db:check:tenant-migrations`) rechaza una sin el `DO`. Dentro del bloque no hay `SELECT` suelto (usa `PERFORM`), y agregar un valor a un enum y usarlo van en dos migraciones.
- Cambios destructivos en dos pasos (expand-contract): agregar, migrar datos y quitar en otro PR.
- Los SQL de tenant **no** llevan nombre de schema (nada de `"tenant_x".`); el schema lo pone el runner. Revisa el SQL generado antes de subirlo.
- Si dos PR generan migraciones a la vez, el segundo en mergear regenera la suya sobre `develop` actualizado.
- `prisma migrate dev` solo en local, nunca contra Supabase ni la Alcaldía.

## 11. Estilo de código

- **Sencillo y legible para un equipo junior**: funciones cortas con un solo propósito, nombres claros, sin abstracciones genéricas ni patrones avanzados innecesarios. Prefiere lo obvio a lo ingenioso.
- Identificadores (variables, funciones, clases, tablas, rutas) en **inglés**. Comentarios, JSDoc, mensajes de error al usuario y textos de la interfaz en **español**.
- **JSDoc en español** en toda función, clase o método exportado: qué hace, parámetros, qué devuelve y qué errores lanza.
- **Comentarios humanos**, como los escribiría alguien del equipo explicándole a un compañero. Explican el **porqué** de lo que no es obvio, no repiten el código. Si un comentario no aporta, no lo pongas.

  ```ts
  // Mal: robótico y obvio
  // Esta función se encarga de realizar la validación del documento del estudiante.

  // Bien: explica el porqué
  // Ojo: el mismo documento no puede existir en otro colegio. Por eso
  // consultamos public y no solo el schema de este colegio.
  const taken = await this.identity.findTakenDocuments(numbers);
  ```

- Sin `any` (usa `unknown` y valida).
- **TypeScript 6.0** (no 7 todavía: typescript-eslint necesita la API de TS 6). En los `tsconfig` usa `moduleResolution: "bundler"` (o `nodenext`), nunca `node`/`node10`; no uses `baseUrl` (los alias van en `paths`), `ignoreDeprecations`, `outFile` ni `target: es5`. Declara `types` a mano, porque TS 6 ya no carga solos todos los `@types`. Usa `namespace`, nunca `module Foo {}`, e imports JSON con `with { type: 'json' }`, no `assert`.
- Base de datos en `snake_case` con `@@map`/`@map`; modelos Prisma en `PascalCase`, campos en `camelCase`; IDs `uuid`.
- Respeta Prettier y ESLint del repo sin desactivar reglas.

## 12. Seguridad (OWASP Top 10:2025)

- Cada criterio de seguridad de la historia de Jira es parte de la definición de terminado, no un extra.
- **Nunca** subas `.env`, secretos, tokens, contraseñas, dumps ni datos reales de personas (la v1 lo hizo). Datos de prueba siempre ficticios.
- SQL crudo solo con `$queryRaw` / `$executeRaw` y plantilla etiquetada. **Prohibido `$queryRawUnsafe`** y concatenar texto en SQL. El nombre de schema solo entra por el helper validado de `tenant-platform`.
- Un id no es autorización: verifica que el registro pertenece al colegio y al usuario.
- Tokens aleatorios de 32 bytes con `crypto.randomBytes`; en la base solo su hash SHA-256. Contraseñas con Argon2id.
- Las exportaciones son Excel (.xlsx) con `exceljs`, armadas con `buildXlsxSheet` (`src/common/utils/xlsx-sheet.ts`): el texto de usuarios se escribe como celda de texto, nunca como fórmula. Si algún día se exporta un CSV, sus celdas pasan por `csvEscape` (las que empiezan por `=`, `+`, `-` o `@` se escapan).
- Todo PR que toque datos de un colegio agrega su caso en `apps/api/test/isolation.e2e-spec.ts` (HU-20).
- Errores sin detalles internos; ante una falla, se deniega el acceso.
- Datos de menores (Ley 1581 de 2012): mínimos campos necesarios, auditoría de accesos y cambios, claves de caché siempre con el id del colegio.

Ver también [`SECURITY.md`](SECURITY.md) y la sección *Security checklist* de la plantilla de PR.

## 13. Pruebas

- Funciones puras: unitarias con casos borde. Servicios: unitarias con el repositorio simulado. Endpoints: e2e con supertest contra Postgres real (`apps/api/test`).
- Cada criterio de aceptación de la historia tiene al menos una prueba automática o un paso manual descrito en el PR.
- Web con Vitest. No hay Playwright ni pruebas en navegador: los flujos los cubren las e2e de la API.
- **Nunca** desactives, saltes ni borres una prueba para que el CI pase.

## 14. Git, commits y PR

- **Ramas** desde `develop` actualizado: `feat/<número-jira>-<slug>` (ej. `feat/22-login-jwt`), `fix/<número>-<slug>`, `chore/<slug>`, `docs/<slug>`, `ci/<slug>`. `hotfix/<slug>` sale de `main`. Nadie hace push directo a `main` ni a `develop`.
- **Commits en inglés**, Conventional Commits:

  ```
  type(scope): short summary in lowercase [NEXOEDU-12]
  ```

  Tipos: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`. Scopes: `api`, `web`, `shared`, `data`, `ci`, `docs`.
- **Título del PR** con el mismo formato (el CI lo valida); al mergear se convierte en el commit final. Solo **squash merge**; la rama se borra sola.
- **Cuerpo del PR**: llena la plantilla del repo (qué cambia, ticket, cómo probarlo, capturas si es front, checklist y *Security checklist*).
- Para mergear: 1 aprobación (no vale la propia), CI en verde, conversaciones resueltas y rama al día con `develop`. Respeta el **orden de merge** del `sprint-N.md`.
- **Sin marcas de IA**: prohibido `Co-Authored-By` de una IA, "Generated with …", enlaces de sesión o firmas de herramientas en commits, PR, comentarios, código o documentos.
  - El autor de cada commit es la persona (`git config user.name` y `user.email` con sus datos), nunca `Claude` ni `noreply@anthropic.com`. Revísalo antes del primer commit.
  - Claude Code ya viene apagado por `.claude/settings.json` (`attribution`). Si usas otra herramienta, desactiva en ella la opción equivalente.
  - El workflow `No AI marks` falla si un commit del PR trae una de estas marcas. Para arreglarlo, reescribe **tus** commits de la rama (`git commit --amend` o `git rebase`, cambiando el autor y quitando el trailer) y haz `git push --force-with-lease` solo a tu rama, nunca a `develop` ni a `main`.
- Al terminar: PR contra `develop`, aviso en el canal del equipo con el enlace, aviso directo a quien desbloquea tu tarea, y mover la historia o subtarea en Jira.

## 15. Lo que nunca se toca

- `.github/rulesets/`, `.github/CODEOWNERS` y la configuración de ramas protegidas.
- `.claude/settings.json` (apaga la atribución de Claude Code) y el workflow `.github/workflows/no-ai-marks.yml`.
- Migraciones ya mergeadas.
- ADR aceptados en `docs/decisions/`. Cambiar una decisión es escribir un ADR nuevo con el siguiente número libre (0001 a 0019 ya se usaron; mira `contratos.md §11`).
- Archivos de otra tarea en curso (mira el `sprint-N.md`), salvo agregar tu línea en `app.module.ts`, `src/router.tsx` de la web, el `index.ts` de shared o `contratos.md`.
- Versiones de dependencias existentes, salvo que la tarea lo pida.

## 16. Checklist antes de pedir revisión

- [ ] Rama, título y commits con el formato y en inglés, sin marcas de IA (autor = la persona, sin `Co-Authored-By` de IA).
- [ ] Hace solo lo que pide la tarea y cumple todos sus criterios de aceptación.
- [ ] Respeta `contratos.md` o lo actualiza en el mismo PR (con aprobación de Habith).
- [ ] Capas respetadas: nada de Prisma en servicios, nada de lógica en controladores.
- [ ] JSDoc y comentarios en español, humanos y explicando el porqué; identificadores en inglés; sin `any`.
- [ ] Variables de entorno nuevas documentadas (`.env.example`, `render.yaml`, `contratos.md §9`).
- [ ] Pruebas nuevas y CI en verde (lint, typecheck, test, e2e, build).
- [ ] Caso nuevo en la suite de aislamiento si toca datos de colegio.
- [ ] Sin secretos, sin datos reales, sin `dangerouslySetInnerHTML`, sin `$queryRawUnsafe`.
- [ ] Funciona en `docker compose up` y, si agrega infraestructura, explica cómo configurarla en Render.

## 17. Mantener este archivo

Cuando un PR cambie una regla de las que aparecen aquí (un ADR nuevo, un contrato, un script, una herramienta), actualiza este archivo en el mismo PR. `CLAUDE.md` solo importa este archivo, así que no hay que tocarlo.

## 18. Flujo de trabajo con IA

Estas reglas valen para cualquier IA que lea este repo, sea cual sea la herramienta. Sirven para trabajar más rápido y gastar menos sin perder calidad.

### Roles

- **Orquestador:** corre con el modelo **más capaz** disponible (hoy, Opus 5.6). Es quien conoce los contratos, las reglas y las decisiones del proyecto; analiza, decide y reparte el trabajo. Habla con la persona y le pasa a cada ejecutor un encargo concreto, con las reglas y los contratos que aplican.
- **Ejecutores (hilos o sesiones de trabajo):** corren con un modelo **más ligero** (hoy, Sonnet 5.6). Se usan para revisar Jira, revisar GitHub y hacer PR cortos. **Solo hacen lo que el orquestador les pide**: no deciden, no amplían el alcance y, si algo no está claro, preguntan al orquestador.
- **Excepción:** el modelo más capaz se usa en un ejecutor únicamente para pensamiento crítico, toma de decisiones o trabajo importante.

### Al empezar

Antes de atender cualquier otro cambio o petición de la persona:

1. Revisa los hilos o sesiones que haya abiertos.
2. **Cierra** los que no sigan este flujo (por ejemplo, un ejecutor con el modelo capaz para una tarea simple, o un hilo que decide por su cuenta sin pasar por el orquestador).
3. Déjale a la persona un **mensaje corto** que diga qué cerraste y por qué, para que sepa qué pasó con esos hilos.
4. Sigue trabajando con este flujo.

Cerrar un hilo no borra su trabajo: antes de cerrarlo, anota en el mensaje lo que haya quedado pendiente o sin subir. Si un hilo tiene trabajo sin guardar que no puedas rescatar, no lo cierres y avisa a la persona.

Lo que dice esta sección no cambia las demás reglas: la persona sigue aprobando los planes y los PR (§3 y §14).
