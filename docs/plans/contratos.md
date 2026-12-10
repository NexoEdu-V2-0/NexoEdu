# Contratos compartidos de NexoEdu v2

Este documento es lo que **une los sprints**. Lo que un sprint crea aquí, el siguiente lo usa tal cual. Si un PR necesita algo que no está aquí, primero se agrega aquí (en el mismo PR) y Habith lo aprueba.

Cada contrato indica el sprint y la historia que lo crea: `[S1 · HU-10]`.

---

## 1. Convenciones generales

| Tema | Regla |
|---|---|
| Idioma | Identificadores (variables, tablas, rutas, endpoints) en **inglés**. Comentarios, JSDoc, documentación y textos de la interfaz en **español**. Commits en inglés. |
| IDs | `uuid` en todas las tablas (`@id @default(uuid()) @db.Uuid`). Excepción: catálogos con clave natural (`code`) o `smallint`. |
| Base de datos | Tablas y columnas en `snake_case` (con `@@map` y `@map` en Prisma). Modelos Prisma en `PascalCase`, campos en `camelCase`. |
| JSON de la API | `camelCase`. Fechas en ISO 8601 UTC (`2026-12-14T13:00:00.000Z`). Fechas sin hora (nacimiento) como `YYYY-MM-DD`. |
| Zona horaria | Se guarda todo en UTC (`timestamptz`). La edad y "días desde la última actualización" se calculan con la fecha de **America/Bogota**. El front muestra en hora de Bogotá. |
| Correo | Se guarda en minúsculas y sin espacios (`trim().toLowerCase()`), único en `public.users`. |
| Documento del estudiante | Solo dígitos y letras, sin puntos ni espacios. **Único en todo el sistema** (`UNIQUE` en `public.student_profiles.document_number`). |
| SQL | PostgreSQL estándar (17 en local). Prohibido: extensiones no incluidas en Postgres, funciones o APIs de Supabase (Auth, Storage, RLS de Supabase, Data API), `$queryRawUnsafe`. Permitido: `plpgsql` para triggers, `gen_random_uuid()`, arreglos, `jsonb`. |
| Paquetes | `pnpm` (workspaces), sin Turborepo: los scripts de la raíz usan `pnpm -r`. Node 22. Nunca `npm install` ni `yarn`. |

---

## 2. Estructura de carpetas

### 2.1 API (`apps/api`)

```
apps/api/
├── prisma/
│   ├── core/schema.prisma            # schema public  [S0 · HU-06]
│   ├── core/migrations/              # migraciones Core (prisma migrate)
│   ├── tenant/schema.prisma          # modelos de cada colegio [S1 · HU-08]
│   ├── tenant/migrations/            # migraciones tenant (las aplica el runner)
│   ├── seed/                         # semillas idempotentes [S0 · HU-07]
│   │   ├── data/*.json               # catálogos limpios (sin datos personales)
│   │   ├── seed.ts                   # pnpm db:seed
│   │   └── demo/                     # datos demo [S3 · HU-09]
│   └── sql/                          # SQL manual estándar (roles de BD) [S2 · HU-73]
├── prisma.core.config.ts             # CLI de Prisma para Core   [S0]
├── prisma.tenant.config.ts           # CLI de Prisma para tenant [S1]
├── scripts/
│   └── migrate-tenants.ts            # runner: pnpm db:migrate:tenants [S1 · HU-08]
├── spikes/prisma-dynamic-schema/     # spike HU-70 (se conserva como referencia) [S0]
├── src/
│   ├── main.ts / app.module.ts
│   ├── config/env.ts                 # ÚNICO lugar que lee process.env
│   ├── common/                       # transversal
│   │   ├── context/request-context.ts      [S1 · HU-18]
│   │   ├── decorators/ (public, roles, current-user)  [S1 · HU-11]
│   │   ├── guards/ (jwt-auth, roles, tenant, consent) [S1/S2]
│   │   ├── filters/http-exception.filter.ts [S1 · HU-12]
│   │   ├── pipes/ · interceptors/
│   │   └── utils/ (csv-escape.ts, pagination.ts …)
│   ├── core/                         # todo lo que vive en public
│   │   ├── prisma/core-prisma.service.ts   [S0 · HU-06]
│   │   ├── catalogs/                 [S0/S1]
│   │   ├── auth/                     [S1 · HU-10]
│   │   ├── users/                    [S1]
│   │   ├── tenants/                  # colegios (superadmin) [S1 · HU-22/23]
│   │   ├── audit/                    [S1 mínimo · S3 HU-16]
│   │   └── health/
│   ├── tenant-platform/              # la "maquinaria" multitenant
│   │   ├── tenant-prisma.factory.ts  [S1 · HU-19]
│   │   ├── tenant-resolver.guard.ts  [S1 · HU-18]
│   │   ├── provisioning/             [S1 · HU-22]
│   │   └── migrations/tenant-migrator.ts [S1 · HU-08]
│   ├── modules/                      # dominios de NexoEdu
│   │   ├── students/                 [S2]
│   │   ├── consents/                 [S2 · HU-31]
│   │   ├── imports/                  [S2 · HU-37/38]
│   │   ├── campaigns/                [S3]
│   │   ├── notifications/            [S3 · HU-50]
│   │   └── indicators/               [S3 · HU-53]
│   └── infrastructure/
│       ├── mail/                     [S1 interfaz · S2 HU-49]
│       ├── queue/                    [S2 · HU-04]
│       ├── alerts/                   [S3 · HU-74]
│       └── observability/            [S4 · HU-67]
└── test/                             # e2e con supertest + Postgres real
    ├── helpers/ (app.ts, db.ts, fixtures.ts)  [S1 · HU-20]
    └── *.e2e-spec.ts
```

**Plantilla de un módulo** (todos iguales, ADR 0003):

```
modules/students/
├── students.module.ts
├── students.controller.ts      # rutas + DTO + Swagger. Sin lógica.
├── students.service.ts         # reglas de negocio. Sin Prisma.
├── students.repository.ts      # Prisma vía TenantPrismaFactory. Sin reglas.
├── students.rules.ts           # funciones puras (si hay lógica compleja)
├── dto/create-student.dto.ts   # class-validator; implementa el tipo de @nexoedu/shared
├── students.service.spec.ts    # unitarias
└── students.rules.spec.ts
```

### 2.2 Web (`apps/web`)

```
apps/web/
├── index.html
├── vite.config.ts                    # proxy /api en local (lee API_URL) + config de Vitest
├── vercel.json                       # rewrite /api → Render, fallback a index.html y cabeceras de seguridad [S0; cabeceras S1 · HU-13]
├── nginx/default.conf.template       # lo mismo que vercel.json, para Docker/Alcaldía [S0; cabeceras S1 · HU-13]
└── src/
    ├── main.tsx                      # providers: QueryClient, SessionProvider, RouterProvider
    ├── router.tsx                    # TODAS las rutas en un solo lugar (createBrowserRouter)
    ├── index.css                     # Tailwind v4 + tokens @theme [S0 · HU-58]
    ├── config/env.ts                 # única lectura de import.meta.env (solo VITE_*), si algún día hace falta
    ├── routes/RequireAuth.tsx        # protección de rutas privadas [S1 · HU-13]
    ├── routes/RequireRole.tsx        # /admin/* solo admin, etc. [S1 · HU-59]
    ├── layouts/AppLayout.tsx         # layout con menú por rol (<Outlet />) [S1 · HU-59]
    ├── pages/public/                 # LoginPage · ActivatePage (/activate/:token) · ForgotPasswordPage · ResetPasswordPage (/reset-password/:token). Sin landing: `/` redirige (ver §5)
    ├── pages/superadmin/schools/…    [S1 · HU-22/23]
    ├── pages/superadmin/campaigns/…  [S3]
    ├── pages/superadmin/DashboardPage.tsx [S4 · HU-55]
    ├── pages/admin/students/…        [S2]
    ├── pages/admin/ImportsPage.tsx   [S2 · HU-40]
    ├── pages/admin/campaigns/…       [S3]
    ├── pages/admin/DashboardPage.tsx [S4 · HU-54]
    ├── pages/student/ProfilePage.tsx [S2 · HU-30]
    ├── pages/student/CampaignsPage.tsx [S3 · HU-44]
    ├── pages/ConsentPage.tsx         [S2 · HU-31]
    ├── pages/DesignSystemPage.tsx    # vitrina de componentes, ruta /design-system [S0 · HU-58]
    ├── components/ui/                # componentes base (shadcn/ui adaptados) [S0]
    ├── components/layout/            # sidebar, header, campana [S1/S3]
    ├── features/<dominio>/           # api.ts (hooks TanStack Query), componentes del dominio
    ├── lib/api/client.ts             # apiFetch [S1 · HU-60]
    └── lib/auth/session.tsx          # SessionProvider (token en memoria) [S1 · HU-13]
```

Convención: una página es un componente `XxxPage.tsx` dentro de `src/pages/` y se registra en `src/router.tsx`. Las rutas privadas van como hijas de `RequireAuth` → `AppLayout`. Las públicas, fuera.

### 2.3 Paquete compartido (`packages/shared`, nombre `@nexoedu/shared`) [S0 esqueleto · crece cada sprint]

Solo **tipos, enums, constantes y funciones puras** sin dependencias (ni Nest, ni React, ni Prisma). Compila con `tsc` a `dist/` (CommonJS + `.d.ts`).

```
packages/shared/src/
├── index.ts            # re-exporta todo
├── roles.ts            # Role                                  [S0]
├── errors.ts           # ErrorCode, ApiErrorBody               [S0]
├── pagination.ts       # PageQuery, PageResult<T>              [S0]
├── catalogs.ts         # CatalogItem, Locality, Neighborhood   [S0]
├── auth.ts             # LoginRequest, LoginResponse, SessionUser [S1]
├── tenants.ts          # TenantStatus, TenantSummary, TenantDetail, TenantDto, CreateTenantRequest, UpdateTenantRequest [S1]
├── students.ts         # StudentStatus, Student*, FreshnessLight [S2]
├── freshness.ts        # getFreshnessLight() (función pura)    [S2 · HU-33]
├── consents.ts         # ConsentRequest, ConsentStatus         [S2]
├── imports.ts          # ImportRowError, ImportBatch*          [S2]
├── campaigns.ts        # Campaign*, EligibilityCriteria        [S3]
├── notifications.ts    #                                       [S3]
└── indicators.ts       # *Indicators, MetricPoint              [S3]
```

Regla: el DTO de la API **implementa** el tipo compartido (`class CreateStudentDto implements CreateStudentRequest`) y el esquema zod del front se tipa con él (`z.ZodType<CreateStudentRequest>`). Así, si el contrato cambia, ambos lados dejan de compilar.

Para los tipos de tenants en `@nexoedu/shared/tenants.ts`: `CreateTenantRequest` no incluye `localityId` y requiere `neighborhoodId`; `UpdateTenantRequest` tampoco incluye `localityId` y acepta `neighborhoodId` opcional. `TenantDto` expone `locality: { id, name }`, calculada a partir de `neighborhoods.locality_id`; la localidad se devuelve para presentación, pero no se envía al crear o actualizar un colegio. `TenantDto` expone `locality: { id, name }`, calculada a partir de `neighborhoods.locality_id`; la localidad se devuelve para presentación, pero no se envía al crear o actualizar un colegio.

---

## 3. Base de datos

### 3.1 Enums (en Prisma y espejados en `@nexoedu/shared`)

| Enum | Valores | Dónde |
|---|---|---|
| `Role` | `SUPER_ADMIN`, `INSTITUTION_ADMIN`, `STUDENT` | shared (no es columna: se calcula) |
| `UserStatus` | `PENDING_ACTIVATION`, `ACTIVE`, `DISABLED` | public |
| `MembershipRole` | `INSTITUTION_ADMIN`, `STUDENT` | public |
| `MembershipStatus` | `ACTIVE`, `DISABLED` | public |
| `TenantStatus` | `PROVISIONING`, `ACTIVE`, `ERROR`, `INACTIVE` | public |
| `OneTimeTokenPurpose` | `ACTIVATION`, `PASSWORD_RESET` | public |
| `AccessMode` | `NORMAL`, `CONTEXTUAL_ACCESS` | public (audit) |
| `StudentStatus` | `ACTIVE`, `ALUMNI`, `INACTIVE` | tenant |
| `ChangeSource` | `ADMIN_EDIT`, `STUDENT_PROFILE`, `STUDENT_CAMPAIGN`, `IMPORT` | tenant |
| `ConsentGivenBy` | `STUDENT`, `GUARDIAN` | tenant |
| `ImportStatus` | `VALIDATING`, `INVALID`, `VALID`, `IMPORTING`, `IMPORTED`, `FAILED` | tenant |
| `CampaignOrigin` | `DISTRICT`, `INSTITUTIONAL` | public y tenant |
| `CampaignStatus` | `DRAFT`, `ACTIVE`, `CLOSED` (se calcula también por fechas) | public y tenant |
| `EnrollmentStatus` | `ENROLLED`, `UPDATED` | tenant |
| `OccupationStatus` | `STUDYING`, `WORKING`, `BOTH`, `NEITHER` | tenant |

> Decisión: los **estados son enums** (el código depende de ellos), no catálogos. Los catálogos son datos de referencia (grados, tipos de documento, géneros, localidades, barrios). El grado `0` (Transición) queda pendiente de decisión del equipo.

### 3.2 Schema `public` (Core)

**[S0 · HU-06]** — se crean en la primera migración Core:

**Política general de claves foráneas:** todas las FK usan `ON DELETE RESTRICT` y `ON UPDATE RESTRICT`, excepto `refresh_tokens.replaced_by_id`, que usa `ON DELETE SET NULL` y `ON UPDATE RESTRICT` para permitir limpiar tokens vencidos sin borrar otros registros. No se permite `CASCADE`; cualquier otra excepción requiere justificación y aprobación explícita en un ADR. Las entidades referenciadas se desactivan o conservan; las eliminaciones excepcionales requieren procesos explícitos.

| Tabla | Columnas clave | Restricciones |
|---|---|---|
| `users` | `id`, `email`, `password_hash` (null hasta activar), `status` UserStatus, `is_super_admin` bool, `password_changed_at`, `last_login_at`, `mfa_secret` text null (S4), `created_at`, `updated_at` | `UNIQUE(email)` |
| `tenants` | `id`, `name`, `dane_code`, `slug`, `schema_name`, `address`, `phone`, `email`, `website`, `latitude`, `longitude`, `neighborhood_id` (NOT NULL), `status` TenantStatus, `schema_version` (nombre de la última migración tenant), `provisioning_error` text null, `created_at`, `updated_at` | `UNIQUE(dane_code)`, `UNIQUE(slug)`, `UNIQUE(schema_name)`, FK `neighborhood_id → neighborhoods.id` (NOT NULL, RESTRICT), `CHECK (schema_name ~ '^tenant_[0-9a-f]{12} |
| `tenant_memberships` | `id`, `user_id`, `tenant_id`, `role` MembershipRole, `status` MembershipStatus, `started_at`, `ended_at` null, `end_reason` null (`TRANSFER`, `DEACTIVATED`), `created_at`, `updated_at` | Índice único **parcial** `UNIQUE (user_id) WHERE status = 'ACTIVE'` → **una sola membresía activa por usuario**; las anteriores quedan como historial (ver §3.2.1) |
| `student_profiles` | `id`, `document_type_code`, `document_number`, `tenant_id`, `user_id`, `student_id` (id en el schema del colegio), `created_at` | `UNIQUE(document_number)`, `UNIQUE(user_id)`, FK `document_type_code → document_types.code`, FK `tenant_id → tenants.id`, FK `user_id → users.id`; `student_id` es referencia lógica al schema tenant — es el **registro global de documentos** |
| `refresh_tokens` | `id`, `user_id`, `session_id` (familia), `token_hash` char(64), `expires_at`, `revoked_at`, `replaced_by_id` nullable (FK autorreferenciada), `ip`, `user_agent`, `created_at` | `UNIQUE(token_hash)`, `UNIQUE(replaced_by_id)` (admite múltiples NULL), índices `(user_id)`, `(session_id)`; `replaced_by_id` usa `ON DELETE SET NULL` y `ON UPDATE RESTRICT` |
| `one_time_tokens` | `id`, `user_id`, `purpose` OneTimeTokenPurpose, `token_hash` char(64), `expires_at`, `used_at`, `created_at` | `UNIQUE(token_hash)` |
| `audit_logs` | `id`, `actor_user_id` null, `actor_role`, `tenant_id` null, `action` varchar(64), `entity_type`, `entity_id`, `access_mode` AccessMode, `ip`, `correlation_id`, `metadata` jsonb, `created_at` | índice `(tenant_id, created_at)`. **Solo INSERT** (trigger en S3 · HU-16, permisos en S2 · HU-73) |
| `tenant_migration_runs` | `id`, `tenant_id`, `migration_name`, `status` (`APPLIED`/`FAILED`/`SKIPPED`), `error`, `started_at`, `finished_at` | índice `(tenant_id)` |
| `document_types` | `code` PK (`TI`, `CC`, `RC`, `CE`, `PPT`, `PA`, `NUIP`), `name`, `is_active` bool | catálogo |
| `genders` | `code` PK, `name`, `is_active` bool | catálogo |
| `grades` | `code` PK (`"0"`…`"11"`), `name`, `sort_order`, `is_active` bool | catálogo |
| `localities` | `id` smallint PK, `code`, `name`, `is_active` bool | catálogo (5 localidades de Barranquilla) |
| `neighborhoods` | `id` smallint PK, `locality_id`, `name`, `code`, `is_active` bool | catálogo (187 barrios), `UNIQUE(locality_id, name)` |

#### 3.2.1 Membresías: un colegio activo a la vez (decidido por Habith, 9 dic)

- Se conserva la tabla `tenant_memberships` del PDF **con historial**, pero un usuario solo puede tener **una membresía `ACTIVE` a la vez**. Lo garantiza la base con un índice único parcial (Prisma no lo genera: se agrega a mano en el SQL de la migración, con un comentario que explique por qué). Es PostgreSQL estándar.
- **Diferencia con el PDF:** el PDF permite varias membresías activas y un selector de colegio en el login. En NexoEdu v2 no hay selector: el colegio sale de la única membresía activa. Se registra en el ADR 0005.
- **Traslado de colegio:** en una transacción se cierra la membresía actual (`status=DISABLED`, `ended_at=now()`, `end_reason='TRANSFER'`) y se abre otra `ACTIVE` en el nuevo colegio. Para estudiantes también se actualiza `student_profiles` (`tenant_id`, `student_id`) y el registro del colegio anterior queda `INACTIVE` (sus datos se conservan). El flujo completo de traslado no está en el backlog (DEBT #4); el modelo ya lo soporta.
- Las consultas de login y del `TenantGuard` buscan siempre la membresía con `status = 'ACTIVE'`.

**[S2]** `consent_policies` (`version` PK varchar, `content` text, `published_at`, `is_current` bool) · **[S3]** `district_campaigns`, `notifications`, `district_metrics_daily`, `school_metrics_daily` · **[S4]** `tenant_access_sessions` (acceso contextual).

### 3.3 Schema `tenant_<hex>` (uno por colegio, misma estructura)

| Tabla | Sprint | Columnas clave |
|---|---|---|
| `students` | S1 · HU-08 (tabla) / S2 (uso) | `id`, `user_id` (uuid de public.users, sin FK), `document_type_code`, `document_number`, `first_names`, `last_names`, `birth_date` date, `gender_code`, `email`, `phone`, `address`, `locality_id`, `neighborhood_id`, `grade_code`, `group_name` null, `status` StudentStatus, `ready_to_graduate` bool, `graduated_at` null, `occupation_status` null, `occupation_place` null, `occupation_since` null, `data_updated_at` (última actualización de datos, alimenta el semáforo), `created_at`, `updated_at`. `UNIQUE(document_number)`, `UNIQUE(user_id)` |
| `data_change_history` | S2 · HU-29/32 | `id`, `student_id`, `field`, `old_value` text, `new_value` text, `changed_by_user_id`, `source` ChangeSource, `changed_at` |
| `student_contacts` | S2 · HU-31 | `id`, `student_id`, `full_name`, `relationship` (parentesco), `phone`, `email` nullable, `is_legal_guardian` bool, `created_at`, `updated_at`; relación 1:N con `students`. No almacena documento ni credenciales. |
| `consent_records` | S2 · HU-31 | `id`, `student_id`, `user_id`, `policy_version`, `given_by` ConsentGivenBy, `guardian_full_name`, `guardian_document_type`, `guardian_document_number`, `guardian_relationship`, `ip`, `user_agent`, `accepted_at`. **Solo INSERT**. Consentimiento obligatorio para usar el sistema, no para crear ni importar estudiantes (ADR 0004). |
| `import_batches` | S2 · HU-37 | `id`, `file_name`, `file_sha256`, `status` ImportStatus, `total_rows`, `error_count`, `imported_count`, `uploaded_by_user_id`, `created_at`, `finished_at` |
| `import_errors` | S2 · HU-37 | `id`, `batch_id`, `row_number`, `column`, `code`, `message` |
| `import_rows` | S2 · HU-37 | `id`, `batch_id`, `row_number`, `data` jsonb (fila normalizada y válida, se borra al importar) |
| `campaigns` | S3 · HU-43 | `id`, `title`, `description`, `starts_at`, `ends_at`, `status`, `is_system_campaign` bool, `system_key` null (`GRADUATES`), criterios (ver 3.4), `fields_to_update` text[], `email_message`, `created_by_user_id`, `created_at`, `updated_at` |
| `campaign_enrollments` | S3 · HU-44 | `id`, `student_id`, `campaign_origin` CampaignOrigin, `campaign_id`, `status` EnrollmentStatus, `enrolled_at`, `updated_at`. `UNIQUE(student_id, campaign_origin, campaign_id)` |

Sin tablas de autenticación en los tenants. El vínculo con `public.users` es por UUID, validado en el servicio (no hay FK entre schemas).

### 3.4 Criterios de elegibilidad de campañas (mismo formato en `public.district_campaigns` y `tenant.campaigns`) [S2 · HU-41 decide, S3 implementa]

Para `tenant.campaigns`, `is_system_campaign = true` identifica una campaña que NexoEdu crea automáticamente en cada colegio (hoy solo Graduados); el administrador no la crea ni la elimina. `system_key` conserva el valor `GRADUATES`.

En la campaña del sistema, no se puede eliminar. Son campos protegidos `is_system_campaign`, `system_key`, `criteria_*`, `fields_to_update`, `starts_at`, `ends_at` y `status`. El administrador solo puede editar `title`, `description` y `email_message`. Un intento de modificar un campo protegido responde `409 SYSTEM_CAMPAIGN_LOCKED` y genera un evento de auditoría.

Cuando se cree `tenant.campaigns` en Sprint 3, `is_system_campaign` debe incluir el comentario Prisma `/// true = campaña que NexoEdu crea automáticamente en cada colegio (hoy solo Graduados). El admin no la crea ni la borra.` y la migración debe ejecutar `COMMENT ON COLUMN campaigns.is_system_campaign IS 'true = campaña que NexoEdu crea automáticamente en cada colegio (hoy solo Graduados). El admin no la crea ni la borra.'`.

Columnas (todas opcionales; vacío = no filtra): `criteria_grades` text[], `criteria_statuses` StudentStatus[], `criteria_locality_ids` smallint[], `criteria_neighborhood_ids` smallint[], `criteria_min_age` smallint, `criteria_max_age` smallint, `criteria_ready_to_graduate` bool. Distritales además: `scope` (`ALL`, `LOCALITIES`, `TENANTS`), `scope_locality_ids` smallint[], `scope_tenant_ids` uuid[].

Tipo compartido: `EligibilityCriteria` en `@nexoedu/shared/campaigns.ts`.

### 3.5 Tablas de métricas (public) [S1 · HU-52 define · S3 · HU-53 crea]

`school_metrics_daily(metric_date, tenant_id, metric_key, category varchar NOT NULL DEFAULT 'all', dimension_key, dimension_value, value numeric)` y `district_metrics_daily(metric_date, metric_key, category varchar NOT NULL DEFAULT 'all', dimension_key, dimension_value, value numeric)`, con `UNIQUE(metric_date, [tenant_id,] metric_key, category, dimension_key, dimension_value)`. Índices: `(tenant_id, metric_key, metric_date)` en colegio y `(metric_key, metric_date)` en distrito. Ninguna columna de la llave es nula: `'all'` para "sin división" y `'unknown'` para "sin dato". `metric_date` es fecha de Bogotá. `value` es siempre un **conteo**; los porcentajes se calculan al leer, y el distrito es la suma de los colegios. Los tableros **solo leen estas tablas**. Definición completa de cada indicador: [`docs/indicators/`](../indicators/README.md).

| `metric_key` | `category` | `dimension_key` (colegio y distrito) | Población base |
|---|---|---|---|
| `students_total` | `all` | `all`, `grade` (`"0"`…`"11"`, `alumni`), `gender`, `locality`, `neighborhood` | `ACTIVE` + `ALUMNI` |
| `students_by_status` | `ACTIVE`, `ALUMNI`, `INACTIVE` | `all`, `locality`, `neighborhood` | todos |
| `freshness_by_light` | `GREEN`, `YELLOW`, `RED` | `all`, `grade`, `locality`, `neighborhood` | `ACTIVE` + `ALUMNI` |
| `campaign_participation` | `eligible`, `enrolled`, `updated` | `campaign` (uuid; en el distrito solo campañas distritales) | elegibles de cada campaña (sin Graduados) |
| `graduates_progress` | `eligible`, `enrolled`, `updated` | `all`, `group` (solo colegio), `locality` | promoción del año (`ready_to_graduate`) |
| `alumni_occupation` | `STUDYING`, `WORKING`, `BOTH`, `NEITHER`, `UNKNOWN` | `all`, `graduation_year`, `locality`, `neighborhood` | `ALUMNI` |

`locality` y `neighborhood` son los de **residencia** del estudiante (`students.locality_id`, `neighborhood_id`). Para comparar colegios, el endpoint del superadmin lee `school_metrics_daily` de todos los colegios y la une con `public.tenants` (localidad del colegio); el distrito no guarda un corte por colegio. El endpoint distrital responde los conteos de 1 a 4 como "menos de 5" (datos de menores, Ley 1581); las tablas guardan el número real.

---

## 4. Prisma y multitenancy

### 4.1 Clientes

| Servicio | Archivo | Uso |
|---|---|---|
| `CorePrismaService` | `src/core/prisma/core-prisma.service.ts` [S0 · HU-06] | Cliente generado de `prisma/core` (salida `src/generated/core`). Siempre `public`. Reemplaza al `PrismaService` del esqueleto. |
| `TenantPrismaFactory` | `src/tenant-platform/tenant-prisma.factory.ts` [S1 · HU-19] | Cliente generado de `prisma/tenant` (salida `src/generated/tenant`), uno por schema, cacheado. |

Interfaz que **no cambia** sin importar lo que decida el spike:

```ts
/** Tipo del cliente de un colegio (generado desde prisma/tenant). */
export type TenantPrismaClient = import('../generated/tenant/client').PrismaClient;

export interface TenantPrismaFactory {
  /** Cliente del colegio de la petición actual (lee el schema de RequestContext). Lanza 403 si no hay colegio. */
  forCurrentTenant(): TenantPrismaClient;
  /** Cliente de un schema concreto. Solo para provisioning, runner, métricas y pruebas. Valida ^tenant_[0-9a-f]{12}$. */
  forSchema(schemaName: string): TenantPrismaClient;
}
```

**Estrategia por defecto (la confirma o cambia el spike HU-70, ADR 0006):** un `PrismaClient` por schema con el adaptador `new PrismaPg({ connectionString, max: TENANT_DB_POOL_MAX }, { schema: schemaName })`, cacheado en un `Map` con límite (`TENANT_CLIENT_CACHE_SIZE`, expulsa el menos usado y hace `$disconnect`). **Nunca** `SET search_path` en una conexión compartida.

### 4.2 Migraciones

| Qué | Cómo | Script |
|---|---|---|
| Core | `prisma migrate deploy --config prisma.core.config.ts` con `DIRECT_URL` | `pnpm --filter api db:migrate:core` |
| Tenant (desarrollo) | `prisma migrate dev --config prisma.tenant.config.ts` contra el schema `tenant_000000000000` local | `pnpm --filter api db:migrate:tenant:dev` |
| Tenant (todos los colegios) | `scripts/migrate-tenants.ts`: toma un `pg_advisory_lock`, recorre `public.tenants` (`ACTIVE`, `PROVISIONING`, `ERROR`), aplica las migraciones pendientes de `prisma/tenant/migrations` a cada schema, registra cada resultado en `tenant_migration_runs`, actualiza `tenants.schema_version`, imprime un reporte y sale con código ≠ 0 si algún colegio falló | `pnpm --filter api db:migrate:tenants` |
| Un solo colegio (desde código) | `TenantMigrator.migrateSchema(schemaName)` — misma lógica que el runner, la usa el provisioning | — |
| Semillas | `pnpm --filter api db:seed` (catálogos + superadmin desde env), idempotente con `upsert` | — |

Orden en cada despliegue (GitHub Actions en pruebas, runbook en la Alcaldía): **1) migrate core → 2) seed → 3) migrate tenants → 4) desplegar la API.** La API nunca migra al arrancar.

Reglas de migraciones: nunca editar una migración ya mergeada; cambios destructivos en dos pasos (expand-contract); los SQL de tenant **no** llevan el nombre del schema (sin `"tenant_x".`), el schema lo pone el runner.

---

## 5. Autenticación y sesión [S1 · HU-10/11/13]

- **Access token**: JWT HS256, vida `JWT_ACCESS_TTL_SECONDS` (900). Claims: `sub` (userId), `sid` (sessionId), `role` (Role), `tid` (tenantId o `null`), `iss`=`JWT_ISSUER`, `aud`=`JWT_AUDIENCE`. Se verifica algoritmo, `iss`, `aud` y `exp`. Si `JWT_ACCESS_SECRET` tiene menos de 32 caracteres la API no arranca.
- **Refresh token**: 32 bytes aleatorios en base64url; en BD solo su SHA-256. Vida `REFRESH_TOKEN_TTL_DAYS` (7). Rotación en cada uso. Reuso de un token revocado → se revocan **todas** las sesiones del usuario.
- **Cookie**: `nx_refresh`, `HttpOnly`, `Secure` (salvo `COOKIE_SECURE=false` en local), `SameSite=Strict`, `Path=/`. La pone la API; el navegador la ve en el dominio del front porque todo pasa por el proxy `/api`.
- **Contraseñas**: Argon2id (paquete `argon2`). Mínimo 10 caracteres y fuera de la lista de contraseñas comunes (S3 · HU-15).
- **Rol efectivo**: `is_super_admin` → `SUPER_ADMIN`; si no, el `role` de su única membresía `ACTIVE`. Si no tiene membresía activa o el colegio no está activo, no hay login (mensaje genérico).
- **Front**: el access token vive **solo en memoria** (React context). Al cargar la app se llama `POST /api/auth/refresh` para recuperar la sesión. Mientras ese refresh responde, `RequireAuth` muestra un cargando. Si termina sin sesión, redirige a `/login?redirectTo=<ruta>`. La cookie es `HttpOnly`, así que el front no la puede leer: solo sabe si hay sesión por la respuesta del refresh. La seguridad real la pone la API.
- **Páginas de inicio por rol**: `SUPER_ADMIN` → `/superadmin/schools`, `INSTITUTION_ADMIN` → `/admin/students`, `STUDENT` → `/student/profile` (o `/consent` si falta consentimiento). En S4 los admin aterrizan en su tablero.

### 5.1 Guards globales (orden)

1. `ThrottlerGuard` (S1 · HU-12)
2. `JwtAuthGuard` (S1 · HU-11): todo es privado salvo `@Public()`.
3. `RolesGuard` (S1 · HU-11): `@Roles(Role.SUPER_ADMIN, …)`.
4. `TenantGuard` (S1 · HU-18): para rutas con `@TenantScoped()`. Resuelve el colegio **desde la membresía del usuario** (nunca de un parámetro del cliente), verifica que el colegio esté `ACTIVE` y la membresía `ACTIVE`, y llena `RequestContext.tenant`. Si algo falla: deniega (fail closed). En S4 (HU-21) acepta `X-Tenant-Id` **solo** para `SUPER_ADMIN` con un acceso contextual vigente.
5. `ConsentGuard` (S2 · HU-31): para `STUDENT`, bloquea todo salvo `/auth/*`, `/me`, `/consents/*` si no tiene consentimiento vigente.

### 5.2 `RequestContext` [S1 · HU-18]

```ts
// src/common/context/request-context.ts — AsyncLocalStorage
export interface RequestContextData {
  correlationId: string;                 // de la cabecera x-correlation-id o uuid nuevo; se devuelve en la respuesta
  ip: string;
  user?: { id: string; role: Role; tenantId: string | null; sessionId: string };
  tenant?: { id: string; schemaName: string; accessMode: 'NORMAL' | 'CONTEXTUAL_ACCESS' };
}
export const RequestContext = {
  get(): RequestContextData,             // lanza si se llama fuera de una petición
  getTenantOrThrow(): NonNullable<RequestContextData['tenant']>,
  getUserOrThrow(): NonNullable<RequestContextData['user']>,
};
```

---

## 6. API HTTP

### 6.1 Reglas generales

- **Rutas sin prefijo** en la API (`/auth/login`). El navegador siempre llama a `/api/...` en el dominio del front; quien reenvía `/api/:path*` → `<API>/:path*` es el proxy de Vite en local, `vercel.json` en pruebas y el nginx de la imagen web en Docker/Alcaldía (ADR 0011). **El front nunca llama a la API por su URL directa desde el navegador.**
- **Validación**: `ValidationPipe` global con `whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`.
- **Paginación**: query `page` (≥1, por defecto 1), `pageSize` (1–100, por defecto 20), `search`, `sort` (`campo` o `-campo`). Respuesta `PageResult<T> = { items: T[]; page: number; pageSize: number; total: number }`.
- **Errores** (siempre este cuerpo, nunca stack traces ni nombres de tablas):

```json
{ "statusCode": 409, "code": "STUDENT_DOCUMENT_TAKEN", "message": "Ya existe un estudiante con ese documento.", "correlationId": "…", "details": [{ "field": "documentNumber", "message": "…" }] }
```

`code` es un valor de `ErrorCode` en `@nexoedu/shared/errors.ts`. Códigos base [S0]: `VALIDATION_FAILED`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `RATE_LIMITED`, `INTERNAL_ERROR`. Cada historia agrega los suyos en el mismo PR (ej. `INVALID_CREDENTIALS`, `TENANT_NOT_ACTIVE`, `STUDENT_DOCUMENT_TAKEN`, `CONSENT_REQUIRED`, `IMPORT_FILE_TOO_LARGE`, `CAMPAIGN_NOT_ELIGIBLE`, `SYSTEM_CAMPAIGN_LOCKED`). Prisma `P2002` → 409 `CONFLICT` genérico; `P2025` → 404.
- **Estudiante pidiendo datos ajenos** → **404** (no 403): los servicios filtran por dueño.
- **Swagger**: cada endpoint con `@ApiTags`, `@ApiOperation` y tipos de respuesta. `/docs` protegido con usuario y contraseña (`SWAGGER_USER`/`SWAGGER_PASSWORD`) en pruebas y apagado en producción.

### 6.2 Catálogo de endpoints

Leyenda de acceso: **P** público · **SA** superadmin · **IA** admin de colegio · **ST** estudiante · **T** requiere colegio (`@TenantScoped`).

| Sprint · HU | Método y ruta | Acceso | Request → Response |
|---|---|---|---|
| S0 · HU-02 | `GET /health` | P | → `{ status: 'ok', db: 'up' }` |
| S0 · HU-07 | `GET /catalogs` | P | → `{ documentTypes, genders, grades, localities, neighborhoods }` (cacheable) |
| S1 · HU-10 | `POST /auth/login` | P | `LoginRequest {email,password}` → `LoginResponse {accessToken, expiresIn, user: SessionUser}` + cookie |
| S1 · HU-10 | `POST /auth/refresh` | P (cookie) | → `LoginResponse` + cookie rotada |
| S1 · HU-10 | `POST /auth/logout` | autenticado | → 204, revoca la sesión y borra la cookie |
| S1 · HU-10 | `GET /me` | autenticado | → `SessionUser {id, email, role, tenantId, tenantName, mustConsent}` |
| S1 · HU-22 | `POST /tenants` | SA | `CreateTenantRequest {name, daneCode, neighborhoodId, adminEmail}` → 202 `TenantDto` (status PROVISIONING; incluye `locality: {id, name}` calculada desde `neighborhoods`) |
| S1 · HU-22 | `POST /tenants/:id/retry-provisioning` | SA | → 202 `TenantSummary` |
| S1 · HU-23 | `GET /tenants` | SA | `PageQuery & {status?, localityId?}` (filtra mediante `tenants → neighborhoods → localities`) → `PageResult<TenantDto>` |
| S1 · HU-23 | `GET /tenants/:id` | SA | → `TenantDetail` (incluye `locality: {id, name}` calculada desde `neighborhoods`) |
| S3 · HU-25 | `PATCH /tenants/:id` | SA | `UpdateTenantRequest {name?, neighborhoodId?, address?, phone?, email?, website?, latitude?, longitude?}` → `TenantDetail`. No se pueden cambiar `daneCode`, `slug`, `schemaName` ni `status`. |
| S3 · HU-25 | `POST /tenants/:id/deactivate` · `POST /tenants/:id/activate` | SA | → `TenantSummary`. Al desactivar, se revocan las sesiones de sus usuarios y los datos se conservan. |
| S2 · HU-14 | `GET /auth/activation/:token` | P | → `{ email, requiresGuardianConsent }` o 410 |
| S2 · HU-14 | `POST /auth/activate` | P | `{token, password}` → `LoginResponse` (entra directo) |
| S2 · HU-24 | `POST /tenants/:id/admins` · `PATCH /tenants/:id/admins/:userId` · `POST /tenants/:id/admins/:userId/resend-invitation` | SA | alta, activar/desactivar, reenviar |
| S2 · HU-27 | `POST /students` | IA, T | `CreateStudentRequest` → 201 `StudentDetail` (envía invitación) |
| S2 · HU-28 | `GET /students` | IA, T | `PageQuery & {grade?, status?, freshness?}` → `PageResult<StudentListItem>` (egresados al final) |
| S2 · HU-28 | `GET /students/:id` | IA, T | → `StudentDetail` |
| S2 · HU-29 | `PATCH /students/:id` | IA, T | `UpdateStudentAcademicRequest {gradeCode?, status?, groupName?, readyToGraduate?}` → `StudentDetail` |
| S2 · HU-14 | `POST /students/:id/resend-invitation` | IA, T | → 204 |
| S2 · HU-30 | `GET /me/student` | ST, T | → `StudentDetail` (propio) |
| S2 · HU-31 | `GET /consents/current-policy` · `POST /consents` · `GET /consents/me` | ST, T | `ConsentRequest {givenBy, guardian?}` → `ConsentStatus` |
| S2 · HU-36 | `GET /imports/template?format=xlsx|csv` | IA, T | → archivo |
| S2 · HU-37 | `POST /imports` (multipart `file`) | IA, T | → `ImportBatchSummary` (VALID o INVALID con errores) |
| S2 · HU-37 | `GET /imports` · `GET /imports/:id` · `GET /imports/:id/errors.csv` | IA, T | historial, detalle, reporte |
| S2 · HU-38 | `POST /imports/:id/confirm` | IA, T | → `ImportBatchSummary` (IMPORTED) |
| S3 · HU-32 | `GET /students/:id/history` | IA, T | → `PageResult<ChangeHistoryItem>` |
| S3 · HU-34 | `POST /students/graduate` | IA, T | `{studentIds: string[]}` → `{graduated: number}` |
| S3 · HU-35 | `PUT /me/student/occupation` | ST (egresado), T | `OccupationRequest` → `StudentDetail` |
| S3 · HU-43 | `POST/GET/PATCH /campaigns` (institucional) | IA, T | `CampaignInput` → `CampaignDetail` |
| S3 · HU-43 | `POST/GET/PATCH /district-campaigns` | SA | `DistrictCampaignInput` → `CampaignDetail` |
| S3 · HU-44 | `GET /me/campaigns` · `POST /me/campaigns/:origin/:id/enroll` · `PUT /me/campaigns/:origin/:id/data` | ST, T | tarjetas, inscripción, actualización |
| S3 · HU-46/47 | `GET /campaigns/:origin/:id/follow-up` · `GET …/follow-up.csv` · `POST …/remind` | IA (SA para distritales) | métricas y faltantes |
| S3 · HU-50 | `GET /notifications` · `GET /notifications/unread-count` · `POST /notifications/:id/read` | autenticado | |
| S3 · HU-16 | `GET /audit-logs` | SA | `PageQuery & {tenantId?, action?, from?, to?}` |
| S3 · HU-15 | `POST /auth/forgot-password` · `POST /auth/reset-password` · `POST /auth/change-password` | P / P / autenticado | respuesta idéntica exista o no el correo |
| S3 · HU-53 | `GET /indicators/school?from&to` | IA, T | → `SchoolIndicators` |
| S3 · HU-53 | `GET /indicators/district?from&to&localityId&campaignId` | SA | → `DistrictIndicators` |
| S3 · HU-53 | `POST /indicators/recalculate` | SA | → 202 |
| S4 · HU-57 | `GET /indicators/school.csv` · `GET /indicators/district.csv` | IA / SA | CSV con celdas escapadas |
| S4 · HU-17 | `POST /auth/mfa/setup` · `POST /auth/mfa/verify` · `POST /auth/login/mfa` | SA | TOTP |
| S4 · HU-21 | `POST /tenants/:id/contextual-access` · `DELETE /contextual-access` | SA | `{reason}` → `{expiresAt}` |

Límites de peticiones (HU-12): login 5/min por IP+correo; recuperación, activación, inscripción, importación y exportación con límites propios en `THROTTLE_*`.

---

## 7. Servicios internos (lo que un módulo le ofrece a otro)

| Servicio | Firma | Creado en | Lo usan |
|---|---|---|---|
| `AuditService` | `log(entry: { action: AuditAction; entityType?: string; entityId?: string; tenantId?: string \| null; metadata?: Record<string, unknown> }): Promise<void>` — toma actor, IP, `correlationId` y `accessMode` del `RequestContext`. Nunca guarda contraseñas, tokens ni datos personales en `metadata`. | S1 · HU-12 (mínimo) · S3 · HU-16 (completo) | auth, tenants, students, imports, campaigns |
| `AuditAction` | `'AUTH_LOGIN' \| 'AUTH_LOGIN_FAILED' \| 'AUTH_LOGOUT' \| 'AUTH_REFRESH_REUSE' \| 'TENANT_CREATED' \| 'TENANT_UPDATED' \| 'TENANT_DEACTIVATED' \| 'ADMIN_INVITED' \| 'STUDENT_CREATED' \| 'STUDENT_UPDATED' \| 'STUDENTS_GRADUATED' \| 'IMPORT_CONFIRMED' \| 'CONSENT_GIVEN' \| 'CROSS_TENANT_DENIED' \| 'CONTEXTUAL_ACCESS_OPENED' \| …` (se agregan en el PR que los usa) | S1 | |
| `MailService` | `send(message: { to: string; template: MailTemplate; data: Record<string, string> }): Promise<void>` — por defecto **encola**; el adaptador lo elige `MAIL_PROVIDER` (`console` \| `smtp` \| `brevo`). | S1 · HU-22 (interfaz + `console`) · S2 · HU-49 (smtp, brevo, cola, límite diario) | provisioning, students, imports, campaigns, alerts |
| `MailTemplate` | `'ADMIN_INVITATION' \| 'STUDENT_INVITATION' \| 'PASSWORD_RESET' \| 'CAMPAIGN_CONFIRMATION' \| 'CAMPAIGN_REMINDER' \| 'SECURITY_ALERT'` | S1/S2 | |
| `OneTimeTokenService` | `issue(userId, purpose, ttl): Promise<string>` (devuelve el token en claro una sola vez; invalida los anteriores del mismo propósito) · `consume(token, purpose): Promise<userId>` | S1 · HU-22 | activación, recuperación |
| `TenantMigrator` | `migrateSchema(schemaName): Promise<MigrationReport>` · `migrateAll(): Promise<MigrationReport[]>` | S1 · HU-08 | provisioning, runner CLI |
| `ProvisioningService` | `provision(tenantId): Promise<void>` idempotente; pasos: `createSchema → migrate → createGraduatesCampaign (vacío; se quita en S3 porque Graduados la crea la migración tenant) → inviteAdmin → markActive` | S1 · HU-22 | tenants |
| `CatalogService` | `getAll()` (cacheado en memoria) · `assertValid({documentTypeCode?, genderCode?, gradeCode?, localityId?, neighborhoodId?})` lanza 400 si un código no existe o el barrio no es de la localidad | S0 · HU-07 (Daniel; datos de Oscar) | students, imports, tenants |
| `StudentIdentityService` | `reserveDocument(tx, {documentNumber, …})` · `isDocumentTaken(documentNumber)` · `findTakenDocuments(numbers[])` | S2 · HU-27 | students, imports |
| `StudentHistoryService` | `recordChanges(tx, studentId, before, after, source)` usando la función pura `diffStudent(before, after): FieldChange[]` | S2 · HU-29 | students, campaigns, imports |
| `getFreshnessLight(lastUpdate: Date \| null, today: Date): 'GREEN' \| 'YELLOW' \| 'RED'` | función pura en `@nexoedu/shared` (≤90 verde, 91–180 amarillo, >180 o nunca rojo) | S2 · HU-33 | students, indicators, web |
| `QueueService` / colas BullMQ | colas `mail`, `imports`, `metrics`, `reminders`. Si Redis no está, la API arranca, avisa en el log y el correo se envía directo. | S2 · HU-04 · S3 · HU-39 | mail, imports, indicators |
| `NotificationsService` | `notify(userId, { type, title, body, link? })` · `notifyMany(userIds, …)` | S3 · HU-50 | campaigns, imports |
| `EligibilityService` | `listEligibleCampaigns(studentId)` (una sola consulta) · `countEligible(campaign)` · función pura `isEligible(student, criteria, today)` | S3 · HU-42 | campaigns, indicators |
| `tenantSql(schemaName)` | Helper en `src/tenant-platform/` que valida `^tenant_[0-9a-f]{12}$` y devuelve el identificador citado (`Prisma.raw`) para usar dentro de `$queryRaw` etiquetado. Única forma permitida de poner un schema en SQL crudo. | S1 · HU-19 | elegibilidad, métricas, seguimiento |
| `CampaignNotifier` | `onEnrollmentCompleted(enrollment)`: encola `CAMPAIGN_CONFIRMATION` | S3 · HU-45 | inscripción (HU-44) |
| `AlertService` | `recordSecurityEvent(type)`; envía correo cuando pasa el umbral | S3 · HU-74 | auth, tenant guard, filtro de errores |

Transacción todo o nada entre `public` y el schema del colegio (HU-27, HU-38): como son dos clientes Prisma, se usa **un solo cliente** para la transacción: el cliente del colegio con SQL calificado a `public` mediante `$executeRaw` con plantilla etiquetada para `users`, `tenant_memberships` y `student_profiles`, o la alternativa que fije el ADR 0008 (HU-38, S2). Hasta ese ADR, HU-27 usa compensación: crea en public, crea en tenant y, si falla lo segundo, borra lo primero dentro de un `try/catch`.

---

## 8. Front: contratos

- `lib/api/client.ts` [S1 · HU-60]: `apiFetch<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T>`. Antepone `/api`, agrega `Authorization: Bearer` desde la sesión, manda `credentials: 'same-origin'`; ante 401 intenta **una** vez `POST /api/auth/refresh` y repite; si falla, limpia la sesión y redirige a `/login`. Los errores se lanzan como `ApiError { status, code: ErrorCode, message, details, correlationId }`.
- `lib/api/errors.ts`: `toastApiError(error)` muestra `message` (ya viene en español) con `sonner`.
- `lib/auth/session.tsx` [S1 · HU-13]: `SessionProvider`, `useSession(): { user: SessionUser | null; status: 'loading' | 'authenticated' | 'anonymous'; login(); logout() }`.
- Datos con **TanStack Query**. Llaves: `['tenants', params]`, `['tenant', id]`, `['students', params]`, `['student', id]`, `['me']`, `['catalogs']`, `['imports']`, `['campaigns', params]`, `['notifications']`, `['indicators', scope, params]`.
- Formularios: `react-hook-form` + `zod`; los mensajes de error en español.
- Estilos: Tailwind v4 (`@tailwindcss/vite`) con tokens en `src/index.css` (`@theme`), componentes base de shadcn/ui en `components/ui/`. **Nunca** `dangerouslySetInnerHTML` ni `innerHTML`.
- Seguridad (HU-13): `vercel.json` (pruebas) y `nginx/default.conf.template` (Docker/Alcaldía) envían las **mismas** cabeceras: `Content-Security-Policy` sin `unsafe-inline` para scripts, `frame-ancestors 'none'`, `X-Content-Type-Options`, `Referrer-Policy`. El build de Vite no mete scripts en línea, así que no hace falta nonce.
- Rutas: React Router en modo datos (`createBrowserRouter` en `src/router.tsx`). Navegación con `<Link>`/`useNavigate`, parámetros con `useParams` (por ejemplo `/activate/:token`).
- Gráficas: Recharts [S4]. Mapa: Leaflet + react-leaflet con GeoJSON local [S4]. Las teselas públicas de OpenStreetMap exigen la atribución visible, no permiten descargas masivas ni uso offline y no tienen garantía de servicio ([política de uso](https://operations.osmfoundation.org/policies/tiles/)). Sirven para pruebas y la demo; antes de producción se revisa con la Alcaldía si usa sus propias teselas o un proveedor.

---

## 9. Variables de entorno (registro acumulado)

Toda variable nueva: se lee **solo** en `src/config/env.ts` (API) o, en la web, en `vite.config.ts`/plantilla de nginx (las del proxy) o `src/config/env.ts` (las `VITE_*`, que quedan públicas en el bundle), se documenta en el `.env.example` correspondiente, en `render.yaml` (si aplica) y en esta tabla, todo en el mismo PR.

| Variable | App | Desde | Ejemplo / valor por defecto | Nota |
|---|---|---|---|---|
| `PORT` | api | S0 | `3001` | |
| `NODE_ENV` | api (la web es estática y solo lo usa Vite al compilar) | S0 | `production` en Render y Alcaldía | |
| `DATABASE_URL` | api | S0 | pooler de transacciones (6543) en Supabase | En S2 (HU-73) usa el rol `nexoedu_runtime` |
| `DIRECT_URL` | api (CLI y provisioning) | S0 | pooler de sesión (5432) en Supabase | Lo usan las migraciones y, desde S1, `TenantMigrator`/provisioning dentro de la API (crear schemas). Rol `nexoedu_migrator` desde S2 (HU-73) |
| `CORS_ORIGINS` | api | S0 | `https://nexoedu-ashen.vercel.app` | Comodín `*` solo cubre `[a-z0-9-]` (HU-12) |
| `SWAGGER_ENABLED` | api | S0 | `true` en pruebas, `false` en producción | |
| `SWAGGER_USER`, `SWAGGER_PASSWORD` | api | S0 · HU-02 | — | Obligatorias si Swagger está encendido en `production` |
| `API_URL` | web | S0 | `http://localhost:3001` (local), `http://api:3001` (Docker) | Destino del proxy `/api` en Vite y nginx. No llega al navegador. En Vercel no existe: el destino está en `vercel.json` |
| `SEED_SUPERADMIN_EMAIL`, `SEED_SUPERADMIN_PASSWORD` | api (seed) | S1 · HU-10 | — | Solo para `db:seed`; nunca valores de ejemplo en producción |
| `JWT_ACCESS_SECRET` | api | S1 · HU-10 | ≥32 caracteres | La API no arranca si es corto o es el valor de ejemplo en `production` |
| `JWT_ISSUER`, `JWT_AUDIENCE` | api | S1 | `nexoedu-api`, `nexoedu-web` | |
| `JWT_ACCESS_TTL_SECONDS` | api | S1 | `900` | |
| `REFRESH_TOKEN_TTL_DAYS` | api | S1 | `7` | |
| `COOKIE_SECURE` | api | S1 | `true` (solo `false` en local http) | |
| `TRUST_PROXY` | api | S1 · HU-12 | `1` | Para leer la IP real detrás de Render, Vercel o Nginx |
| `THROTTLE_LOGIN_PER_MINUTE` etc. | api | S1 · HU-12 | `5` | |
| `TENANT_DB_POOL_MAX` | api | S1 · HU-19 | `2` | Conexiones por cliente de colegio |
| `TENANT_CLIENT_CACHE_SIZE` | api | S1 · HU-19 | `20` | |
| `WEB_BASE_URL` | api | S1 · HU-22 | `https://nexoedu-ashen.vercel.app` | Para armar enlaces de correo |
| `MAIL_PROVIDER` | api | S1 | `console` · `smtp` (S2) · `brevo` (S2) | |
| `MAIL_FROM` | api | S2 · HU-49 | `NexoEdu <no-reply@…>` | |
| `SMTP_HOST`, `SMTP_PORT` | api | S2 | `localhost`, `1025` (Mailpit) | |
| `BREVO_API_KEY` | api | S2 | — | Secreto |
| `MAIL_DAILY_LIMIT` | api | S2 | `300` | |
| `REDIS_URL` | api | S2 · HU-04 | `redis://localhost:6379` | Opcional: sin ella la API arranca y avisa |
| `IMPORT_MAX_ROWS`, `IMPORT_MAX_FILE_MB` | api | S2 · HU-37 | `5000`, `5` | |
| `ALERT_EMAIL_TO`, `ALERT_FAILED_LOGIN_THRESHOLD`, `ALERT_WINDOW_MINUTES` … | api | S3 · HU-74 | — | |
| `METRICS_CRON` | api | S3 · HU-53 | `0 5 * * *` (hora del servidor en UTC) | |
| `REMINDERS_CRON` | api | S4 · HU-51 | `0 13 * * 1` | |
| `LOG_LEVEL` | api | S4 · HU-67 | `info` | |
| `MFA_ISSUER` | api | S4 · HU-17 | `NexoEdu` | |
| `MFA_ENCRYPTION_KEY` | api | S4 · HU-17 | 32 bytes en base64 | Cifra los secretos TOTP en la BD |
| `ALLOW_DEMO_SEED` | api (seed) | S3 · HU-09 | `false` | `db:seed:demo` se niega en `production` salvo `true` |

---

## 10. Scripts `pnpm` (contrato para el CI, Render y la Alcaldía)

| Script | Dónde | Desde |
|---|---|---|
| `pnpm dev` / `build` / `lint` / `typecheck` / `test` | raíz (`pnpm -r`, en orden de dependencias) | S0 |
| `pnpm format` / `format:check` | raíz (Prettier; `format:check` corre en el CI) | S0 · HU-03 |
| `pnpm --filter api test:e2e` | api | S1 · HU-20 |
| `pnpm --filter api db:generate` | api (ambos clientes) | S0/S1 |
| `pnpm --filter api db:migrate:core` | api | S0 · HU-06 (reemplaza a `db:migrate:deploy`) |
| `pnpm --filter api db:migrate:tenant:dev` | api | S1 · HU-08 |
| `pnpm --filter api db:migrate:tenants` | api | S1 · HU-08 |
| `pnpm --filter api db:seed` | api | S0 · HU-07 |
| `pnpm --filter api db:seed:demo` | api | S3 · HU-09 |
| `pnpm --filter api metrics:run` | api | S3 · HU-53 |

---

## 11. ADR reservados (para no chocar números)

| Nº | Tema | Historia | Responsable | Sprint |
|---|---|---|---|---|
| 0005 | Modelo de datos Core y tenant (ERD) | HU-05 | Jorge | S0 |
| 0006 | Estrategia de Prisma para schemas por colegio | HU-70 | Jorge | S0 |
| 0007 | Campañas distritales e institucionales | HU-41 | Habith | S2 |
| 0008 | Transacción de la carga masiva entre public y tenant | HU-38 | Daniel | S2 |
| 0009 | Roles de base de datos con mínimo privilegio | HU-73 | Jorge/Habith | S2 |
| 0010 | Despliegue en los servidores de la Alcaldía | HU-66/75 | Daniel | S4 |
| 0011 | Frontend en React + Vite (SPA) en lugar de Next.js | — | Habith | S0 (ya escrita) |

---

## 12. Despliegue: los dos entornos con el mismo artefacto

| Pieza | Pruebas (hoy) | Alcaldía (anticipado) |
|---|---|---|
| Web | Vercel (rama `develop`), build estático + `vercel.json` (rewrite `/api` → Render) | Contenedor `apps/web/Dockerfile` (nginx con el build y proxy `/api` → `API_URL`) detrás del proxy inverso |
| API | Render, contenedor `apps/api/Dockerfile` | El mismo contenedor |
| Proxy inverso | Lo hace Vercel (`vercel.json`) | Nginx: TLS, HSTS, `/` y `/api/` → `web:3000` (el nginx de la web reenvía `/api` a la API) |
| BD | Supabase (solo Postgres) | PostgreSQL 17 estándar, red interna de Docker |
| Redis | Render Key Value (S2, aprobado el 9 dic) | Contenedor `redis` interno |
| Correo | Brevo por HTTP | Brevo o el SMTP de la Alcaldía (solo cambia `MAIL_PROVIDER`) |
| Migraciones | GitHub Actions: core → seed → tenants → Deploy Hook | Runbook: `docker compose run --rm migrate` (mismas etapas) |
| Secretos | Render, Vercel y environment `pruebas` de GitHub | Archivo `.env` con permisos 600 o Docker secrets |

Todo PR que agregue infraestructura (Redis, cron, colas, archivos) debe funcionar en `docker compose up` **y** describir en su PR cómo se configura en Render.
)` |
| `tenant_memberships` | `id`, `user_id`, `tenant_id`, `role` MembershipRole, `status` MembershipStatus, `started_at`, `ended_at` null, `end_reason` null (`TRANSFER`, `DEACTIVATED`), `created_at`, `updated_at` | Índice único **parcial** `UNIQUE (user_id) WHERE status = 'ACTIVE'` → **una sola membresía activa por usuario**; las anteriores quedan como historial (ver §3.2.1) |
| `student_profiles` | `id`, `document_type_code`, `document_number`, `tenant_id`, `user_id`, `student_id` (id en el schema del colegio), `created_at` | `UNIQUE(document_number)`, `UNIQUE(user_id)`, FK `document_type_code → document_types.code`, FK `tenant_id → tenants.id`, FK `user_id → users.id`; `student_id` es referencia lógica al schema tenant — es el **registro global de documentos** |
| `refresh_tokens` | `id`, `user_id`, `session_id` (familia), `token_hash` char(64), `expires_at`, `revoked_at`, `replaced_by_id` nullable (FK autorreferenciada), `ip`, `user_agent`, `created_at` | `UNIQUE(token_hash)`, `UNIQUE(replaced_by_id)` (admite múltiples NULL), índices `(user_id)`, `(session_id)`; `replaced_by_id` usa `ON DELETE SET NULL` y `ON UPDATE RESTRICT` |
| `one_time_tokens` | `id`, `user_id`, `purpose` OneTimeTokenPurpose, `token_hash` char(64), `expires_at`, `used_at`, `created_at` | `UNIQUE(token_hash)` |
| `audit_logs` | `id`, `actor_user_id` null, `actor_role`, `tenant_id` null, `action` varchar(64), `entity_type`, `entity_id`, `access_mode` AccessMode, `ip`, `correlation_id`, `metadata` jsonb, `created_at` | índice `(tenant_id, created_at)`. **Solo INSERT** (trigger en S3 · HU-16, permisos en S2 · HU-73) |
| `tenant_migration_runs` | `id`, `tenant_id`, `migration_name`, `status` (`APPLIED`/`FAILED`/`SKIPPED`), `error`, `started_at`, `finished_at` | índice `(tenant_id)` |
| `document_types` | `code` PK (`TI`, `CC`, `RC`, `CE`, `PPT`, `PA`, `NUIP`), `name`, `is_active` bool | catálogo |
| `genders` | `code` PK, `name`, `is_active` bool | catálogo |
| `grades` | `code` PK (`"0"`…`"11"`), `name`, `sort_order`, `is_active` bool | catálogo |
| `localities` | `id` smallint PK, `code`, `name`, `is_active` bool | catálogo (5 localidades de Barranquilla) |
| `neighborhoods` | `id` smallint PK, `locality_id`, `name`, `code`, `is_active` bool | catálogo (187 barrios), `UNIQUE(locality_id, name)` |

#### 3.2.1 Membresías: un colegio activo a la vez (decidido por Habith, 9 dic)

- Se conserva la tabla `tenant_memberships` del PDF **con historial**, pero un usuario solo puede tener **una membresía `ACTIVE` a la vez**. Lo garantiza la base con un índice único parcial (Prisma no lo genera: se agrega a mano en el SQL de la migración, con un comentario que explique por qué). Es PostgreSQL estándar.
- **Diferencia con el PDF:** el PDF permite varias membresías activas y un selector de colegio en el login. En NexoEdu v2 no hay selector: el colegio sale de la única membresía activa. Se registra en el ADR 0005.
- **Traslado de colegio:** en una transacción se cierra la membresía actual (`status=DISABLED`, `ended_at=now()`, `end_reason='TRANSFER'`) y se abre otra `ACTIVE` en el nuevo colegio. Para estudiantes también se actualiza `student_profiles` (`tenant_id`, `student_id`) y el registro del colegio anterior queda `INACTIVE` (sus datos se conservan). El flujo completo de traslado no está en el backlog (DEBT #4); el modelo ya lo soporta.
- Las consultas de login y del `TenantGuard` buscan siempre la membresía con `status = 'ACTIVE'`.

**[S2]** `consent_policies` (`version` PK varchar, `content` text, `published_at`, `is_current` bool) · **[S3]** `district_campaigns`, `notifications`, `district_metrics_daily`, `school_metrics_daily` · **[S4]** `tenant_access_sessions` (acceso contextual).

### 3.3 Schema `tenant_<hex>` (uno por colegio, misma estructura)

| Tabla | Sprint | Columnas clave |
|---|---|---|
| `students` | S1 · HU-08 (tabla) / S2 (uso) | `id`, `user_id` (uuid de public.users, sin FK), `document_type_code`, `document_number`, `first_names`, `last_names`, `birth_date` date, `gender_code`, `email`, `phone`, `address`, `locality_id`, `neighborhood_id`, `grade_code`, `group_name` null, `status` StudentStatus, `ready_to_graduate` bool, `graduated_at` null, `occupation_status` null, `occupation_place` null, `occupation_since` null, `data_updated_at` (última actualización de datos, alimenta el semáforo), `created_at`, `updated_at`. `UNIQUE(document_number)`, `UNIQUE(user_id)` |
| `data_change_history` | S2 · HU-29/32 | `id`, `student_id`, `field`, `old_value` text, `new_value` text, `changed_by_user_id`, `source` ChangeSource, `changed_at` |
| `student_contacts` | S2 · HU-31 | `id`, `student_id`, `full_name`, `relationship` (parentesco), `phone`, `email` nullable, `is_legal_guardian` bool, `created_at`, `updated_at`; relación 1:N con `students`. No almacena documento ni credenciales. |
| `consent_records` | S2 · HU-31 | `id`, `student_id`, `user_id`, `policy_version`, `given_by` ConsentGivenBy, `guardian_full_name`, `guardian_document_type`, `guardian_document_number`, `guardian_relationship`, `ip`, `user_agent`, `accepted_at`. **Solo INSERT**. Consentimiento obligatorio para usar el sistema, no para crear ni importar estudiantes (ADR 0004). |
| `import_batches` | S2 · HU-37 | `id`, `file_name`, `file_sha256`, `status` ImportStatus, `total_rows`, `error_count`, `imported_count`, `uploaded_by_user_id`, `created_at`, `finished_at` |
| `import_errors` | S2 · HU-37 | `id`, `batch_id`, `row_number`, `column`, `code`, `message` |
| `import_rows` | S2 · HU-37 | `id`, `batch_id`, `row_number`, `data` jsonb (fila normalizada y válida, se borra al importar) |
| `campaigns` | S3 · HU-43 | `id`, `title`, `description`, `starts_at`, `ends_at`, `status`, `is_system_campaign` bool, `system_key` null (`GRADUATES`), criterios (ver 3.4), `fields_to_update` text[], `email_message`, `created_by_user_id`, `created_at`, `updated_at` |
| `campaign_enrollments` | S3 · HU-44 | `id`, `student_id`, `campaign_origin` CampaignOrigin, `campaign_id`, `status` EnrollmentStatus, `enrolled_at`, `updated_at`. `UNIQUE(student_id, campaign_origin, campaign_id)` |

Sin tablas de autenticación en los tenants. El vínculo con `public.users` es por UUID, validado en el servicio (no hay FK entre schemas).

### 3.4 Criterios de elegibilidad de campañas (mismo formato en `public.district_campaigns` y `tenant.campaigns`) [S2 · HU-41 decide, S3 implementa]

Columnas (todas opcionales; vacío = no filtra): `criteria_grades` text[], `criteria_statuses` StudentStatus[], `criteria_locality_ids` smallint[], `criteria_neighborhood_ids` smallint[], `criteria_min_age` smallint, `criteria_max_age` smallint, `criteria_ready_to_graduate` bool. Distritales además: `scope` (`ALL`, `LOCALITIES`, `TENANTS`), `scope_locality_ids` smallint[], `scope_tenant_ids` uuid[].

Tipo compartido: `EligibilityCriteria` en `@nexoedu/shared/campaigns.ts`.

### 3.5 Tablas de métricas (public) [S1 · HU-52 define · S3 · HU-53 crea]

`school_metrics_daily(metric_date, tenant_id, metric_key, category varchar NOT NULL DEFAULT 'all', dimension_key, dimension_value, value numeric)` y `district_metrics_daily(metric_date, metric_key, category varchar NOT NULL DEFAULT 'all', dimension_key, dimension_value, value numeric)`, con `UNIQUE(metric_date, [tenant_id,] metric_key, category, dimension_key, dimension_value)`. Índices: `(tenant_id, metric_key, metric_date)` en colegio y `(metric_key, metric_date)` en distrito. Ninguna columna de la llave es nula: `'all'` para "sin división" y `'unknown'` para "sin dato". `metric_date` es fecha de Bogotá. `value` es siempre un **conteo**; los porcentajes se calculan al leer, y el distrito es la suma de los colegios. Los tableros **solo leen estas tablas**. Definición completa de cada indicador: [`docs/indicators/`](../indicators/README.md).

| `metric_key` | `category` | `dimension_key` (colegio y distrito) | Población base |
|---|---|---|---|
| `students_total` | `all` | `all`, `grade` (`"0"`…`"11"`, `alumni`), `gender`, `locality`, `neighborhood` | `ACTIVE` + `ALUMNI` |
| `students_by_status` | `ACTIVE`, `ALUMNI`, `INACTIVE` | `all`, `locality`, `neighborhood` | todos |
| `freshness_by_light` | `GREEN`, `YELLOW`, `RED` | `all`, `grade`, `locality`, `neighborhood` | `ACTIVE` + `ALUMNI` |
| `campaign_participation` | `eligible`, `enrolled`, `updated` | `campaign` (uuid; en el distrito solo campañas distritales) | elegibles de cada campaña (sin Graduados) |
| `graduates_progress` | `eligible`, `enrolled`, `updated` | `all`, `group` (solo colegio), `locality` | promoción del año (`ready_to_graduate`) |
| `alumni_occupation` | `STUDYING`, `WORKING`, `BOTH`, `NEITHER`, `UNKNOWN` | `all`, `graduation_year`, `locality`, `neighborhood` | `ALUMNI` |

`locality` y `neighborhood` son los de **residencia** del estudiante (`students.locality_id`, `neighborhood_id`). Para comparar colegios, el endpoint del superadmin lee `school_metrics_daily` de todos los colegios y la une con `public.tenants` (localidad del colegio); el distrito no guarda un corte por colegio. El endpoint distrital responde los conteos de 1 a 4 como "menos de 5" (datos de menores, Ley 1581); las tablas guardan el número real.

---

## 4. Prisma y multitenancy

### 4.1 Clientes

| Servicio | Archivo | Uso |
|---|---|---|
| `CorePrismaService` | `src/core/prisma/core-prisma.service.ts` [S0 · HU-06] | Cliente generado de `prisma/core` (salida `src/generated/core`). Siempre `public`. Reemplaza al `PrismaService` del esqueleto. |
| `TenantPrismaFactory` | `src/tenant-platform/tenant-prisma.factory.ts` [S1 · HU-19] | Cliente generado de `prisma/tenant` (salida `src/generated/tenant`), uno por schema, cacheado. |

Interfaz que **no cambia** sin importar lo que decida el spike:

```ts
/** Tipo del cliente de un colegio (generado desde prisma/tenant). */
export type TenantPrismaClient = import('../generated/tenant/client').PrismaClient;

export interface TenantPrismaFactory {
  /** Cliente del colegio de la petición actual (lee el schema de RequestContext). Lanza 403 si no hay colegio. */
  forCurrentTenant(): TenantPrismaClient;
  /** Cliente de un schema concreto. Solo para provisioning, runner, métricas y pruebas. Valida ^tenant_[0-9a-f]{12}$. */
  forSchema(schemaName: string): TenantPrismaClient;
}
```

**Estrategia por defecto (la confirma o cambia el spike HU-70, ADR 0006):** un `PrismaClient` por schema con el adaptador `new PrismaPg({ connectionString, max: TENANT_DB_POOL_MAX }, { schema: schemaName })`, cacheado en un `Map` con límite (`TENANT_CLIENT_CACHE_SIZE`, expulsa el menos usado y hace `$disconnect`). **Nunca** `SET search_path` en una conexión compartida.

### 4.2 Migraciones

| Qué | Cómo | Script |
|---|---|---|
| Core | `prisma migrate deploy --config prisma.core.config.ts` con `DIRECT_URL` | `pnpm --filter api db:migrate:core` |
| Tenant (desarrollo) | `prisma migrate dev --config prisma.tenant.config.ts` contra el schema `tenant_000000000000` local | `pnpm --filter api db:migrate:tenant:dev` |
| Tenant (todos los colegios) | `scripts/migrate-tenants.ts`: toma un `pg_advisory_lock`, recorre `public.tenants` (`ACTIVE`, `PROVISIONING`, `ERROR`), aplica las migraciones pendientes de `prisma/tenant/migrations` a cada schema, registra cada resultado en `tenant_migration_runs`, actualiza `tenants.schema_version`, imprime un reporte y sale con código ≠ 0 si algún colegio falló | `pnpm --filter api db:migrate:tenants` |
| Un solo colegio (desde código) | `TenantMigrator.migrateSchema(schemaName)` — misma lógica que el runner, la usa el provisioning | — |
| Semillas | `pnpm --filter api db:seed` (catálogos + superadmin desde env), idempotente con `upsert` | — |

Orden en cada despliegue (GitHub Actions en pruebas, runbook en la Alcaldía): **1) migrate core → 2) seed → 3) migrate tenants → 4) desplegar la API.** La API nunca migra al arrancar.

Reglas de migraciones: nunca editar una migración ya mergeada; cambios destructivos en dos pasos (expand-contract); los SQL de tenant **no** llevan el nombre del schema (sin `"tenant_x".`), el schema lo pone el runner.

---

## 5. Autenticación y sesión [S1 · HU-10/11/13]

- **Access token**: JWT HS256, vida `JWT_ACCESS_TTL_SECONDS` (900). Claims: `sub` (userId), `sid` (sessionId), `role` (Role), `tid` (tenantId o `null`), `iss`=`JWT_ISSUER`, `aud`=`JWT_AUDIENCE`. Se verifica algoritmo, `iss`, `aud` y `exp`. Si `JWT_ACCESS_SECRET` tiene menos de 32 caracteres la API no arranca.
- **Refresh token**: 32 bytes aleatorios en base64url; en BD solo su SHA-256. Vida `REFRESH_TOKEN_TTL_DAYS` (7). Rotación en cada uso. Reuso de un token revocado → se revocan **todas** las sesiones del usuario.
- **Cookie**: `nx_refresh`, `HttpOnly`, `Secure` (salvo `COOKIE_SECURE=false` en local), `SameSite=Strict`, `Path=/`. La pone la API; el navegador la ve en el dominio del front porque todo pasa por el proxy `/api`.
- **Contraseñas**: Argon2id (paquete `argon2`). Mínimo 10 caracteres y fuera de la lista de contraseñas comunes (S3 · HU-15).
- **Rol efectivo**: `is_super_admin` → `SUPER_ADMIN`; si no, el `role` de su única membresía `ACTIVE`. Si no tiene membresía activa o el colegio no está activo, no hay login (mensaje genérico).
- **Front**: el access token vive **solo en memoria** (React context). Al cargar la app se llama `POST /api/auth/refresh` para recuperar la sesión. Mientras ese refresh responde, `RequireAuth` muestra un cargando. Si termina sin sesión, redirige a `/login?redirectTo=<ruta>`. La cookie es `HttpOnly`, así que el front no la puede leer: solo sabe si hay sesión por la respuesta del refresh. La seguridad real la pone la API.
- **Páginas de inicio por rol**: `SUPER_ADMIN` → `/superadmin/schools`, `INSTITUTION_ADMIN` → `/admin/students`, `STUDENT` → `/student/profile` (o `/consent` si falta consentimiento). En S4 los admin aterrizan en su tablero.
- **Ruta `/`**: no hay landing pública (HU-62 descartada por Habith el 10 dic; no se construye). `/` solo redirige: sin sesión a `/login` y con sesión a la página de inicio de su rol. Se arma en T1.11.

### 5.1 Guards globales (orden)

1. `ThrottlerGuard` (S1 · HU-12)
2. `JwtAuthGuard` (S1 · HU-11): todo es privado salvo `@Public()`.
3. `RolesGuard` (S1 · HU-11): `@Roles(Role.SUPER_ADMIN, …)`.
4. `TenantGuard` (S1 · HU-18): para rutas con `@TenantScoped()`. Resuelve el colegio **desde la membresía del usuario** (nunca de un parámetro del cliente), verifica que el colegio esté `ACTIVE` y la membresía `ACTIVE`, y llena `RequestContext.tenant`. Si algo falla: deniega (fail closed). En S4 (HU-21) acepta `X-Tenant-Id` **solo** para `SUPER_ADMIN` con un acceso contextual vigente.
5. `ConsentGuard` (S2 · HU-31): para `STUDENT`, bloquea todo salvo `/auth/*`, `/me`, `/consents/*` si no tiene consentimiento vigente.

### 5.2 `RequestContext` [S1 · HU-18]

```ts
// src/common/context/request-context.ts — AsyncLocalStorage
export interface RequestContextData {
  correlationId: string;                 // de la cabecera x-correlation-id o uuid nuevo; se devuelve en la respuesta
  ip: string;
  user?: { id: string; role: Role; tenantId: string | null; sessionId: string };
  tenant?: { id: string; schemaName: string; accessMode: 'NORMAL' | 'CONTEXTUAL_ACCESS' };
}
export const RequestContext = {
  get(): RequestContextData,             // lanza si se llama fuera de una petición
  getTenantOrThrow(): NonNullable<RequestContextData['tenant']>,
  getUserOrThrow(): NonNullable<RequestContextData['user']>,
};
```

---

## 6. API HTTP

### 6.1 Reglas generales

- **Rutas sin prefijo** en la API (`/auth/login`). El navegador siempre llama a `/api/...` en el dominio del front; quien reenvía `/api/:path*` → `<API>/:path*` es el proxy de Vite en local, `vercel.json` en pruebas y el nginx de la imagen web en Docker/Alcaldía (ADR 0011). **El front nunca llama a la API por su URL directa desde el navegador.**
- **Validación**: `ValidationPipe` global con `whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`.
- **Paginación**: query `page` (≥1, por defecto 1), `pageSize` (1–100, por defecto 20), `search`, `sort` (`campo` o `-campo`). Respuesta `PageResult<T> = { items: T[]; page: number; pageSize: number; total: number }`.
- **Errores** (siempre este cuerpo, nunca stack traces ni nombres de tablas):

```json
{ "statusCode": 409, "code": "STUDENT_DOCUMENT_TAKEN", "message": "Ya existe un estudiante con ese documento.", "correlationId": "…", "details": [{ "field": "documentNumber", "message": "…" }] }
```

`code` es un valor de `ErrorCode` en `@nexoedu/shared/errors.ts`. Códigos base [S0]: `VALIDATION_FAILED`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `RATE_LIMITED`, `INTERNAL_ERROR`. Cada historia agrega los suyos en el mismo PR (ej. `INVALID_CREDENTIALS`, `TENANT_NOT_ACTIVE`, `STUDENT_DOCUMENT_TAKEN`, `CONSENT_REQUIRED`, `IMPORT_FILE_TOO_LARGE`, `CAMPAIGN_NOT_ELIGIBLE`). Prisma `P2002` → 409 `CONFLICT` genérico; `P2025` → 404.
- **Estudiante pidiendo datos ajenos** → **404** (no 403): los servicios filtran por dueño.
- **Swagger**: cada endpoint con `@ApiTags`, `@ApiOperation` y tipos de respuesta. `/docs` protegido con usuario y contraseña (`SWAGGER_USER`/`SWAGGER_PASSWORD`) en pruebas y apagado en producción.

### 6.2 Catálogo de endpoints

Leyenda de acceso: **P** público · **SA** superadmin · **IA** admin de colegio · **ST** estudiante · **T** requiere colegio (`@TenantScoped`).

| Sprint · HU | Método y ruta | Acceso | Request → Response |
|---|---|---|---|
| S0 · HU-02 | `GET /health` | P | → `{ status: 'ok', db: 'up' }` |
| S0 · HU-07 | `GET /catalogs` | P | → `{ documentTypes, genders, grades, localities, neighborhoods }` (cacheable) |
| S1 · HU-10 | `POST /auth/login` | P | `LoginRequest {email,password}` → `LoginResponse {accessToken, expiresIn, user: SessionUser}` + cookie |
| S1 · HU-10 | `POST /auth/refresh` | P (cookie) | → `LoginResponse` + cookie rotada |
| S1 · HU-10 | `POST /auth/logout` | autenticado | → 204, revoca la sesión y borra la cookie |
| S1 · HU-10 | `GET /me` | autenticado | → `SessionUser {id, email, role, tenantId, tenantName, mustConsent}` |
| S1 · HU-22 | `POST /tenants` | SA | `CreateTenantRequest {name, daneCode, neighborhoodId, adminEmail}` → 202 `TenantDto` (status PROVISIONING; incluye `locality: {id, name}` calculada desde `neighborhoods`) |
| S1 · HU-22 | `POST /tenants/:id/retry-provisioning` | SA | → 202 `TenantSummary` |
| S1 · HU-23 | `GET /tenants` | SA | `PageQuery & {status?, localityId?}` (filtra mediante `tenants → neighborhoods → localities`) → `PageResult<TenantDto>` |
| S1 · HU-23 | `GET /tenants/:id` | SA | → `TenantDetail` (incluye `locality: {id, name}` calculada desde `neighborhoods`) |
| S3 · HU-25 | `PATCH /tenants/:id` | SA | `UpdateTenantRequest {name?, neighborhoodId?, address?, phone?, email?, website?, latitude?, longitude?}` → `TenantDetail`. No se pueden cambiar `daneCode`, `slug`, `schemaName` ni `status`. |
| S3 · HU-25 | `POST /tenants/:id/deactivate` · `POST /tenants/:id/activate` | SA | → `TenantSummary`. Al desactivar, se revocan las sesiones de sus usuarios y los datos se conservan. |
| S2 · HU-14 | `GET /auth/activation/:token` | P | → `{ email, requiresGuardianConsent }` o 410 |
| S2 · HU-14 | `POST /auth/activate` | P | `{token, password}` → `LoginResponse` (entra directo) |
| S2 · HU-24 | `POST /tenants/:id/admins` · `PATCH /tenants/:id/admins/:userId` · `POST /tenants/:id/admins/:userId/resend-invitation` | SA | alta, activar/desactivar, reenviar |
| S2 · HU-27 | `POST /students` | IA, T | `CreateStudentRequest` → 201 `StudentDetail` (envía invitación) |
| S2 · HU-28 | `GET /students` | IA, T | `PageQuery & {grade?, status?, freshness?}` → `PageResult<StudentListItem>` (egresados al final) |
| S2 · HU-28 | `GET /students/:id` | IA, T | → `StudentDetail` |
| S2 · HU-29 | `PATCH /students/:id` | IA, T | `UpdateStudentAcademicRequest {gradeCode?, status?, groupName?, readyToGraduate?}` → `StudentDetail` |
| S2 · HU-14 | `POST /students/:id/resend-invitation` | IA, T | → 204 |
| S2 · HU-30 | `GET /me/student` | ST, T | → `StudentDetail` (propio) |
| S2 · HU-31 | `GET /consents/current-policy` · `POST /consents` · `GET /consents/me` | ST, T | `ConsentRequest {givenBy, guardian?}` → `ConsentStatus` |
| S2 · HU-36 | `GET /imports/template?format=xlsx|csv` | IA, T | → archivo |
| S2 · HU-37 | `POST /imports` (multipart `file`) | IA, T | → `ImportBatchSummary` (VALID o INVALID con errores) |
| S2 · HU-37 | `GET /imports` · `GET /imports/:id` · `GET /imports/:id/errors.csv` | IA, T | historial, detalle, reporte |
| S2 · HU-38 | `POST /imports/:id/confirm` | IA, T | → `ImportBatchSummary` (IMPORTED) |
| S3 · HU-32 | `GET /students/:id/history` | IA, T | → `PageResult<ChangeHistoryItem>` |
| S3 · HU-34 | `POST /students/graduate` | IA, T | `{studentIds: string[]}` → `{graduated: number}` |
| S3 · HU-35 | `PUT /me/student/occupation` | ST (egresado), T | `OccupationRequest` → `StudentDetail` |
| S3 · HU-43 | `POST/GET/PATCH /campaigns` (institucional) | IA, T | `CampaignInput` → `CampaignDetail` |
| S3 · HU-43 | `POST/GET/PATCH /district-campaigns` | SA | `DistrictCampaignInput` → `CampaignDetail` |
| S3 · HU-44 | `GET /me/campaigns` · `POST /me/campaigns/:origin/:id/enroll` · `PUT /me/campaigns/:origin/:id/data` | ST, T | tarjetas, inscripción, actualización |
| S3 · HU-46/47 | `GET /campaigns/:origin/:id/follow-up` · `GET …/follow-up.csv` · `POST …/remind` | IA (SA para distritales) | métricas y faltantes |
| S3 · HU-50 | `GET /notifications` · `GET /notifications/unread-count` · `POST /notifications/:id/read` | autenticado | |
| S3 · HU-16 | `GET /audit-logs` | SA | `PageQuery & {tenantId?, action?, from?, to?}` |
| S3 · HU-15 | `POST /auth/forgot-password` · `POST /auth/reset-password` · `POST /auth/change-password` | P / P / autenticado | respuesta idéntica exista o no el correo |
| S3 · HU-53 | `GET /indicators/school?from&to` | IA, T | → `SchoolIndicators` |
| S3 · HU-53 | `GET /indicators/district?from&to&localityId&campaignId` | SA | → `DistrictIndicators` |
| S3 · HU-53 | `POST /indicators/recalculate` | SA | → 202 |
| S4 · HU-57 | `GET /indicators/school.csv` · `GET /indicators/district.csv` | IA / SA | CSV con celdas escapadas |
| S4 · HU-17 | `POST /auth/mfa/setup` · `POST /auth/mfa/verify` · `POST /auth/login/mfa` | SA | TOTP |
| S4 · HU-21 | `POST /tenants/:id/contextual-access` · `DELETE /contextual-access` | SA | `{reason}` → `{expiresAt}` |

Límites de peticiones (HU-12): login 5/min por IP+correo; recuperación, activación, inscripción, importación y exportación con límites propios en `THROTTLE_*`.

---

## 7. Servicios internos (lo que un módulo le ofrece a otro)

| Servicio | Firma | Creado en | Lo usan |
|---|---|---|---|
| `AuditService` | `log(entry: { action: AuditAction; entityType?: string; entityId?: string; tenantId?: string \| null; metadata?: Record<string, unknown> }): Promise<void>` — toma actor, IP, `correlationId` y `accessMode` del `RequestContext`. Nunca guarda contraseñas, tokens ni datos personales en `metadata`. | S1 · HU-12 (mínimo) · S3 · HU-16 (completo) | auth, tenants, students, imports, campaigns |
| `AuditAction` | `'AUTH_LOGIN' \| 'AUTH_LOGIN_FAILED' \| 'AUTH_LOGOUT' \| 'AUTH_REFRESH_REUSE' \| 'TENANT_CREATED' \| 'TENANT_UPDATED' \| 'TENANT_DEACTIVATED' \| 'ADMIN_INVITED' \| 'STUDENT_CREATED' \| 'STUDENT_UPDATED' \| 'STUDENTS_GRADUATED' \| 'IMPORT_CONFIRMED' \| 'CONSENT_GIVEN' \| 'CROSS_TENANT_DENIED' \| 'CONTEXTUAL_ACCESS_OPENED' \| …` (se agregan en el PR que los usa) | S1 | |
| `MailService` | `send(message: { to: string; template: MailTemplate; data: Record<string, string> }): Promise<void>` — por defecto **encola**; el adaptador lo elige `MAIL_PROVIDER` (`console` \| `smtp` \| `brevo`). | S1 · HU-22 (interfaz + `console`) · S2 · HU-49 (smtp, brevo, cola, límite diario) | provisioning, students, imports, campaigns, alerts |
| `MailTemplate` | `'ADMIN_INVITATION' \| 'STUDENT_INVITATION' \| 'PASSWORD_RESET' \| 'CAMPAIGN_CONFIRMATION' \| 'CAMPAIGN_REMINDER' \| 'SECURITY_ALERT'` | S1/S2 | |
| `OneTimeTokenService` | `issue(userId, purpose, ttl): Promise<string>` (devuelve el token en claro una sola vez; invalida los anteriores del mismo propósito) · `consume(token, purpose): Promise<userId>` | S1 · HU-22 | activación, recuperación |
| `TenantMigrator` | `migrateSchema(schemaName): Promise<MigrationReport>` · `migrateAll(): Promise<MigrationReport[]>` | S1 · HU-08 | provisioning, runner CLI |
| `ProvisioningService` | `provision(tenantId): Promise<void>` idempotente; pasos: `createSchema → migrate → createGraduatesCampaign (vacío; se quita en S3 porque Graduados la crea la migración tenant) → inviteAdmin → markActive` | S1 · HU-22 | tenants |
| `CatalogService` | `getAll()` (cacheado en memoria) · `assertValid({documentTypeCode?, genderCode?, gradeCode?, localityId?, neighborhoodId?})` lanza 400 si un código no existe o el barrio no es de la localidad | S0 · HU-07 (Daniel; datos de Oscar) | students, imports, tenants |
| `StudentIdentityService` | `reserveDocument(tx, {documentNumber, …})` · `isDocumentTaken(documentNumber)` · `findTakenDocuments(numbers[])` | S2 · HU-27 | students, imports |
| `StudentHistoryService` | `recordChanges(tx, studentId, before, after, source)` usando la función pura `diffStudent(before, after): FieldChange[]` | S2 · HU-29 | students, campaigns, imports |
| `getFreshnessLight(lastUpdate: Date \| null, today: Date): 'GREEN' \| 'YELLOW' \| 'RED'` | función pura en `@nexoedu/shared` (≤90 verde, 91–180 amarillo, >180 o nunca rojo) | S2 · HU-33 | students, indicators, web |
| `QueueService` / colas BullMQ | colas `mail`, `imports`, `metrics`, `reminders`. Si Redis no está, la API arranca, avisa en el log y el correo se envía directo. | S2 · HU-04 · S3 · HU-39 | mail, imports, indicators |
| `NotificationsService` | `notify(userId, { type, title, body, link? })` · `notifyMany(userIds, …)` | S3 · HU-50 | campaigns, imports |
| `EligibilityService` | `listEligibleCampaigns(studentId)` (una sola consulta) · `countEligible(campaign)` · función pura `isEligible(student, criteria, today)` | S3 · HU-42 | campaigns, indicators |
| `tenantSql(schemaName)` | Helper en `src/tenant-platform/` que valida `^tenant_[0-9a-f]{12}$` y devuelve el identificador citado (`Prisma.raw`) para usar dentro de `$queryRaw` etiquetado. Única forma permitida de poner un schema en SQL crudo. | S1 · HU-19 | elegibilidad, métricas, seguimiento |
| `CampaignNotifier` | `onEnrollmentCompleted(enrollment)`: encola `CAMPAIGN_CONFIRMATION` | S3 · HU-45 | inscripción (HU-44) |
| `AlertService` | `recordSecurityEvent(type)`; envía correo cuando pasa el umbral | S3 · HU-74 | auth, tenant guard, filtro de errores |

Transacción todo o nada entre `public` y el schema del colegio (HU-27, HU-38): como son dos clientes Prisma, se usa **un solo cliente** para la transacción: el cliente del colegio con SQL calificado a `public` mediante `$executeRaw` con plantilla etiquetada para `users`, `tenant_memberships` y `student_profiles`, o la alternativa que fije el ADR 0008 (HU-38, S2). Hasta ese ADR, HU-27 usa compensación: crea en public, crea en tenant y, si falla lo segundo, borra lo primero dentro de un `try/catch`.

---

## 8. Front: contratos

- `lib/api/client.ts` [S1 · HU-60]: `apiFetch<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T>`. Antepone `/api`, agrega `Authorization: Bearer` desde la sesión, manda `credentials: 'same-origin'`; ante 401 intenta **una** vez `POST /api/auth/refresh` y repite; si falla, limpia la sesión y redirige a `/login`. Los errores se lanzan como `ApiError { status, code: ErrorCode, message, details, correlationId }`.
- `lib/api/errors.ts`: `toastApiError(error)` muestra `message` (ya viene en español) con `sonner`.
- `lib/auth/session.tsx` [S1 · HU-13]: `SessionProvider`, `useSession(): { user: SessionUser | null; status: 'loading' | 'authenticated' | 'anonymous'; login(); logout() }`.
- Datos con **TanStack Query**. Llaves: `['tenants', params]`, `['tenant', id]`, `['students', params]`, `['student', id]`, `['me']`, `['catalogs']`, `['imports']`, `['campaigns', params]`, `['notifications']`, `['indicators', scope, params]`.
- Formularios: `react-hook-form` + `zod`; los mensajes de error en español.
- Estilos: Tailwind v4 (`@tailwindcss/vite`) con tokens en `src/index.css` (`@theme`), componentes base de shadcn/ui en `components/ui/`. **Nunca** `dangerouslySetInnerHTML` ni `innerHTML`.
- Seguridad (HU-13): `vercel.json` (pruebas) y `nginx/default.conf.template` (Docker/Alcaldía) envían las **mismas** cabeceras: `Content-Security-Policy` sin `unsafe-inline` para scripts, `frame-ancestors 'none'`, `X-Content-Type-Options`, `Referrer-Policy`. El build de Vite no mete scripts en línea, así que no hace falta nonce.
- Rutas: React Router en modo datos (`createBrowserRouter` en `src/router.tsx`). Navegación con `<Link>`/`useNavigate`, parámetros con `useParams` (por ejemplo `/activate/:token`).
- Gráficas: Recharts [S4]. Mapa: Leaflet + react-leaflet con GeoJSON local [S4]. Las teselas públicas de OpenStreetMap exigen la atribución visible, no permiten descargas masivas ni uso offline y no tienen garantía de servicio ([política de uso](https://operations.osmfoundation.org/policies/tiles/)). Sirven para pruebas y la demo; antes de producción se revisa con la Alcaldía si usa sus propias teselas o un proveedor.

---

## 9. Variables de entorno (registro acumulado)

Toda variable nueva: se lee **solo** en `src/config/env.ts` (API) o, en la web, en `vite.config.ts`/plantilla de nginx (las del proxy) o `src/config/env.ts` (las `VITE_*`, que quedan públicas en el bundle), se documenta en el `.env.example` correspondiente, en `render.yaml` (si aplica) y en esta tabla, todo en el mismo PR.

| Variable | App | Desde | Ejemplo / valor por defecto | Nota |
|---|---|---|---|---|
| `PORT` | api | S0 | `3001` | |
| `NODE_ENV` | api (la web es estática y solo lo usa Vite al compilar) | S0 | `production` en Render y Alcaldía | |
| `DATABASE_URL` | api | S0 | pooler de transacciones (6543) en Supabase | En S2 (HU-73) usa el rol `nexoedu_runtime` |
| `DIRECT_URL` | api (CLI y provisioning) | S0 | pooler de sesión (5432) en Supabase | Lo usan las migraciones y, desde S1, `TenantMigrator`/provisioning dentro de la API (crear schemas). Rol `nexoedu_migrator` desde S2 (HU-73) |
| `CORS_ORIGINS` | api | S0 | `https://nexoedu-ashen.vercel.app` | Comodín `*` solo cubre `[a-z0-9-]` (HU-12) |
| `SWAGGER_ENABLED` | api | S0 | `true` en pruebas, `false` en producción | |
| `SWAGGER_USER`, `SWAGGER_PASSWORD` | api | S0 · HU-02 | — | Obligatorias si Swagger está encendido en `production` |
| `API_URL` | web | S0 | `http://localhost:3001` (local), `http://api:3001` (Docker) | Destino del proxy `/api` en Vite y nginx. No llega al navegador. En Vercel no existe: el destino está en `vercel.json` |
| `SEED_SUPERADMIN_EMAIL`, `SEED_SUPERADMIN_PASSWORD` | api (seed) | S1 · HU-10 | — | Solo para `db:seed`; nunca valores de ejemplo en producción |
| `JWT_ACCESS_SECRET` | api | S1 · HU-10 | ≥32 caracteres | La API no arranca si es corto o es el valor de ejemplo en `production` |
| `JWT_ISSUER`, `JWT_AUDIENCE` | api | S1 | `nexoedu-api`, `nexoedu-web` | |
| `JWT_ACCESS_TTL_SECONDS` | api | S1 | `900` | |
| `REFRESH_TOKEN_TTL_DAYS` | api | S1 | `7` | |
| `COOKIE_SECURE` | api | S1 | `true` (solo `false` en local http) | |
| `TRUST_PROXY` | api | S1 · HU-12 | `1` | Para leer la IP real detrás de Render, Vercel o Nginx |
| `THROTTLE_LOGIN_PER_MINUTE` etc. | api | S1 · HU-12 | `5` | |
| `TENANT_DB_POOL_MAX` | api | S1 · HU-19 | `2` | Conexiones por cliente de colegio |
| `TENANT_CLIENT_CACHE_SIZE` | api | S1 · HU-19 | `20` | |
| `WEB_BASE_URL` | api | S1 · HU-22 | `https://nexoedu-ashen.vercel.app` | Para armar enlaces de correo |
| `MAIL_PROVIDER` | api | S1 | `console` · `smtp` (S2) · `brevo` (S2) | |
| `MAIL_FROM` | api | S2 · HU-49 | `NexoEdu <no-reply@…>` | |
| `SMTP_HOST`, `SMTP_PORT` | api | S2 | `localhost`, `1025` (Mailpit) | |
| `BREVO_API_KEY` | api | S2 | — | Secreto |
| `MAIL_DAILY_LIMIT` | api | S2 | `300` | |
| `REDIS_URL` | api | S2 · HU-04 | `redis://localhost:6379` | Opcional: sin ella la API arranca y avisa |
| `IMPORT_MAX_ROWS`, `IMPORT_MAX_FILE_MB` | api | S2 · HU-37 | `5000`, `5` | |
| `ALERT_EMAIL_TO`, `ALERT_FAILED_LOGIN_THRESHOLD`, `ALERT_WINDOW_MINUTES` … | api | S3 · HU-74 | — | |
| `METRICS_CRON` | api | S3 · HU-53 | `0 5 * * *` (hora del servidor en UTC) | |
| `REMINDERS_CRON` | api | S4 · HU-51 | `0 13 * * 1` | |
| `LOG_LEVEL` | api | S4 · HU-67 | `info` | |
| `MFA_ISSUER` | api | S4 · HU-17 | `NexoEdu` | |
| `MFA_ENCRYPTION_KEY` | api | S4 · HU-17 | 32 bytes en base64 | Cifra los secretos TOTP en la BD |
| `ALLOW_DEMO_SEED` | api (seed) | S3 · HU-09 | `false` | `db:seed:demo` se niega en `production` salvo `true` |

---

## 10. Scripts `pnpm` (contrato para el CI, Render y la Alcaldía)

| Script | Dónde | Desde |
|---|---|---|
| `pnpm dev` / `build` / `lint` / `typecheck` / `test` | raíz (`pnpm -r`, en orden de dependencias) | S0 |
| `pnpm format` / `format:check` | raíz (Prettier; `format:check` corre en el CI) | S0 · HU-03 |
| `pnpm --filter api test:e2e` | api | S1 · HU-20 |
| `pnpm --filter api db:generate` | api (ambos clientes) | S0/S1 |
| `pnpm --filter api db:migrate:core` | api | S0 · HU-06 (reemplaza a `db:migrate:deploy`) |
| `pnpm --filter api db:migrate:tenant:dev` | api | S1 · HU-08 |
| `pnpm --filter api db:migrate:tenants` | api | S1 · HU-08 |
| `pnpm --filter api db:seed` | api | S0 · HU-07 |
| `pnpm --filter api db:seed:demo` | api | S3 · HU-09 |
| `pnpm --filter api metrics:run` | api | S3 · HU-53 |

---

## 11. ADR reservados (para no chocar números)

| Nº | Tema | Historia | Responsable | Sprint |
|---|---|---|---|---|
| 0005 | Modelo de datos Core y tenant (ERD) | HU-05 | Jorge | S0 |
| 0006 | Estrategia de Prisma para schemas por colegio | HU-70 | Jorge | S0 |
| 0007 | Campañas distritales e institucionales | HU-41 | Habith | S2 |
| 0008 | Transacción de la carga masiva entre public y tenant | HU-38 | Daniel | S2 |
| 0009 | Roles de base de datos con mínimo privilegio | HU-73 | Jorge/Habith | S2 |
| 0010 | Despliegue en los servidores de la Alcaldía | HU-66/75 | Daniel | S4 |
| 0011 | Frontend en React + Vite (SPA) en lugar de Next.js | — | Habith | S0 (ya escrita) |

---

## 12. Despliegue: los dos entornos con el mismo artefacto

| Pieza | Pruebas (hoy) | Alcaldía (anticipado) |
|---|---|---|
| Web | Vercel (rama `develop`), build estático + `vercel.json` (rewrite `/api` → Render) | Contenedor `apps/web/Dockerfile` (nginx con el build y proxy `/api` → `API_URL`) detrás del proxy inverso |
| API | Render, contenedor `apps/api/Dockerfile` | El mismo contenedor |
| Proxy inverso | Lo hace Vercel (`vercel.json`) | Nginx: TLS, HSTS, `/` y `/api/` → `web:3000` (el nginx de la web reenvía `/api` a la API) |
| BD | Supabase (solo Postgres) | PostgreSQL 17 estándar, red interna de Docker |
| Redis | Render Key Value (S2, aprobado el 9 dic) | Contenedor `redis` interno |
| Correo | Brevo por HTTP | Brevo o el SMTP de la Alcaldía (solo cambia `MAIL_PROVIDER`) |
| Migraciones | GitHub Actions: core → seed → tenants → Deploy Hook | Runbook: `docker compose run --rm migrate` (mismas etapas) |
| Secretos | Render, Vercel y environment `pruebas` de GitHub | Archivo `.env` con permisos 600 o Docker secrets |

Todo PR que agregue infraestructura (Redis, cron, colas, archivos) debe funcionar en `docker compose up` **y** describir en su PR cómo se configura en Render.
