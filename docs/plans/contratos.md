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
| Nombres de personas y colegios | [S5 · HU-80] La API los arregla antes de guardar (`common/utils/format-name.ts`): quita espacios de más y pone en mayúscula inicial las palabras escritas todas en mayúscula o todas en minúscula (`JUAN PÉREZ` → `Juan Pérez`); una palabra mezclada (`McDonald`) se respeta. `de, del, la, las, los, y` quedan en minúscula si no abren el nombre. En colegios, las siglas (`IED`, `INEM`, `I.E.D.`) y los números romanos van en mayúscula. Personas: letras, espacios, apóstrofos y guiones. Colegios: además números y puntos. Si no cumple: 400 `VALIDATION_FAILED` en el campo, o `INVALID_FORMAT` en la fila de la carga masiva. Los datos ya guardados no se reescriben. |
| "Institución" en lo que ve la persona | [S5 · HU-105] Todo texto del sistema que ve alguien (pantallas, menú, mensajes de error, notificaciones, correos, Swagger y Excel) dice **institución**, nunca "colegio", y concuerda en femenino ("la institución está activa"). Los **nombres propios** no se tocan ("Colegio San José" se muestra tal cual). Los identificadores del código, las rutas (`/schools`, `/school`) y esta documentación interna pueden seguir diciendo colegio. Excepción: el texto base de la política (§3.3.1) queda como está mientras Habith no decida publicar una versión nueva. |
| SQL | PostgreSQL estándar (17 en local). Prohibido: extensiones no incluidas en Postgres, funciones o APIs de Supabase (Auth, Storage, RLS de Supabase, Data API), `$queryRawUnsafe`. Permitido: `plpgsql` para triggers, `gen_random_uuid()`, arreglos, `jsonb`. |
| Paquetes | `pnpm` (workspaces), sin Turborepo: los scripts de la raíz usan `pnpm -r`. Node 24. Nunca `npm install` ni `yarn`. |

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
│   │   └── utils/ (csv-escape.ts, xlsx-sheet.ts, pagination.ts …)
│   ├── core/                         # todo lo que vive en public
│   │   ├── prisma/core-prisma.service.ts   [S0 · HU-06]
│   │   ├── catalogs/                 [S0/S1]
│   │   ├── auth/                     [S1 · HU-10]
│   │   ├── users/                    [S1]
│   │   ├── tenants/                  # colegios (superadmin) [S1 · HU-22/23]
│   │   ├── audit/                    [S1 mínimo · S3 HU-16]
│   │   ├── contextual-access/        # acceso contextual del superadmin [S4 · HU-21]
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
│   │   ├── exit-requests/            # traslados y retiros: "Mis trámites" y respuesta del colegio [S4 · ADR 0017]
│   │   └── indicators/               [S3 · HU-53]
│   └── infrastructure/
│       ├── mail/                     [S1 interfaz · S2 HU-49]
│       ├── queue/                    [S2 · HU-04]
│       ├── alerts/                   [S3 · HU-74]
│       ├── storage/                  # StorageService: adaptadores s3 y local [S3 · HU-76, ADR 0012/0016]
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
    ├── pages/admin/imports/          # ImportsPage (/admin/imports, historial) · ImportNewPage (/admin/imports/new, pasos 1 y 2) · ImportDetailPage (/admin/imports/:id, revisión, confirmación y resultado) [S2 · HU-40]
    ├── pages/admin/exit-requests/ExitRequestsPage.tsx [S4 · ADR 0017]
    ├── pages/admin/ConsentPolicyPage.tsx [S2 · HU-31F]
    ├── pages/admin/campaigns/…       [S3]
    ├── pages/admin/DashboardPage.tsx [S4 · HU-54]
    ├── pages/student/ProfilePage.tsx [S2 · HU-30]
    ├── pages/student/CampaignsPage.tsx [S3 · HU-44]
    ├── pages/student/MyRequestsPage.tsx [S4 · ADR 0017] ("Mis trámites", ruta /student/requests)
    ├── pages/student/ConsentPage.tsx [S2 · HU-31F] (ruta /consent)
    ├── pages/DesignSystemPage.tsx    # vitrina de componentes, ruta /design-system [S0 · HU-58]
    ├── components/ui/                # componentes base (shadcn/ui adaptados) [S0]
    ├── components/layout/            # nav-items [S1 · HU-59]; AppShell, AppSidebar, MobileSidebar, AppHeader, SidebarContent [S2 · HU-78]; AccountMenu (tarjeta, popover e isla de la cuenta), PageHeader (banda de título) [S2 · HU-40]; campana [S3]
    ├── features/<dominio>/           # api.ts (hooks TanStack Query), componentes del dominio (features/imports/ [S2 · HU-40])
    ├── lib/api/client.ts             # apiFetch [S1 · HU-60] · apiDownload [S2 · HU-40]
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
├── tenants.ts          # TenantStatus, TenantSummary, TenantDetail, CreateTenantRequest, UpdateTenantRequest [S1] · CreateTenantAdminRequest, UpdateTenantAdminStatusRequest [S2 · HU-24] · CONTEXTUAL_ACCESS_*, OpenContextualAccessRequest, ContextualAccessSession [S4 · HU-21]
├── students.ts         # StudentStatus, Student*                [S2]
├── freshness.ts        # FreshnessLight, getFreshnessLight()    [S2 · HU-33]
├── consents.ts         # ConsentRequest, ConsentStatus, CurrentConsentPolicy, UpdateConsentPolicyRequest, CONSENT_POLICY_MAX_LENGTH [S2]
├── imports.ts          # IMPORT_COLUMNS, ImportRowError, ImportBatch* [S2]
├── audit.ts            # AuditAction, AccessMode, AuditLogItem, ListAuditLogsQuery [S3 · HU-16]
├── campaigns.ts        # Campaign*, EligibilityCriteria        [S3]
├── notifications.ts    # NotificationType, NotificationItem, UnreadCountResponse, NotificationListQuery, NOTIFICATION_*_MAX_LENGTH [S3 · HU-50]
├── exit-requests.ts    # ExitRequest*, EXIT_REQUEST_TEXT_MAX_LENGTH, WithdrawStudentRequest [S4 · ADR 0017]
└── indicators.ts       # MetricKey, SchoolIndicators, DistrictIndicators, MaskedCount, RecalculateIndicatorsResponse [S3 · HU-53]
```

Regla: el DTO de la API **implementa** el tipo compartido (`class CreateStudentDto implements CreateStudentRequest`) y el esquema zod del front se tipa con él (`z.ZodType<CreateStudentRequest>`). Así, si el contrato cambia, ambos lados dejan de compilar.

Para los tipos de tenants en `@nexoedu/shared/tenants.ts`: `CreateTenantRequest` no incluye `localityId` y requiere `neighborhoodId`; `UpdateTenantRequest` tampoco incluye `localityId` y acepta `neighborhoodId` opcional. `TenantSummary` y `TenantDetail` incluyen `locality: { id, name }`, calculada desde el barrio mediante `neighborhoods.locality_id`; la localidad se devuelve para presentación, pero no se envía al crear o actualizar un colegio.

`TenantDetail` (respuesta de `GET /tenants/:id`) extiende `TenantSummary` con `admins: { id, email, status: UserStatus }[]`, `studentCount: number`, `schemaVersion: string | null` (nombre de la última migración tenant aplicada; `null` si aún no tiene) y `provisioningError: string | null` (mensaje corto y sin detalles internos de por qué falló la preparación; solo con estado `ERROR`). Desde el 16 dic (HU-24F) también trae `neighborhood: { id, name }`, el barrio del colegio, para la fila "Barrio" de "Datos del colegio". Desde HU-108 (31 dic) también trae `principalName: string | null`, el nombre del rector o rectora. Desde HU-25 (21 dic) también trae `address`, `phone`, `email` y `website` (`string | null`). Desde HU-86 (28 dic) `TenantSummary` (y por herencia `TenantDetail`) trae `logoUrl: string | null`, URL firmada del logo que subió el colegio con `PUT /school/logo`; `null` sin logo.

Desde S2 · HU-24, `admins` lista a todos los admins del colegio, **incluidos los desactivados** (`status: DISABLED`), para que el superadmin pueda reactivarlos. Un admin aparece una sola vez aunque se haya desactivado y reactivado varias veces.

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
| `AccessMode` | `NORMAL`, `CONTEXTUAL_ACCESS` | public (audit); espejado en `@nexoedu/shared/audit.ts` |
| `StudentStatus` | `ACTIVE`, `ALUMNI`, `INACTIVE` | tenant y public (criterios distritales) |
| `ChangeSource` | `ADMIN_EDIT`, `STUDENT_PROFILE`, `STUDENT_CAMPAIGN`, `IMPORT` | tenant |
| `ConsentGivenBy` | `STUDENT`, `GUARDIAN` | tenant |
| `ImportStatus` | `VALIDATING`, `INVALID`, `VALID`, `IMPORTING`, `IMPORTED`, `FAILED` | tenant |
| `ImportRowAction` | `CREATE`, `UPDATE` | tenant |
| `ImportFailureReason` | `CONFLICT`, `WORKER_ERROR` | tenant |
| `ImportInvitationStatus` | `PENDING`, `SENT` (la aceptó el proveedor de correo, no quiere decir entregada), `FAILED`, `SKIPPED` (la cuenta ya no estaba pendiente) | tenant |
| `CampaignOrigin` | `DISTRICT`, `INSTITUTIONAL` | public y tenant |
| `CampaignStatus` | `DRAFT`, `ACTIVE`, `CLOSED` (se calcula también por fechas) | public y tenant |
| `CampaignScope` | `ALL`, `LOCALITIES`, `TENANTS` | public |
| `CampaignCategory` | `DATA_UPDATE` (actualización de datos), `HEALTH` (salud), `EDUCATION` (becas y educación), `EMPLOYMENT` (empleo), `CULTURE_SPORTS` (cultura y deporte), `OTHER` | public y tenant |
| `EnrollmentStatus` | `ENROLLED`, `UPDATED` | tenant |
| `ExitRequestKind` | `TRANSFER` (se va a otro colegio), `WITHDRAWAL` (se retira) | tenant |
| `ExitRequestedBy` | `STUDENT`, `ADMIN` (el colegio lo retiró directamente) | tenant |
| `ExitRequestStatus` | `PENDING`, `ACCEPTED`, `REJECTED`, `CANCELLED` | tenant |
| `OccupationStatus` | `STUDYING`, `WORKING`, `BOTH`, `NEITHER` | tenant |

> Decisión: los **estados son enums** (el código depende de ellos), no catálogos. Los catálogos son datos de referencia (grados, tipos de documento, géneros, localidades, barrios). El grado `0` (Transición) queda pendiente de decisión del equipo.

### 3.2 Schema `public` (Core)

**[S0 · HU-06]** — se crean en la primera migración Core:

**Política general de claves foráneas:** todas las FK usan `ON DELETE RESTRICT` y `ON UPDATE RESTRICT`, excepto `refresh_tokens.replaced_by_id`, que usa `ON DELETE SET NULL` y `ON UPDATE RESTRICT` para permitir limpiar tokens vencidos sin borrar otros registros. No se permite `CASCADE`; cualquier otra excepción requiere justificación y aprobación explícita en un ADR. Las entidades referenciadas se desactivan o conservan; las eliminaciones excepcionales requieren procesos explícitos.

**Retención de datos (Habith, 13 dic 2026):** los datos se conservan siempre, por trazabilidad. No hay borrado por tiempo ni purga automática de estudiantes, egresados, colegios, historial, consentimientos ni auditoría; lo que deja de usarse queda `INACTIVE`. **Única excepción (ADR 0019, HU-114):** el archivo que un estudiante devuelve en una campaña se borra 90 días después de que termina; queda quién lo revisó y cuándo.

| Tabla | Columnas clave | Restricciones |
|---|---|---|
| `users` | `id`, `email`, `password_hash` (null hasta activar), `status` UserStatus, `is_super_admin` bool, `password_changed_at`, `last_login_at`, `mfa_secret` text null (S4 · HU-17, cifrado con AES-256-GCM y `MFA_ENCRYPTION_KEY`), `mfa_enabled_at` timestamptz null (S4 · HU-17: null = sin MFA o configurado sin verificar; con fecha = activo), `mfa_last_used_step` integer null (S4 · HU-17: último intervalo TOTP aceptado, para que un código no sirva dos veces), `created_at`, `updated_at` | `UNIQUE(email)` |
| `tenants` | `id`, `name`, `dane_code`, `slug`, `schema_name`, `address`, `phone`, `email`, `website`, `principal_name` text null (S5 · HU-108: nombre del rector o rectora, opcional), `latitude`, `longitude`, `neighborhood_id` (NOT NULL), `status` TenantStatus, `schema_version` (nombre de la última migración tenant), `provisioning_error` text null, `logo_key` text null (S4 · HU-26: clave del logo en el almacenamiento, nunca la URL), `created_at`, `updated_at` | `UNIQUE(dane_code)`, `UNIQUE(slug)`, `UNIQUE(schema_name)`, FK `neighborhood_id → neighborhoods.id` (NOT NULL, RESTRICT), `CHECK (schema_name ~ '^tenant_[0-9a-f]{12}$')` |
| `tenant_memberships` | `id`, `user_id`, `tenant_id`, `role` MembershipRole, `status` MembershipStatus, `started_at`, `ended_at` null, `end_reason` null (`TRANSFER`, `WITHDRAWN`, `DEACTIVATED`), `created_at`, `updated_at` | Índice único **parcial** `UNIQUE (user_id) WHERE status = 'ACTIVE'` → **una sola membresía activa por usuario**; las anteriores quedan como historial (ver §3.2.1) |
| `student_profiles` | `id`, `document_type_code`, `document_number`, `tenant_id`, `user_id`, `student_id` (id en el schema del colegio), `created_at` | `UNIQUE(document_number)`, `UNIQUE(user_id)`, FK `document_type_code → document_types.code`, FK `tenant_id → tenants.id`, FK `user_id → users.id`; `student_id` es referencia lógica al schema tenant — es el **registro global de documentos** |
| `refresh_tokens` | `id`, `user_id`, `session_id` (familia), `token_hash` char(64), `expires_at`, `revoked_at`, `replaced_by_id` nullable (FK autorreferenciada), `ip`, `user_agent`, `created_at` | `UNIQUE(token_hash)`, `UNIQUE(replaced_by_id)` (admite múltiples NULL), FK `replaced_by_id → refresh_tokens.id` (`ON DELETE SET NULL`, `ON UPDATE RESTRICT`), índices `(user_id)`, `(session_id)` |
| `one_time_tokens` | `id`, `user_id`, `purpose` OneTimeTokenPurpose, `token_hash` char(64), `expires_at`, `used_at`, `created_at` | `UNIQUE(token_hash)` |
| `audit_logs` | `id`, `actor_user_id` null, `actor_role`, `tenant_id` null, `action` varchar(64), `entity_type`, `entity_id`, `access_mode` AccessMode, `ip`, `correlation_id`, `metadata` jsonb, `created_at` | índice `(tenant_id, created_at)`. **Solo INSERT** (permisos en S2 · HU-73; trigger que rechaza `UPDATE`, `DELETE` y `TRUNCATE` en S3 · HU-16) |
| `tenant_migration_runs` | `id`, `tenant_id`, `migration_name`, `status` (`APPLIED`/`FAILED`/`SKIPPED`), `error`, `started_at`, `finished_at` | índice `(tenant_id)` |
| `document_types` | `code` PK (`TI`, `CC`, `RC`, `CE`, `PPT`, `PA`, `NUIP`), `name`, `is_active` bool | catálogo |
| `genders` | `code` PK, `name`, `is_active` bool | catálogo |
| `grades` | `code` PK (`"0"`…`"11"`), `name`, `sort_order`, `is_active` bool | catálogo |
| `localities` | `id` smallint PK, `code`, `name`, `is_active` bool | catálogo (5 localidades de Barranquilla) |
| `neighborhoods` | `id` smallint PK, `locality_id`, `name`, `code`, `is_active` bool | catálogo (187 barrios), `UNIQUE(locality_id, name)` |

#### 3.2.1 Membresías: un colegio activo a la vez (decidido por Habith, 9 dic)

- Se conserva la tabla `tenant_memberships` del PDF **con historial**, pero un usuario solo puede tener **una membresía `ACTIVE` a la vez**. Lo garantiza la base con un índice único parcial (Prisma no lo genera: se agrega a mano en el SQL de la migración, con un comentario que explique por qué). Es PostgreSQL estándar.
- **Diferencia con el PDF:** el PDF permite varias membresías activas y un selector de colegio en el login. En NexoEdu v2 no hay selector: el colegio sale de la única membresía activa. Se registra en el ADR 0005.
- **Traslado o retiro de un estudiante (ADR 0017):** son dos pasos, cada uno en su propia transacción y en su colegio. El superadmin no interviene; solo lo ve en la auditoría.
  1. **El colegio anterior lo retira**, al aceptar su petición o directamente desde la ficha: cierra la membresía (`status=DISABLED`, `ended_at=now()`, `end_reason` `TRANSFER` o `WITHDRAWN`), revoca sus sesiones y enlaces, y deja su registro `INACTIVE` con `withdrawn_at`. Sus datos se conservan.
  2. **El colegio nuevo lo matricula** con su documento, a mano o por carga masiva: abre otra membresía `ACTIVE` para el **mismo usuario** y `student_profiles` pasa a apuntar al colegio nuevo.
  - Retirado = `students.withdrawn_at` con valor. Un `INACTIVE` sin `withdrawn_at` conserva su membresía y no lo puede matricular otro colegio.
- Las consultas de login y del `TenantGuard` buscan siempre la membresía con `status = 'ACTIVE'`.

**[S3]** `district_campaigns` (con `category` CampaignCategory por defecto `DATA_UPDATE`, HU-106, `image_key` null, HU-76, `stages` jsonb, HU-113, y `last_reminder_at` timestamptz null, HU-46), `notifications` (HU-50: `id`, `user_id`, `tenant_id` null, `type` `NotificationType`, `title`, `body`, `link` null, `read_at` null, `created_at`; índice `(user_id, read_at)`; `link` solo guarda rutas internas que empiezan por `/`), `district_metrics_daily`, `school_metrics_daily`, `school_metrics_watermarks` (HU-53, ver §3.5) · **[S4]** `tenant_access_sessions` (acceso contextual, HU-21: `id`, `super_admin_id`, `tenant_id`, `reason`, `expires_at`, `closed_at` null, `created_at`; índice único parcial por `super_admin_id` `WHERE closed_at IS NULL`, así hay una sola sesión abierta por superadmin; sin FK a schemas tenant).

### 3.3 Schema `tenant_<hex>` (uno por colegio, misma estructura)

| Tabla | Sprint | Columnas clave |
|---|---|---|
| `students` | S1 · HU-08 (tabla) / S2 (uso) | `id`, `user_id` (uuid de public.users, sin FK), `document_type_code`, `document_number`, `first_names`, `last_names`, `birth_date` date, `gender_code`, `email`, `phone`, `address`, `locality_id`, `neighborhood_id`, `grade_code`, `group_name` null, `status` StudentStatus, `ready_to_graduate` bool, `graduated_at` null, `withdrawn_at` null (S4 · ADR 0017: cuándo lo retiró el colegio), `occupation_status` null, `study_place` null, `study_since` null (date), `work_place` null, `work_since` null (date), `data_updated_at` (última actualización de datos, alimenta el semáforo), `created_at`, `updated_at`. `UNIQUE(document_number)`, `UNIQUE(user_id)`. **Opcionales (null) desde HU-08:** `phone` y `address` (si el colegio no los tiene, el estudiante los completa en las campañas), `group_name`, `graduated_at`, `occupation_*`, `study_*`, `work_*` y `data_updated_at` (null = nunca actualizado → rojo); los demás son obligatorios. `locality_id` y `neighborhood_id` son **NOT NULL** porque las métricas por localidad y barrio dependen de ellos (decidido por Habith en la revisión del #59). `status` por defecto `ACTIVE`, `ready_to_graduate` por defecto `false` |
| `data_change_history` | S2 · HU-29/32 | `id`, `student_id`, `field`, `old_value` text, `new_value` text, `changed_by_user_id` (sin FK, null si lo hace el sistema), `source` ChangeSource, `changed_at`; índice `(student_id, changed_at)` |
| `student_contacts` | Fuera de alcance (ver `docs/context/DEBT.md`) | **No se crea en S2.** Ninguna tarea ni historia la usa: los datos del acudiente que exige la Ley 1581 van en `consent_records`. Diseño reservado por si se retoma: `id`, `student_id`, `full_name`, `relationship` (parentesco), `phone`, `email` nullable, `is_legal_guardian` bool, `created_at`, `updated_at`; relación 1:N con `students`; sin documento ni credenciales. |
| `consent_policies` | S2 · HU-31 | `version` PK varchar, `content` text, `published_at`, `published_by_user_id` null (uuid de public.users, sin FK; null en la versión base), `is_current` bool. **Cada colegio tiene su propia política** (decidido por Habith, 15 dic): la responsabilidad del tratamiento de datos es de la institución. La migración tenant crea la versión base `base-2026-12` con el texto base de §3.3.1 (`INSERT … ON CONFLICT DO NOTHING`, como Graduados). Cada vez que el admin guarda un texto se crea una versión nueva y la anterior queda con `is_current=false`; nada se borra. Índice único parcial `WHERE is_current` |
| `consent_records` | S2 · HU-31 | `id`, `student_id`, `user_id`, `policy_version`, `given_by` ConsentGivenBy, `guardian_full_name`, `guardian_document_type`, `guardian_document_number`, `guardian_relationship`, `ip`, `user_agent`, `accepted_at`. **Solo INSERT**. Consentimiento obligatorio para usar el sistema, no para crear ni importar estudiantes (ADR 0004). |
| `import_batches` | S2 · HU-37 | `id`, `file_name`, `file_sha256`, `status` ImportStatus, `total_rows`, `error_count`, `new_count`, `update_count`, `imported_count`, `uploaded_by_user_id`, `created_at`, `finished_at`. **S3 · HU-39 agrega** `progress` smallint 0–100 (los lotes anteriores quedan en 100), `file_data` bytea null (el archivo mientras se valida en la cola; se borra cuando el lote queda `VALID` o `INVALID`, y se conserva si la validación falla con `WORKER_ERROR` para poder reintentarla; sin Redis no se guarda), `failure_reason` ImportFailureReason null y `unchanged_count` int null. Los conteos de invitaciones salen de `import_invitations`; `invitations_sent`/`invitations_sent_at` (S2, PR #170) se dejan de escribir desde HU-39 y solo se leen en los lotes anteriores, que no tienen filas en esa tabla |
| `import_errors` | S2 · HU-37 | `id`, `batch_id`, `row_number`, `column`, `code`, `message`. Decidido por Habith (15 dic): `message` va en español y **sin datos personales** (ni el documento ni el correo de la fila), porque esta tabla nunca se borra y son datos de menores (Ley 1581); con `row_number` y `column` el admin encuentra el dato en su archivo |
| `import_invitations` | S3 · HU-39 (decidido por Habith, 21 dic) | `id`, `batch_id` (FK a `import_batches`, `ON DELETE RESTRICT`), `user_id` (de `public.users`, sin FK porque está en otro schema), `status` ImportInvitationStatus, `attempts` int, `sent_at` null, `created_at`, `updated_at`. `UNIQUE(batch_id, user_id)`: una sola fila por lote y usuario. Solo ids, sin datos personales. La crea el confirm (una `PENDING` por estudiante creado) y la actualizan los hooks del correo. **Recuperación si se pierde un trabajo de Redis:** la fila queda `PENDING` y `POST /imports/:id/invitations/retry` la vuelve a encolar: las `PENDING` huérfanas solo si su trabajo ya no está en la cola y ninguna invitación del lote cambió en los últimos 5 minutos (así no se toma un lote que todavía se está enviando) |
| `import_rows` | S2 · HU-37 | `id`, `batch_id`, `row_number`, `action` ImportRowAction (`CREATE` o `UPDATE`, ADR 0014), `data` jsonb (fila normalizada y válida, se borra al importar) |
| `campaigns` | S3 · HU-43 | `id`, `title`, `description`, `category` CampaignCategory (S5 · HU-106, por defecto `DATA_UPDATE`), `starts_at`, `ends_at` (null **solo** en la campaña del sistema: Graduados no tiene fecha de cierre y no cuenta para el tope de §3.4; en las demás es obligatorio), `status`, `is_system_campaign` bool (Graduados), `system_key` null (`GRADUATES`), criterios (ver 3.4), `fields_to_update` text[], `email_message`, `image_key` null (S3 · HU-76: clave en el almacenamiento, nunca la URL), `stages` jsonb (S5 · HU-113: etapas en orden, `[]` si no usa; ver §3.4), `document` jsonb null (S5 · HU-114: `{name, instructions, mustReturn, dueDate, fileKey}`; ver §3.4), `created_by_user_id` (null **solo** en la campaña del sistema, que la crea la migración y no una persona), `last_reminder_at` timestamptz null (S3 · HU-46: último recordatorio, para el límite de uno cada 24 h), `created_at`, `updated_at` |
| `campaign_enrollments` | S3 · HU-44 | `id`, `student_id`, `campaign_origin` CampaignOrigin, `campaign_id`, `status` EnrollmentStatus, `enrolled_at`, `updated_at`. `UNIQUE(student_id, campaign_origin, campaign_id)` |
| `campaign_document_submissions` | S5 · HU-114 | `id`, `campaign_id`, `student_id` (las dos con FK `RESTRICT`), `file_key` null (null cuando el archivo ya se borró, ADR 0019), `status` CampaignDocumentStatus (`IN_REVIEW`, `APPROVED`, `RETURNED`), `return_reason` null, `submitted_at`, `reviewed_at` null, `reviewed_by_user_id` null (sin FK: vive en `public`). `UNIQUE(campaign_id, student_id)` |

| `exit_requests` | S4 · ADR 0017 | `id`, `student_id` (FK, `RESTRICT`), `kind` ExitRequestKind, `requested_by` ExitRequestedBy, `status` ExitRequestStatus, `reason` (máx. 500), `guardian_full_name`, `guardian_document_type`, `guardian_document_number`, `guardian_relationship` (null si es mayor de edad), `decision_note` null (respuesta del colegio al rechazar), `closed_by_user_id` null (uuid de public.users, sin FK), `closed_at` null, `created_at`. Índice único **parcial** `UNIQUE (student_id) WHERE status = 'PENDING'`: una sola petición abierta a la vez. El retiro directo se guarda como una fila `ADMIN` ya `ACCEPTED` |

Sin tablas de autenticación en los tenants. El vínculo con `public.users` es por UUID, validado en el servicio (no hay FK entre schemas).

#### 3.3.1 Política de datos: la publica cada colegio (decidido por Habith, 15 dic)

- **No hay una política global.** Cada colegio es responsable del tratamiento de los datos de sus estudiantes, así que su admin publica la política con `PUT /consents/policy` desde `/admin/consent-policy` (HU-31F). Nadie del equipo redacta la política de un colegio.
- **Texto base:** para que un colegio recién creado no deje a sus estudiantes bloqueados, la migración tenant de HU-31 crea la versión `base-2026-12` con el texto de abajo. Es un texto genérico y corto, escrito por el equipo, que dice que el colegio todavía no lo ha revisado. Daniel lo copia tal cual en la migración; si hay que cambiarlo, se cambia aquí primero y se avisa a José.
- El estudiante (o su acudiente) puede aceptar el texto base. Cuando el colegio publica su versión, todos sus estudiantes tienen que aceptar otra vez (`mustConsent=true`).
- Antes de producción, el texto base y el flujo del acudiente se revisan con el área jurídica de la Alcaldía (ADR 0004).

```text
Política de tratamiento de datos personales (texto base, pendiente de revisión del colegio)

El colegio es el responsable del tratamiento de los datos personales de sus estudiantes, de acuerdo con la Ley 1581 de 2012 y sus normas reglamentarias.

Usamos tus datos de identificación, contacto, residencia y trayectoria escolar para mantener actualizado tu registro, invitarte a las campañas del colegio y de la Secretaría de Educación de Barranquilla y producir estadísticas. La Secretaría solo recibe cifras agregadas, nunca datos de una persona en particular.

Si eres menor de edad, la autorización la da tu madre, padre o acudiente.

Tienes derecho a conocer, actualizar y rectificar tus datos, pedir prueba de esta autorización, saber cómo se usan, revocarla o pedir que se supriman cuando no haya un deber legal de conservarlos, y presentar quejas ante la Superintendencia de Industria y Comercio. Para ejercerlos, comunícate con la secretaría del colegio.

Este es un texto base. El colegio publicará su propia política y te pediremos aceptarla de nuevo.
```

### 3.4 Criterios de elegibilidad de campañas (mismo formato en `public.district_campaigns` y `tenant.campaigns`) [S2 · HU-41 decide, S3 implementa]

Columnas (todas opcionales; vacío = no filtra): `criteria_grades` text[], `criteria_statuses` StudentStatus[], `criteria_gender_codes` text[] (S5 · HU-104: códigos de `public.genders`; la API rechaza con 400 `VALIDATION_FAILED` uno que no exista), `criteria_locality_ids` smallint[], `criteria_neighborhood_ids` smallint[], `criteria_min_age` smallint, `criteria_max_age` smallint, `criteria_ready_to_graduate` bool. Distritales además: `scope` (`ALL`, `LOCALITIES`, `TENANTS`), `scope_locality_ids` smallint[], `scope_tenant_ids` uuid[].

Tipo compartido: `EligibilityCriteria` en `@nexoedu/shared/campaigns.ts`.

**Tipo de campaña [S5 · HU-106]:** `category` no filtra a quién le llega; solo sirve para mostrar y ordenar. Es opcional al crear (queda `DATA_UPDATE`), se puede cambiar en cualquier momento, también después del inicio, y en Graduados está protegido (409 `SYSTEM_CAMPAIGN_LOCKED`). `CampaignDetail`, `MyCampaignCard` y `SchoolDistrictCampaign` siempre lo traen. Las listas `GET /campaigns`, `GET /district-campaigns` y `GET /school/district-campaigns` aceptan `category` (`CampaignListQuery`).

**Etapas de la campaña [S5 · HU-113] (Habith, 1 ene):** son opcionales y cuentan en qué va la campaña, iguales para todos los inscritos. NexoEdu informa; no evalúa ni escoge a nadie, y no se conecta con otras plataformas (si algo sigue en otra página, la etapa lleva el enlace).
- Entre 2 y 6. La primera siempre es "Inscripciones" y la última "Cierre"; las del medio las nombra quien lanza la campaña. Graduados no las usa.
- Se guardan en la columna `stages` como lista JSON de `{name, message, link, estimatedEndDate, startedAt}`, porque siempre se leen completas con su campaña. La etapa en curso es la última con `startedAt` (`currentStageIndex`). La primera toma sus fechas de `starts_at` y `ends_at`.
- Se avanza a mano, también con la campaña cerrada, y no se puede volver atrás. Desde el inicio, las etapas que ya empezaron no se quitan ni se renombran, pero sí se corrige su mensaje, enlace y fecha con `PATCH`.
- Ningún texto de una distrital puede dar a entender que NexoEdu recibió o aprobó documentos de alguien: no lo sabe.

**Documento de la campaña [S5 · HU-114] (Habith, 1 ene):** la institución puede dejar **un** PDF en una campaña suya (una autorización, un reglamento, lo que necesite). Es solo entre la institución y sus estudiantes: las distritales no tienen documento, Graduados tampoco (409 `SYSTEM_CAMPAIGN_LOCKED`), y el superadmin no entra a estas rutas ni en modo soporte.
- Con `mustReturn` el estudiante lo devuelve lleno o firmado, en PDF o foto; sin él, solo lo descarga. Máximo `CAMPAIGN_DOCUMENT_MAX_MB` (5 MB).
- Sin enviar es "Pendiente" (`status` nulo). Al subirlo queda `IN_REVIEW`, y el admin lo pasa a `APPROVED` o `RETURNED` con motivo. Uno aprobado todavía se puede devolver.
- El estudiante solo puede subir si no lo ha enviado o se lo devolvieron. La primera vez, hasta `dueDate` inclusive (fecha de Bogotá) o, sin fecha, mientras la campaña esté abierta. Si se lo devolvieron puede subirlo aunque haya pasado la fecha.
- Si ya hay envíos no se cambia el archivo ni `mustReturn`, ni se quita el documento (409 `CAMPAIGN_DOCUMENT_CONFLICT`).
- Se guarda en `documents/<tenantId>/<uuid>.(pdf|webp)`. Nunca sale por URL firmada: lo entrega la API con sesión, como descarga y con `Cache-Control: no-store`. Las fotos pierden los metadatos.

**Inactivos (Habith, 22 dic):** un estudiante `INACTIVE` nunca es elegible, tampoco si la campaña no filtra por estado ni si `criteria_statuses` pide `INACTIVE`. No sale en Mis campañas, seguimiento, CSV, recordatorios ni participación. Los egresados (`ALUMNI`) sí cuentan.

**Campaña del sistema (Graduados):** cada colegio recibe automáticamente una campaña institucional con `is_system_campaign = true` y `system_key = 'GRADUATES'`. El administrador del colegio no la crea ni la elimina. Los campos protegidos son `is_system_campaign`, `system_key`, `criteria_*`, `fields_to_update`, `starts_at`, `ends_at`, `status` y `category`; solo puede editar `title`, `description` y `email_message`. Un intento de modificar un campo protegido responde 409 `SYSTEM_CAMPAIGN_LOCKED` y genera auditoría.

**Campos de ocupación en `fields_to_update`:** una campaña que pide ocupación pide `occupationStatus` y las dos parejas (`studyPlace`, `studySince`, `workPlace`, `workSince`). Si la lista no trae `occupationStatus`, la API quita todos los campos de lugar y fecha (y si queda vacía responde 400 `VALIDATION_FAILED`). `occupationPlace` y `occupationSince` ya no existen (NEXOEDU-458): una migración los quitó de las campañas guardadas y la API los rechaza.

**Tope de campañas por colegio [S3 · HU-43, decidido por Habith el 12 dic]:** un colegio puede tener como máximo **20 campañas institucionales abiertas** (constante `MAX_OPEN_CAMPAIGNS_PER_SCHOOL = 20` en `@nexoedu/shared/campaigns.ts`).

- **Cuentan** las campañas con `is_system_campaign = false` y `status` `DRAFT` o `ACTIVE` cuya fecha de cierre (`ends_at`) no ha pasado. Eso incluye los borradores, las programadas (activas que aún no empiezan) y las activas en curso. **No cuentan** Graduados ni las distritales (`public.district_campaigns`, que no son del colegio).
- **Reabrir o extender:** el admin puede extender una campaña (mover `ends_at` a una fecha futura) o reabrir una cerrada con un `PATCH` que trae el nuevo `endsAt` (debe ser posterior a hoy en Bogotá; la campaña vuelve a `ACTIVE`). Criterios, alcance y `starts_at` no cambian (sigue valiendo 409 `CAMPAIGN_ALREADY_STARTED`), y Graduados no se reabre ni se extiende porque sus fechas son protegidas. Reabrir una cerrada la vuelve a contar, así que el tope se valida al **crear** y al **reabrir**, con el mismo candado y el mismo 409 `CAMPAIGN_LIMIT_REACHED`. Extender una que sigue abierta no cambia el conteo. Publicar un borrador tampoco, porque los borradores ya cuentan. Se audita como `CAMPAIGN_UPDATED`.
- La regla es una función pura en `campaigns.rules.ts` (`isCampaignLimitReached(openCount)`) con pruebas unitarias en el límite (19, 20 y 21).
- `POST /campaigns` (y el `PATCH` que reabre) cuenta y guarda dentro de una sola transacción que primero toma `pg_advisory_xact_lock(hashtextextended('campaign-limit:' || <tenantId>, 0))` con `$queryRaw` (plantilla etiquetada). Así dos creaciones simultáneas del mismo colegio no pasan las dos con 19 abiertas. El candado se suelta solo al terminar la transacción y no bloquea a otros colegios.
- Si se llega al tope: 409 `CAMPAIGN_LIMIT_REACHED` con el mensaje "El colegio ya tiene 20 campañas abiertas (borradores, programadas o activas). Espera a que alguna cierre para crear o reabrir otra." y sin guardar nada.
- `POST /campaigns` lleva `@SensitiveThrottle()`.
- Índice parcial en `tenant.campaigns` para el conteo: `(ends_at) WHERE status IN ('DRAFT', 'ACTIVE') AND is_system_campaign = false`. El índice solo acelera el conteo; el tope lo garantiza el servicio con el candado.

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

**Marca de agua (decidido por Habith el 22 dic):**

- Tabla `school_metrics_watermarks(tenant_id uuid PK, FK a tenants ON DELETE RESTRICT, last_metric_date date NOT NULL, updated_at timestamptz NOT NULL)`.
- La marca se mueve en cada cálculo exitoso del colegio, aunque los datos no cambien: `last_metric_date` es el día calculado y `updated_at` el momento en que terminó. Si el cálculo del colegio falla, no se mueve nada.
- No se rellenan días pasados: si el colegio B falló el 20 y corre bien el 21, solo se guarda el 21 y su marca pasa del 19 al 21. La base solo tiene los datos actuales, así que es mejor un hueco que un dato falso.
- El cron calcula solo los colegios `ACTIVE` que no tienen la marca de hoy. `metrics:run` y `POST /indicators/recalculate` calculan todos (sirven para refrescar antes de una demo). Al final siempre se recalcula el distrito.
- Recalcular el mismo día: en una sola transacción se borran primero las filas de ese colegio y ese día, y luego se hace `upsert` de las nuevas y de la marca (ADR 0014). Sin el borrado quedarían filas viejas de cortes que ya están en 0. El distrito igual: borrar el día y luego `upsert`.
- El seed demo (`deleteDemoData`) borra las marcas y las métricas de los colegios demo antes que los colegios.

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

**Implementación (HU-19):** `TenantPrismaFactory` es una clase `@Injectable` con esos dos métodos, registrada por `TenantPrismaModule` (`@Global`, en `AppModule`); se inyecta directo en los repositorios. `forCurrentTenant()` responde **403 `FORBIDDEN`** si la petición no tiene colegio (falla cerrado). La configuración se lee con `loadTenantDbConfig()` en `env.ts`. Un cliente expulsado de la caché se desconecta sin esperar, porque `forSchema` es síncrono.

**Estrategia confirmada (ADR 0006):** un `PrismaClient` por schema con el adaptador `new PrismaPg({ connectionString, max: TENANT_DB_POOL_MAX }, { schema: schemaName })`, donde `connectionString` es `DATABASE_URL` (pooler de transacciones, 6543) y **nunca** `DIRECT_URL`, cacheado en un `Map` con límite (`TENANT_CLIENT_CACHE_SIZE`, expulsa el menos usado y hace `$disconnect`). **Nunca** `SET search_path` en una conexión compartida.

### 4.2 Migraciones

| Qué | Cómo | Script |
|---|---|---|
| Core | `prisma migrate deploy --config prisma.core.config.ts` con `DIRECT_URL` | `pnpm --filter api db:migrate:core` |
| Tenant (desarrollo) | `prisma migrate dev --config prisma.tenant.config.ts` contra el schema `tenant_000000000000` local (si `DIRECT_URL` no trae `?schema=`, la config usa ese schema; Prisma lo crea si no existe). Las migraciones se nombran con la fecha que genera Prisma, igual que las de Core (la inicial es `20261211220754_tenant_init`) | `pnpm --filter api db:migrate:tenant:dev` |
| Tenant (migración nueva) | `scripts/new-tenant-migration.ts`: corre `prisma migrate dev --create-only --name <nombre>` (el nombre va en `[a-z0-9_]`), quita el `CREATE SCHEMA IF NOT EXISTS "public"` y envuelve el SQL en `DO $migration$ BEGIN … END $migration$;`. Sale con código 1 si Prisma no creó nada | `pnpm --filter api db:migrate:tenant:new <nombre>` |
| Tenant (chequeo del `DO`) | `scripts/check-tenant-migrations.ts`: falla si una migración tenant (salvo `tenant_init`) no tiene el `DO` ni la marca `-- no-transaction:`. No necesita base de datos; corre en el job `ci` | `pnpm --filter api db:check:tenant-migrations` |
| Tenant (todos los colegios) | `scripts/migrate-tenants.ts`: toma un `pg_advisory_lock`, recorre `public.tenants` (`ACTIVE`, `PROVISIONING`, `ERROR`), aplica las migraciones pendientes de `prisma/tenant/migrations` a cada schema con `prisma migrate deploy` y `DIRECT_URL` + `?schema=<schema>` (cada schema guarda su propia `_prisma_migrations`; al generar una migración de tenant hay que quitar del SQL el `CREATE SCHEMA IF NOT EXISTS "public"` que agrega Prisma), registra cada resultado en `tenant_migration_runs`, actualiza `tenants.schema_version`, imprime un reporte y sale con código ≠ 0 si algún colegio falló | `pnpm --filter api db:migrate:tenants` |
| Un solo colegio (desde código) | `TenantMigrator.migrateSchema(schemaName)` — misma lógica que el runner, la usa el provisioning | — |
| Semillas | `pnpm --filter api db:seed` (catálogos + superadmin desde env), idempotente con `upsert` | — |

Orden en cada despliegue (GitHub Actions en pruebas, runbook en la Alcaldía): **1) migrate core → 2) seed → 3) migrate tenants → 4) desplegar la API.** En Docker y en la Alcaldía, la etapa `migrator` del Dockerfile corre los tres primeros pasos con `apps/api/scripts/migrate-all.sh`. El candado del runner es `pg_try_advisory_lock(TENANT_MIGRATIONS_LOCK_KEY)` (constante en `tenant-migration-runner.ts`), reintentado hasta 10 s. La API nunca migra al arrancar.

Reglas de migraciones: nunca editar una migración ya mergeada (salvo una tenant que no se aplicó en ningún colegio, ver abajo); cambios destructivos en dos pasos (expand-contract); los SQL de tenant **no** llevan el nombre del schema (sin `"tenant_x".`), el schema lo pone el runner.

**Transacción y prueba previa en las migraciones tenant (T2.0, ADR 0015).** `prisma migrate deploy` no envuelve cada migración en una transacción (probado con Prisma 7.10.1): si una sentencia falla, las anteriores quedan aplicadas. Por eso:

- Todo `migration.sql` tenant nuevo va dentro de `DO $migration$ BEGIN … END $migration$;`. Se genera con `db:migrate:tenant:new <nombre>`, que lo envuelve solo. El CI y el runner rechazan una migración tenant nueva sin el `DO`. Excepción: lo que no puede ir en una transacción (`CREATE INDEX CONCURRENTLY`) va solo en su propia migración, con `-- no-transaction: <motivo>` en la primera línea. `tenant_init` no se toca.
- Dentro del `DO`, un `SELECT` suelto se cambia por `PERFORM`; agregar un valor a un enum y usarlo van en dos migraciones.
- Antes de aplicar, el runner revisa el `DO` de todas las migraciones (si falta, lanza `InvalidTenantMigrationError` y no toca nada) y ensaya cada migración pendiente en todos los colegios con `ROLLBACK`, en una conexión propia (`pg` con `DIRECT_URL`, `SET LOCAL search_path`). Si falla en uno, ese colegio queda `FAILED` (`ensayo falló en <migración>: <error>`, con fila `FAILED` en `tenant_migration_runs`), los demás con pendientes quedan `NOT_RUN` (sin fila) y el runner sale con código ≠ 0. Las migraciones `no-transaction` no se pueden ensayar y se avisan en el log. `TenantMigrator.migrateSchema` (provisioning) revisa el `DO` pero no ensaya.
- Si un colegio falla en la pasada real, el siguiente despliegue le corre `prisma migrate resolve --rolled-back` y reintenta, solo si la migración tiene el `DO`. Si no lo tiene, se revisa a mano.
- Una migración tenant mergeada que falló se puede corregir en un PR nuevo solo si no se aplicó en ningún colegio (`tenant_migration_runs`). Si se aplicó en alguno, se hace una migración nueva.

---

## 5. Autenticación y sesión [S1 · HU-10/11/13]

- **Access token**: JWT HS256, vida `JWT_ACCESS_TTL_SECONDS` (900). Claims: `sub` (userId), `sid` (sessionId), `role` (Role), `tid` (tenantId o `null`), `iss`=`JWT_ISSUER`, `aud`=`JWT_AUDIENCE`. Se verifica algoritmo, `iss`, `aud` y `exp`. Si `JWT_ACCESS_SECRET` tiene menos de 32 caracteres la API no arranca.
- **Refresh token**: 32 bytes aleatorios en base64url; en BD solo su SHA-256. Vida `REFRESH_TOKEN_TTL_DAYS` (7). Rotación en cada uso. Reuso de un token revocado de una familia todavía activa → se revocan **todas** las sesiones del usuario. Un token de una familia ya cerrada responde 401.
- **Cookie**: `nx_refresh`, `HttpOnly`, `Secure` (salvo `COOKIE_SECURE=false` en local), `SameSite=Strict`, `Path=/`. La pone la API; el navegador la ve en el dominio del front porque todo pasa por el proxy `/api`.
- **Contraseñas**: Argon2id (paquete `argon2`). Mínimo 10 caracteres y fuera de la lista de contraseñas comunes (S3 · HU-15).
- **Rol efectivo**: `is_super_admin` → `SUPER_ADMIN`; si no, el `role` de su única membresía `ACTIVE`. Si no tiene membresía activa o el colegio no está activo, no hay login (mensaje genérico).
- **MFA del superadmin** [S4 · HU-17]: TOTP (otplib, 6 dígitos, intervalos de 30 s). Solo para `SUPER_ADMIN` con `mfa_enabled_at` con fecha: el login no emite sesión y responde `MfaChallengeResponse`; la sesión sale de `POST /auth/login/mfa`. `mfaToken`: JWT de 5 min firmado como el access token pero con un `aud` propio, así no sirve como sesión. Un código vale solo una vez (`mfa_last_used_step`). Los demás roles y el refresh no cambian. Si pierde el celular, el script de soporte auditado (`AUTH_MFA_DISABLED`) limpia las tres columnas.
- **Front**: el access token vive **solo en memoria** (React context). Al cargar la app se llama `POST /api/auth/refresh` para recuperar la sesión. Mientras ese refresh responde, `RequireAuth` muestra un cargando. Si termina sin sesión, redirige a `/login?redirectTo=<ruta>`. La cookie es `HttpOnly`, así que el front no la puede leer: solo sabe si hay sesión por la respuesta del refresh. La seguridad real la pone la API.
- **Páginas de inicio por rol**: `SUPER_ADMIN` → `/superadmin/dashboard` (HU-55), `INSTITUTION_ADMIN` → `/admin/dashboard` (HU-54), `STUDENT` → `/student/profile` (o `/consent` si falta consentimiento).
- **Ruta `/`**: no hay landing pública (HU-62 descartada por Habith el 10 dic; no se construye). `/` solo redirige: sin sesión a `/login` y con sesión a la página de inicio de su rol. Se arma en T1.11.

### 5.1 Guards globales (orden)

1. `ThrottlerGuard` (S1 · HU-12)
2. `JwtAuthGuard` (S1 · HU-11): todo es privado salvo `@Public()`.
3. `RolesGuard` (S1 · HU-11): `@Roles(Role.SUPER_ADMIN, …)`. En S4 (HU-21, decidido por Habith el 22 dic) deja pasar al `SUPER_ADMIN` en una ruta que no lo incluye solo si se cumple todo: la petición es GET, la ruta admite `INSTITUTION_ADMIN`, es `@TenantScoped()`, trae `X-Tenant-Id` y no lleva `@NoContextualAccess()`. La sesión vigente y el colegio activo los valida después el `TenantGuard`; si algo falla, 403.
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

`code` es un valor de `ErrorCode` en `@nexoedu/shared/errors.ts`. Códigos base [S0]: `VALIDATION_FAILED`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `RATE_LIMITED`, `INTERNAL_ERROR`. Cada historia agrega los suyos en el mismo PR (ej. `INVALID_CREDENTIALS`, `TOKEN_EXPIRED_OR_USED`, `STUDENT_DOCUMENT_TAKEN`, `EMAIL_TAKEN`, `CONSENT_REQUIRED`, `IMPORT_FILE_TOO_LARGE`, `IMPORT_NOT_CONFIRMABLE`, `IMPORT_NOT_RETRYABLE`, `CAMPAIGN_NOT_ELIGIBLE`, `CAMPAIGN_LIMIT_REACHED`, `CAMPAIGN_ALREADY_STARTED`, `SYSTEM_CAMPAIGN_LOCKED`, `CAMPAIGN_NOT_DRAFT`, `FILE_TOO_LARGE`, `FILE_TYPE_NOT_ALLOWED`, `METRICS_RUN_IN_PROGRESS`, `EXIT_REQUEST_ALREADY_OPEN`, `EXIT_REQUEST_NOT_PENDING`, `STUDENT_NOT_WITHDRAWABLE`, `ACCOUNT_WITHDRAWN`). Un colegio inactivo no tiene código propio: el login responde el mensaje genérico de credenciales (§5) y el `TenantGuard` responde 403 `FORBIDDEN`. En los errores por campo (400 `VALIDATION_FAILED` y los 409 de duplicados), `details` es `[{ field, message }]` con el nombre del campo del DTO. Prisma `P2002` → 409 `CONFLICT` genérico; `P2025` → 404.
- **Estudiante pidiendo datos ajenos** → **404** (no 403): los servicios filtran por dueño.
- **Swagger**: cada endpoint con `@ApiTags`, `@ApiOperation` y tipos de respuesta. `/docs` protegido con usuario y contraseña (`SWAGGER_USER`/`SWAGGER_PASSWORD`) en pruebas y apagado en producción.

### 6.2 Catálogo de endpoints

Leyenda de acceso: **P** público · **SA** superadmin · **IA** admin de colegio · **ST** estudiante · **T** requiere colegio (`@TenantScoped`).

| Sprint · HU | Método y ruta | Acceso | Request → Response |
|---|---|---|---|
| S0 · HU-02 | `GET /health` | P | → `{ status: 'ok', db: 'up' }` |
| S0 · HU-07 | `GET /catalogs` | P | → `{ documentTypes, genders, grades, localities, neighborhoods }` (cacheable) |
| S1 · HU-10 | `POST /auth/login` | P | `LoginRequest {email,password}` → `LoginResponse {accessToken, expiresIn, user: SessionUser}` + cookie. Desde S4 · HU-17 la respuesta es `LoginResult`: un superadmin con MFA activo recibe `MfaChallengeResponse {mfaRequired: true, mfaToken, expiresIn}`, sin cookie. Desde S4 · ADR 0017, un estudiante retirado que escribe bien su contraseña recibe 401 `ACCOUNT_WITHDRAWN` ("Tu colegio registró tu retiro…"); con la contraseña errada recibe el mismo `INVALID_CREDENTIALS` de siempre, para no revelar el retiro |
| S1 · HU-10 | `POST /auth/refresh` | P (cookie) | → `LoginResponse` + cookie rotada |
| S1 · HU-10 | `POST /auth/logout` | autenticado | → 204, revoca la sesión y borra la cookie |
| S1 · HU-10 | `GET /me` | autenticado | → `SessionUser {id, email, role, tenantId, tenantName, mustConsent, displayName?}`. `displayName` es el nombre de la tarjeta de la cuenta (HU-30F) y va en todas las respuestas que traen `SessionUser` (`/auth/login`, `/auth/refresh`, `/auth/activate`, `GET /me`). Para el estudiante: primer nombre y primer apellido de `tenant.students`, con el colegio de su membresía. Para admin y superadmin: `null`, porque `public.users` no guarda nombre (deuda en `DEBT.md`); ahí la web muestra el correo. `mfaEnabled` (S4 · HU-17) solo llega para el superadmin |
| S1 · HU-22 | `POST /tenants` | SA | `CreateTenantRequest {name, daneCode, neighborhoodId, adminEmail, principalName?}` → 202 `TenantSummary` (status PROVISIONING). 409 si el DANE ya existe o si `adminEmail` ya tiene cuenta (el admin de un colegio nuevo siempre es una cuenta nueva, por la regla de una sola membresía activa). Campos extra → 400 (el cliente nunca elige `schemaName`, `slug` ni `status`) |
| S1 · HU-22 | `POST /tenants/:id/retry-provisioning` | SA | → 202 `TenantSummary`. Acepta colegios en `ERROR` o en `PROVISIONING` (si la API se reinició a mitad). 409 si está `ACTIVE`/`INACTIVE` o se está preparando en ese momento; 404 si no existe |
| S1 · HU-23 | `GET /tenants` | SA | `PageQuery & {status?, localityId?}` (el filtro `localityId` se aplica a través de `neighborhoods`) → `PageResult<TenantSummary>`. Desde HU-86 cada item trae `logoUrl` (URL firmada o `null`) |
| S1 · HU-23 | `GET /tenants/:id` | SA | → `TenantDetail` (ver §2.3) |
| S3 · HU-25 | `PATCH /tenants/:id` | SA | `UpdateTenantRequest {name?, neighborhoodId?, principalName?, address?, phone?, email?, website?}` → `TenantDetail`. `principalName` (HU-108) se guarda con el formato de nombres de persona (HU-80), de 3 a 150 caracteres. `principalName`, `address`, `phone`, `email` y `website` aceptan `null` para borrarlos. No se pueden cambiar `daneCode`, `slug`, `schemaName` ni `status`. Las columnas `latitude` y `longitude` siguen en la tabla, pero no se editan por aquí porque ninguna pantalla las usa (decidido por Habith, 21 dic). |
| S3 · HU-25 | `POST /tenants/:id/deactivate` · `POST /tenants/:id/activate` | SA | → `TenantSummary`. Al desactivar, se revocan las sesiones de sus usuarios y los datos se conservan. |
| S2 · HU-14 | `GET /auth/activation/:token` | P | → `ActivationInfoResponse {email, requiresGuardianConsent}` o 410 `TOKEN_EXPIRED_OR_USED` |
| S2 · HU-14 | `POST /auth/activate` | P | `ActivateAccountRequest {token, password}` → `LoginResponse` + cookie de renovación |
| S2 · HU-24 | `POST /tenants/:id/admins` | SA | `CreateTenantAdminRequest {email}` → 201 `TenantAdmin` (`PENDING_ACTIVATION`). Crea la cuenta, su membresía `INSTITUTION_ADMIN` `ACTIVE` y manda `ADMIN_INVITATION`. Un colegio puede tener varios admins. 409 `CONFLICT` si el correo ya tiene cuenta (siempre es una cuenta nueva, como en `POST /tenants`) o si el colegio no está `ACTIVE`; 404 si el colegio no existe |
| S2 · HU-24 | `PATCH /tenants/:id/admins/:userId` | SA | `UpdateTenantAdminStatusRequest {status: 'ACTIVE' \| 'DISABLED'}` → 200 `TenantAdmin`. `DISABLED`: en una transacción cierra la membresía (`status=DISABLED`, `ended_at`, `end_reason='DEACTIVATED'`), pone la cuenta en `DISABLED` y revoca todos sus refresh tokens y enlaces de activación (no puede entrar ni refrescar). `ACTIVE`: abre una membresía nueva (el historial se conserva) y la cuenta vuelve a `ACTIVE`, o a `PENDING_ACTIVATION` si nunca activó (en ese caso el superadmin usa el reenvío de invitación). Pedir el estado que ya tiene no cambia nada. 404 si el usuario no es ni fue admin de ese colegio; 409 si al reactivar tiene una membresía activa en otro colegio |
| S2 · HU-24 | `POST /tenants/:id/admins/:userId/resend-invitation` | SA | → 204. Emite un enlace nuevo y el anterior deja de servir. 404 si no es admin activo de ese colegio; 410 `TOKEN_EXPIRED_OR_USED` si ya activó su cuenta (no se envía correo); 409 si el colegio no está `ACTIVE` |
| S2 · HU-27 | `POST /students` | IA, T | `CreateStudentRequest` de `@nexoedu/shared/students.ts` → 201 `StudentDetail`. Después de confirmar el alta intenta emitir y enviar la invitación. Si el intento falla, mantiene el 201, registra el fallo y el admin puede usar el endpoint de reenvío. Los duplicados devuelven 409 `STUDENT_DOCUMENT_TAKEN` o `EMAIL_TAKEN`, también si se detectan al escribir. |
| S2 · HU-28 | `GET /students` | IA, T | `{page, pageSize, search?, grade?, status?, freshness?, pendingActivation?}` → `PageResult<StudentListItem>`. `StudentListItem = {id, documentTypeCode, documentNumber, firstNames, lastNames, gradeCode, groupName, status, dataUpdatedAt, freshness, pendingActivation}`: nada de correo, teléfono ni fecha de nacimiento (datos de menores, eso queda en el detalle). `pendingActivation` sale de `public.users` con una sola consulta por los `userId` de la página (`StudentIdentityService`), sin join entre schemas. `search` busca en nombres, apellidos y documento con `ILIKE` sin distinguir mayúsculas; **no** ignora tildes (sin `unaccent` ni `pg_trgm`, `DEBT.md`). Sin `status`, la lista trae `ACTIVE` y `ALUMNI`; los `INACTIVE` solo con `status=INACTIVE`. Orden fijo: `status` (orden del enum: activos y luego egresados), apellidos, nombres, `id`; no acepta `sort` (400 por `forbidNonWhitelisted`). Sin migración de índices: con unos miles de filas por colegio no hace falta (Habith, 15 dic). Desde S1 · HU-20 existe una versión mínima para la suite de aislamiento: solo `page` y `pageSize`, y cada item trae `{id, firstNames, lastNames, gradeCode, status}`; HU-28 la amplía sin quitar campos. Desde S3 · HU-39, `pendingActivation=true|false` filtra por el estado de la cuenta en `public.users`: primero se piden a `StudentIdentityService` los `userId` pendientes del colegio (cualquier membresía de estudiante en él, también cerrada, para que coincida con la columna `pendingActivation`) y luego se filtra la lista con `userId IN` / `NOT IN`, sin join entre schemas. |
| S2 · HU-28 | `GET /students/:id` | IA, T | → `StudentDetail`. Desde S5 · HU-103 trae `pendingActivation` (la cuenta aún no se activa). Versión mínima desde S1 · HU-20 con los mismos campos de la lista; 404 si el estudiante no es del colegio. Audita `STUDENT_VIEWED` (solo `entityId`, sin datos personales en `metadata`); la lista no se audita |
| S2 · HU-29 | `PATCH /students/:id` | IA, T | `UpdateStudentAcademicRequest {gradeCode?, status?, groupName?, readyToGraduate?}` → `StudentDetail`. Reglas (Habith, 15 dic): (1) `status` aquí solo pasa de `ACTIVE` a `INACTIVE` o al revés; pasar a `ALUMNI` o salir de `ALUMNI` responde 400 `VALIDATION_FAILED`, porque graduar es de S3 · HU-34 (valida grado 11 y pone `graduatedAt`). (2) `readyToGraduate: true` solo con grado 11, igual que en el alta: si el grado cambia de 11 a otro y la marca sigue en `true`, responde 400 `VALIDATION_FAILED`, salvo que la misma petición traiga `readyToGraduate: false`; nada se cambia en silencio. (3) Body vacío `{}` → 400 `VALIDATION_FAILED`. (4) Si no cambia ningún valor → 200 con el detalle, sin tocar la fila, sin historial y sin auditoría (misma regla que la carga masiva). |
| S5 · HU-103 | `PATCH /students/:id/personal-data` | IA, T | `UpdateStudentPersonalRequest {documentTypeCode?, documentNumber?, firstNames?, lastNames?, birthDate?, genderCode?, email?, phone?, address?, localityId?, neighborhoodId?}` → `StudentDetail`. Mismas validaciones del alta. Reglas (Habith, 31 dic): (1) El documento es único en todo el sistema: si es de otra persona → 409 `STUDENT_DOCUMENT_TAKEN`. (2) El correo solo cambia si la cuenta está `PENDING_ACTIVATION`: se cambia también en `public.users`, se anulan los enlaces enviados y sale otra invitación. Con la cuenta activa → 400 `VALIDATION_FAILED` en `email`, porque con ese correo se inicia sesión. Repetido → 409 `EMAIL_TAKEN`. (3) La edad (4 a 25) se revisa solo si cambia la fecha. Si resulta menor y había autorizado él mismo, `mustConsent` vuelve a `true` hasta que autorice el acudiente. (4) Retirado → 400; body vacío → 400; de otra institución → 404. (5) Todo va en una transacción (ADR 0008), con historial `ADMIN_EDIT`, mueve `data_updated_at` y audita `STUDENT_UPDATED` solo con los nombres de los campos. Si nada cambia → 200 sin escribir nada |
| S2 · HU-14 | `POST /students/:id/resend-invitation` | IA, T | → 204. 404 si no es un estudiante del colegio; 410 `TOKEN_EXPIRED_OR_USED` si ya activó su cuenta (no se envía correo) |
| S2 · HU-30 | `GET /me/student` | ST, T | → `StudentDetail` de `@nexoedu/shared/students.ts` con datos personales, de contacto y académicos propios, `dataUpdatedAt` y `freshness`. Incluye egresados. 404 si no hay perfil para el usuario autenticado en su colegio |
| S2 · HU-31 | `GET /consents/current-policy` | ST, IA, T | → `CurrentConsentPolicy {version, content, publishedAt, isBaseText}` del colegio del usuario, con el contenido en texto plano. `isBaseText` (HU-31F, 16 dic) es `true` mientras la versión vigente sea el texto base de §3.3.1 (`base-2026-12`), para el badge "Texto base sin revisar" de `/admin/consent-policy`. `PUT /consents/policy` responde con `isBaseText: false` |
| S2 · HU-31 | `PUT /consents/policy` | IA, T | `UpdateConsentPolicyRequest {content}` (texto plano, máximo `CONSENT_POLICY_MAX_LENGTH` = 20 000 caracteres; el DTO de la API y el zod de la web usan esa constante, no el número suelto) → `CurrentConsentPolicy`. Crea una versión nueva de la política del colegio; desde ese momento sus estudiantes tienen `mustConsent=true` hasta aceptarla. Audita `CONSENT_POLICY_UPDATED` sin el texto en `metadata` |
| S2 · HU-31 | `POST /consents` | ST, T | `ConsentRequest {givenBy, guardian?}` → `ConsentStatus` tras registrar la aceptación. Para un menor, la API exige `givenBy: 'GUARDIAN'` y `guardian: {fullName, documentTypeCode, documentNumber, relationship}`. Para un mayor, exige `givenBy: 'STUDENT'` sin `guardian`. Valida `documentTypeCode` contra el catálogo `document_types` |
| S2 · HU-31 | `GET /consents/me` | ST, T | → `ConsentStatus {mustConsent, requiresGuardianConsent}`. `mustConsent` indica que falta aceptar la versión vigente; en un menor solo cuenta la autorización del acudiente (S5 · HU-103); `requiresGuardianConsent` indica que el estudiante es menor de 18 años según la fecha de Bogotá |
| S2 · HU-36 | `GET /imports/template?format=xlsx|csv` | IA, T | → archivo |
| S2 · HU-37 | `POST /imports` (multipart `file`) | IA, T | → 201 `ImportBatchDetail` (VALID o INVALID con `errors`). Un archivo con filas inválidas **no** es un error HTTP: responde 201 con el lote `INVALID`. 400 `IMPORT_INVALID_TEMPLATE` si los encabezados difieren de `IMPORT_COLUMNS`, 400 `IMPORT_TOO_MANY_ROWS` si pasa de `IMPORT_MAX_ROWS`, 413 `IMPORT_FILE_TOO_LARGE` si pasa de `IMPORT_MAX_FILE_MB`, 400 `FILE_TYPE_NOT_ALLOWED` si no es .xlsx/.csv por extensión y firma del archivo. **Desde S3 · HU-39**, con Redis los errores 400 y 413 se siguen respondiendo en la petición; si el archivo pasa, guarda el lote con `file_data`, responde 202 en `VALIDATING` y la validación corre en la cola `imports` (trabajo `imports:validate`, datos `{ tenantId, userId, batchId }`, id `import-validate-<batchId>`, 3 intentos con espera exponencial, se borra al terminar o fallar). Al agotar los intentos el lote queda `FAILED` con `failureReason = WORKER_ERROR` y conserva el archivo. Sin Redis se procesa en línea y responde 201, igual que en S2 |
| S2 · HU-37 | `GET /imports` con `ListImportsQuery` | IA, T | → `PageResult<ImportBatchSummary>`. Acepta `search` (parte del nombre del archivo, sin distinguir mayúsculas), `status` (`ImportStatus`) y `sort` (`fileName`, `createdAt`, `totalRows`, `errorCount`, con `-` para descendente; por defecto `-createdAt`, la más reciente primero). Cada lote trae `uploadedByEmail` (de `public.users` por id, sin join), `validatedAt` (igual a `createdAt`; null mientras el lote está `VALIDATING`) e `invitationsSent`/`invitationsSentAt` (las invitaciones que la confirmación entregó al servicio de correo; null si el lote no creó estudiantes). Desde S3 · HU-39, `invitationsSent`/`invitationsSentAt` cuentan las que de verdad salieron |
| S2 · HU-37 | `GET /imports/:id` | IA, T | → `ImportBatchDetail` (404 si no es del colegio), con los mismos campos del resumen. Con el lote `VALID` trae `invitationsForecast` `{ today, later }`: `today = min(newCount, cupo de hoy)`, donde el cupo es `MAIL_DAILY_LIMIT` menos lo enviado hoy y lo que espera en la cola (`MailService.getRemainingToday()`); sin Redis no hay tope y todas salen hoy. Null en los demás estados. Desde S3 · HU-39 trae además `progress`, `unchangedCount`, `invitationsTotal`, `invitationsSent`, `invitationsPending`, `invitationsFailed` y `failureReason` (los de invitaciones contados en `import_invitations`). Trae también `stalled` (solo en el detalle): true si el lote está `VALIDATING` o `IMPORTING`, hay Redis y su trabajo ya no existe en la cola, para que la pantalla muestre "Intentar de nuevo"; en cualquier otro caso false |
| S2 · HU-37 | `GET /imports/:id/errors.xlsx` | IA, T | → Excel (.xlsx, una hoja) con encabezados `IMPORT_ERRORS_CSV_HEADERS`; la fila va como número y el resto como texto. Reemplaza a `errors.csv` (Habith, 28 dic). En modo soporte (HU-21) responde 403: `@NoContextualAccess()` |
| S2 · HU-38 | `POST /imports/:id/confirm` | IA, T | → `ImportBatchSummary` (IMPORTED). Upsert por documento (ADR 0014). Decidido por Habith (15 dic): una fila `UPDATE` cuyos datos son iguales a los del estudiante (según `diffStudent`, o `IS DISTINCT FROM` si se hace en SQL) **no se toca**: no se hace `UPDATE` de `students` (ni cambia `updated_at`), no se escribe historial y no se mueve `data_updated_at`. Solo se actualizan y registran las filas con cambios reales, así la trazabilidad dice cuándo cambió de verdad un dato. Responde 200 `ImportBatchSummary` con `status IMPORTED`, `importedCount` e `invitationsPending`; 404 si el lote no es del colegio; 409 `IMPORT_NOT_CONFIRMABLE` si el lote no está `VALID` (el paso VALID→IMPORTING es un update condicional, así dos confirmaciones a la vez no duplican nada). Si algo falla dentro de la transacción se revierte todo y el lote queda `FAILED` (por ejemplo, un documento o correo que alguien tomó entre validar y confirmar). En filas `UPDATE` no se cambia el correo de la cuenta existente (es su login), solo los datos del estudiante en el colegio, con historial `source = IMPORT`. Las invitaciones `STUDENT_INVITATION` salen solo para las filas `CREATE`, después del commit (un fallo de envío no revierte la carga: se audita `MAIL_FAILED` y el admin usa el reenvío). Audita `IMPORT_CONFIRMED` con conteos en metadata y sin datos personales. **Desde S3 · HU-39**, con Redis reclama el lote (VALID→IMPORTING) y responde 202 `ImportBatchSummary` en `IMPORTING`; el worker aplica la transacción (cola `imports`, trabajo `imports:confirm`), actualiza `progress` por bloques de 500 y deja el lote `IMPORTED` con `unchangedCount`; crea una fila `import_invitations` `PENDING` por estudiante creado y encola sus invitaciones en `mail` (id de trabajo `invite-<batchId>-<userId>-<attempts>`, así un reenvío nunca choca con el trabajo anterior). La validación (`imports:validate`) también corre por bloques: entre uno y otro cede el control al event loop y mueve `progress`, porque el worker corre en el mismo proceso de la API (se mide en Render). Sin Redis todo corre en línea y responde 200 `IMPORTED`, como en S2 (un choque responde 409 `CONFLICT` y deja `failureReason = CONFLICT`). **El front decide por `status`, no por el código HTTP** (decidido por Habith, 21 dic): con `IMPORTING` consulta el progreso, con `IMPORTED` muestra el resultado. Si un conflicto de datos hace fallar el lote, queda `FAILED` con `failureReason = CONFLICT`, se borran sus filas y el trabajo no se reintenta. Cualquier otra falla se reintenta en la cola; al agotar los intentos (o sin Redis, a la primera) queda `FAILED` con `failureReason = WORKER_ERROR` y conserva las filas. El front consulta `GET /imports/:id` cada 2-3 s mientras el lote esté `VALIDATING` o `IMPORTING`, o `IMPORTED` con `invitationsPending > 0`. La notificación `IMPORT_FINISHED` (HU-50) va al admin que subió el lote **apenas se guardan los estudiantes**, sin esperar los correos (decidido por Habith, 21 dic): título "Terminó la carga «<archivo>»", cuerpo con creados, actualizados y sin cambios, y enlace `/admin/imports/<id>`; sin datos personales. Los conteos de invitaciones (`invitationsSent`, `invitationsPending`, `invitationsFailed`, `invitationsTotal`) se ven en el detalle del lote |
| S3 · HU-39 | `POST /imports/:id/retry` | IA, T | → `ImportBatchSummary`. Dos casos: (1) `FAILED` con `failureReason = WORKER_ERROR`: un update condicional lo pasa a `VALIDATING` si conserva `file_data`, o a `IMPORTING` si no, limpia `failureReason` y `finishedAt` y deja `progress` en 0 (de dos clics a la vez solo encola uno); (2) `VALIDATING` o `IMPORTING` cuyo trabajo **ya no existe** en la cola (el Redis gratis de Render no persiste): lo vuelve a encolar según el estado, con el mismo id de antes (`import-validate-<batchId>` o `import-confirm-<batchId>`), así BullMQ ignora un duplicado. Cada tipo tiene su id para que una confirmación no se pierda si el trabajo de validación todavía no se ha borrado. Un lote con trabajo vivo no se toca (puede estar esperando turno). Con Redis responde 202. Sin Redis solo aplica el caso (1), corre en línea y responde 200 con el resultado (409 `CONFLICT` si la importación choca). 404 si el lote no es del colegio. 409 `IMPORT_NOT_RETRYABLE` en lo demás: con `CONFLICT`, "Esta carga no se puede reintentar porque algunos documentos o correos se registraron después de validarla. Vuelve a subir el archivo."; en cualquier otro caso, "Esta carga no tiene nada que reintentar: todavía se está procesando o ya terminó.". Audita `IMPORT_RETRIED` (solo el id del lote). `@SensitiveThrottle()`. La pantalla de HU-40 ya lo llama desde "Intentar de nuevo" |
| S3 · HU-39 | `POST /imports/:id/invitations/retry` | IA, T | → 202 `RetryImportInvitationsResponse` (decidido por Habith, 21 dic). Toma las invitaciones `FAILED` de ese lote del colegio de la petición y las `PENDING` huérfanas (solo si su trabajo ya no está en la cola y ninguna invitación del lote cambió en los últimos 5 minutos, así no se toma un lote que todavía se está enviando; Redis Free de Render no persiste, y una con trabajo vivo puede estar esperando el cupo diario y no se toca). Reclama cada una con un update condicional (`attempts + 1`, solo si conserva el estado y los intentos leídos), así un doble clic no duplica correos (el segundo devuelve `requeued: 0`), y las encola por el mismo camino del worker, con token nuevo. 404 si el lote no es del colegio; 409 `IMPORT_NOT_RETRYABLE` si el lote no está `IMPORTED`. `@SensitiveThrottle()`. El botón es de José (HU-39F), aparte |
| S3 · HU-32 | `GET /students/:id/history` | IA, T | `StudentHistoryQuery {page?, pageSize?}` → `PageResult<ChangeHistoryItem>`. Orden fijo, del más reciente al más antiguo. `changedBy` es `{id, displayName, email}`, o `null` si el cambio lo hizo el sistema; `displayName` sigue la misma regla que en `SessionUser` (primer nombre y primer apellido para el estudiante, `null` para admin y superadmin). 404 si el estudiante no es del colegio (decidido por Habith, 21 dic) |
| S3 · HU-34 | `POST /students/graduate` | IA, T | `GraduateStudentsRequest {studentIds}` → `GraduateStudentsResponse {graduated, skipped: GraduateSkippedStudent[]}` (`{studentId, reason: GraduateSkipReason}`). `studentIds` son uuid, de 1 a `MAX_GRADUATE_BATCH` (500) y sin repetidos; si no, 400 `VALIDATION_FAILED`. Solo pasan los de grado 11 con `readyToGraduate`; los demás vuelven en `skipped` con un solo motivo, el primero que cumplan en este orden: `NOT_FOUND`, `ALREADY_ALUMNI`, `INACTIVE`, `NOT_GRADE_11`, `NOT_READY_TO_GRADUATE`. Un id de otro colegio también es `NOT_FOUND` (decidido por Habith, 21 dic) |
| S3 · HU-35 | `PUT /me/student/occupation` | ST (egresado), T | `OccupationRequest {status, studyPlace?, studySince?, workPlace?, workSince?}` → `StudentDetail`. Solo para egresados (`ALUMNI`); si no, 403. Estudio y trabajo van por separado; todos opcionales (pueden ir `null`), lugares de máximo 150 caracteres y fechas `YYYY-MM-DD` no futuras (mismos límites que `CampaignDataUpdate` de HU-44). `status` decide qué pareja se acepta: `STUDYING` solo estudio, `WORKING` solo trabajo, `BOTH` las dos y `NEITHER` ninguna (todo vacío). Un valor en la pareja que no corresponde → 400 `VALIDATION_FAILED` con el error en ese campo. `StudentDetail` trae `occupationStatus`, `studyPlace`, `studySince`, `workPlace` y `workSince` (`null` si no hay dato) para precargar el formulario. Los campos `place`, `since`, `occupationPlace` y `occupationSince` ya no existen (NEXOEDU-458) |
| S3 · HU-43 | `POST /campaigns` | IA, T | `CampaignInput` → 201 `CampaignDetail`. `@SensitiveThrottle()`; 409 `CAMPAIGN_LIMIT_REACHED` si el colegio ya tiene 20 abiertas (§3.4) |
| S3 · HU-43 | `GET /campaigns` · `GET /campaigns/:id` | IA, T | Lista: `PageQuery` → `PageResult<CampaignDetail>`. Detalle: → `CampaignDetail` del colegio actual, o 404 si no existe allí |
| S3 · HU-43 | `PATCH /campaigns/:id` | IA, T | `CampaignPatch` → `CampaignDetail`. Para reabrir o extender, enviar el nuevo `endsAt` (§3.4). 409 `CAMPAIGN_LIMIT_REACHED` al reabrir con 20 abiertas, `CAMPAIGN_ALREADY_STARTED` si se intenta cambiar los criterios tras el inicio o `SYSTEM_CAMPAIGN_LOCKED` si se intenta editar un campo protegido de Graduados |
| S3 · HU-43 | `POST /district-campaigns` | SA | `DistrictCampaignInput` → 201 `CampaignDetail`. Alcance `ALL`, `LOCALITIES` por localidad del colegio o `TENANTS` por ID de colegio |
| S3 · HU-43 | `GET /district-campaigns` · `GET /district-campaigns/:id` | SA | Lista: `PageQuery` → `PageResult<CampaignDetail>`. Detalle: → `CampaignDetail`, o 404 si no existe |
| S3 · HU-43 | `PATCH /district-campaigns/:id` | SA | `DistrictCampaignPatch` → `CampaignDetail`. 409 `CAMPAIGN_ALREADY_STARTED` si se intenta cambiar criterios o alcance tras el inicio |
| S5 · HU-107 | `DELETE /campaigns/:id` · `DELETE /district-campaigns/:id` | IA, T · SA | Sin cuerpo → 204. Elimina un borrador que nunca se publicó y su imagen (ADR 0018). 404 si no existe o es de otro colegio; 409 `CAMPAIGN_NOT_DRAFT` si ya se publicó o `SYSTEM_CAMPAIGN_LOCKED` en Graduados. Audita `CAMPAIGN_DISCARDED` (metadata `{ origin }`). `CampaignDetail.canDiscard` dice si se puede |
| S5 · HU-113 | `POST /campaigns/:id/stages/advance` · `POST /district-campaigns/:id/stages/advance` | IA, T · SA | `AdvanceCampaignStageRequest {fromStage, message, link?, estimatedEndDate?, sendEmail}` → 200 `CampaignDetail`. Pasa a la etapa siguiente. 409 `CAMPAIGN_STAGE_CONFLICT` si no usa etapas, no ha empezado, ya va en la última o `fromStage` no es la actual (así dos clics no saltan una). 404 si no existe o es de otro colegio. Avisa en la campana a los inscritos activos (`CAMPAIGN_NEW`) y, en una distrital, a los admin de los colegios con inscritos; con `sendEmail` manda además `CAMPAIGN_STAGE` a los inscritos. Si el aviso falla, la etapa queda guardada. Audita `CAMPAIGN_STAGE_ADVANCED`. `@SensitiveThrottle()` |
| S5 · HU-114 | `PUT /campaigns/:id/document` (multipart `name`, `instructions?`, `mustReturn`, `dueDate?`, `file?`) · `DELETE /campaigns/:id/document` | IA, T (sin modo soporte) | PUT → 200 `CampaignDetail` con `document`; `file` (PDF) solo es obligatorio la primera vez. DELETE → 204. 400 `FILE_TYPE_NOT_ALLOWED` o `VALIDATION_FAILED`, 413 `FILE_TOO_LARGE`, 409 `CAMPAIGN_DOCUMENT_CONFLICT` (ver §3.4) o `SYSTEM_CAMPAIGN_LOCKED`. Audita `CAMPAIGN_DOCUMENT_UPDATED` |
| S5 · HU-114 | `GET /campaigns/:id/document/file` · `GET /campaigns/:id/document/submissions/:studentId/file` | IA, T (sin modo soporte) | → el archivo, como descarga. 404 si no existe, es de otro colegio o ya se borró. Abrir el de un estudiante audita `CAMPAIGN_DOCUMENT_VIEWED` |
| S5 · HU-114 | `GET /campaigns/:id/document/submissions?status&page&pageSize` | IA, T (sin modo soporte) | `status`: `PENDING`, `IN_REVIEW`, `APPROVED` o `RETURNED`. → `CampaignDocumentReview {pending, inReview, approved, returned, students: PageResult<CampaignDocumentSubmission>}`. Solo inscritos que no están `INACTIVE`, sin datos de contacto |
| S5 · HU-114 | `POST /campaigns/:id/document/submissions/:studentId/review` | IA, T (sin modo soporte) | `ReviewCampaignDocumentRequest {status: 'APPROVED' \| 'RETURNED', reason?}` → 204. `reason` es obligatorio al devolver. 409 `CAMPAIGN_DOCUMENT_CONFLICT` si ya cambió de estado. Avisa al estudiante en la campana (`CAMPAIGN_NEW`) y audita `CAMPAIGN_DOCUMENT_REVIEWED` |
| S3 · HU-76 | `PUT /campaigns/:id/image` · `PUT /district-campaigns/:id/image` (multipart `image`) | IA, T · SA | → 200 `CampaignDetail` con `imageUrl` firmada (o `null`). 413 `FILE_TOO_LARGE` si pasa de `CAMPAIGN_IMAGE_MAX_MB`, 400 `FILE_TYPE_NOT_ALLOWED` si el contenido no es JPG, PNG ni WebP, 400 `VALIDATION_FAILED` si falta el campo `image`, 404 si la campaña no existe o es de otro colegio. Audita `CAMPAIGN_IMAGE_UPDATED` (metadata `{ campaignId }`) |
| S3 · HU-76 | `GET /files/:key?exp&sig` (solo con `STORAGE_PROVIDER=local`) | P (la firma es la autorización) | → la imagen WebP; 404 `NOT_FOUND` si la firma no es válida o ya venció |
| S4 · HU-26 | `GET /school/logo` | IA, ST, T (también sin consentimiento) | → `SchoolLogo {logoUrl}`: URL firmada o `null`. El colegio sale de la membresía |
| S4 · HU-26 | `PUT /school/logo` (multipart `image`) | IA, T | → 200 `SchoolLogo`. Guarda en `logos/<tenantId>/<uuid>.webp`, máximo 512 px por lado y sin EXIF, y borra el logo anterior. Mismos errores que la imagen de campaña (413, 400 `FILE_TYPE_NOT_ALLOWED`, 400 `VALIDATION_FAILED`) y mismo límite `CAMPAIGN_IMAGE_MAX_MB`. Audita `TENANT_LOGO_UPDATED` |
| S5 · HU-89, HU-99 | `GET /school` | IA, ST, T | → `SchoolInfo {name, principalName, address, neighborhood {id, name}, phone, email, website, logoUrl}`: datos públicos de contacto del colegio de la membresía (nunca de un parámetro). `principalName` (HU-108), `address`, `phone`, `email`, `website` y `logoUrl` pueden ser `null`; `logoUrl` es URL firmada. Al estudiante le exige consentimiento. El admin recibe `MySchool`: lo mismo más `daneCode`, `status`, `locality {id, name}` y `createdAt` (también el superadmin en modo soporte). SA sin modo soporte → 403 |
| S5 · HU-99 | `PATCH /school` | IA, T | `UpdateSchoolContactRequest {principalName?, address?, phone?, email?, website?}` → 200 `MySchool`. Solo cambia lo que llegue y `null` borra el dato; mismas validaciones que `PATCH /tenants/:id`. Cualquier otro campo → 400. ST y SA (con o sin modo soporte) → 403. Audita `TENANT_UPDATED` solo con los nombres de los campos, si algo cambió |
| S3 · HU-44 | `GET /me/campaigns` | ST, T | → `MyCampaignCard[]` (sin paginar: son pocas). Solo las campañas abiertas que el estudiante cumple, institucionales de su colegio y distritales de su alcance, con Graduados primero (`EligibilityService.listEligibleCampaigns`) |
| S5 · HU-113 | `GET /me/campaigns/enrollments` | ST, T | → `MyEnrollment[]` (sin paginar), la inscripción más reciente primero. Trae también las campañas cerradas, con `status`, `stages` y `canUpdateData` (si todavía puede completar sus datos). `document` (`MyCampaignDocument`, HU-114) trae el documento de la institución y en qué va, o `null` |
| S5 · HU-114 | `GET /me/campaigns/INSTITUTIONAL/:id/document/file` · `GET /me/campaigns/INSTITUTIONAL/:id/document/submission/file` | ST, T | → el PDF de la institución o lo que subió él mismo, como descarga. 404 si no está inscrito o no hay archivo |
| S5 · HU-114 | `PUT /me/campaigns/INSTITUTIONAL/:id/document/submission` (multipart `file`) | ST, T | → 200 `MyCampaignDocument` en `IN_REVIEW`. 404 si no está inscrito, 400 `FILE_TYPE_NOT_ALLOWED`, 413 `FILE_TOO_LARGE`, 409 `CAMPAIGN_DOCUMENT_CONFLICT` si hoy no lo puede subir. Audita `CAMPAIGN_DOCUMENT_SUBMITTED`. `@SensitiveThrottle()` |
| S3 · HU-44 | `POST /me/campaigns/:origin/:id/enroll` | ST, T | → 200 `MyCampaignCard`. Vuelve a verificar que la campaña está abierta y que la cumple; si no, 404 (también si es de otro colegio o está fuera del alcance). Idempotente: si ya estaba inscrito devuelve la tarjeta igual. `@SensitiveThrottle()` |
| S3 · HU-44 | `PUT /me/campaigns/:origin/:id/data` | ST, T | `CampaignDataUpdate` → 200 `MyCampaignCard` con `enrollmentStatus: 'UPDATED'`. Misma verificación y 404 que `enroll`; si no estaba inscrito, lo inscribe en el mismo paso. Un campo que la campaña no pide responde 400 `VALIDATION_FAILED` con el detalle; documento, nacimiento, nombres o colegio ni siquiera existen en el DTO (400 por `forbidNonWhitelisted`). En una transacción: actualiza al estudiante, `recordChanges` con `source: 'STUDENT_CAMPAIGN'`, marca `data_updated_at = now()` aunque no cambie nada y pasa la inscripción a `UPDATED`. Después, `CampaignNotifier.onEnrollmentCompleted` (HU-45). `email` cambia el correo de contacto del estudiante, no el de inicio de sesión. Ocupación: `occupationStatus`, `studyPlace`, `studySince`, `workPlace`, `workSince`, con los mismos límites y la misma regla por estado que `PUT /me/student/occupation`. `@SensitiveThrottle()` |
| S3 · HU-47 | `GET /campaigns/:origin/:id/follow-up` | IA, T (`INSTITUTIONAL`) · SA (`DISTRICT`) | `CampaignFollowUpQuery` (`page`, `pageSize`, `search` por nombre, `state=missing\|enrolled\|updated`) → `CampaignFollowUp` `{eligible, enrolled, updated, missing, percentUpdated, students: PageResult<CampaignFollowUpStudent>}`. Los conteos son sobre los estudiantes que hoy cumplen los criterios; `missing = eligible − updated` (incluye inscritos sin actualizar). Institucional: solo del colegio del admin (404 si la campaña no es suya). Distrital: suma los colegios activos del alcance, cada uno con su schema, y la fila trae `schoolName`. Orden: colegio, apellidos, nombres |
| S3 · HU-47 | `GET /campaigns/:origin/:id/follow-up.xlsx` | igual que arriba | Mismos filtros sin paginar → Excel (.xlsx, una hoja, `@SensitiveThrottle`; reemplaza a `follow-up.csv`, Habith, 28 dic): colegio, apellidos, nombres, grado, grupo, estado, inscripción, última actualización. En modo soporte (HU-21) responde 403: `@NoContextualAccess()` |
| S3 · HU-46 | `POST /campaigns/:origin/:id/remind` | IA, T (`INSTITUTIONAL`) · SA (`DISTRICT`) | Sin cuerpo → 200 `CampaignReminderResponse { notified, emailsQueued, skippedPendingActivation }`. La API selecciona a quienes aún deben actualizar (`state=missing`). 404 si la campaña no existe o no pertenece al colegio en una petición institucional. Máximo un envío cada 24 h por campaña. 409 `REMINDER_TOO_SOON` con `details: CampaignReminderTooSoonDetails { nextAllowedAt }` en ISO 8601 UTC |
| S4 · HU-98 | `GET /school/district-campaigns` | IA, T | `PageQuery` → `PageResult<SchoolDistrictCampaign>`: distritales publicadas (no borradores) cuyo alcance incluye al colegio de la sesión, con `eligible` y `updated` **solo de ese colegio**. No incluye alcance, criterios ni mensaje de correo |
| S4 · HU-98 | `GET /school/district-campaigns/:id` | IA, T | → `SchoolDistrictCampaign`. 404 si no existe, es un borrador o no alcanza al colegio |
| S4 · HU-98 | `GET /school/district-campaigns/:id/follow-up` | IA, T | `CampaignFollowUpQuery` → `CampaignFollowUp` contando solo el colegio de la sesión (`schoolName: null`). Mismo 404. No hay edición, recordatorio ni exportación para el colegio |
| S3 · HU-50 | `GET /notifications` (`page`, `pageSize`) · `GET /notifications/unread-count` · `POST /notifications/:id/read` | autenticado (cualquier rol, sin `@TenantScoped()`) | `GET /notifications` → `PageResult<NotificationItem>`, la más reciente primero y solo las del usuario autenticado. `GET /notifications/unread-count` → `UnreadCountResponse`. `POST /notifications/:id/read` → 204, idempotente (si ya estaba leída no cambia `read_at`); 404 si no existe o es de otro usuario. `link` solo admite rutas internas que empiezan por `/` (no `//`), sin esquema |
| S3 · HU-16 | `GET /audit-logs` | SA | `ListAuditLogsQuery` de `@nexoedu/shared/audit.ts` → `PageResult<AuditLogItem>`. Orden `createdAt` descendente (no hay `sort` ni `search`). `from` y `to` son fechas `YYYY-MM-DD` de Bogotá, ambas incluidas; `from > to` responde 400 `VALIDATION_FAILED`. `actorEmail` y `tenantName` se buscan aparte porque `audit_logs` no tiene FK. La consulta no se audita |
| S3 · HU-15 | `POST /auth/forgot-password` | P | `ForgotPasswordRequest { email }` → 202 `ForgotPasswordResponse { message }`. Mismo cuerpo exista o no el correo, incluso si el envío falla. `@SensitiveThrottle()`, 429 `RATE_LIMITED` al exceder el límite. Correo inválido → 400 `VALIDATION_FAILED` |
| S3 · HU-15 | `POST /auth/reset-password` | P | `ResetPasswordRequest { token, newPassword }` → 204, sin cuerpo. Token inválido, vencido, reemplazado o usado → 410 `TOKEN_EXPIRED_OR_USED`. Nueva contraseña inválida → 400 `VALIDATION_FAILED` en `newPassword`. `@SensitiveThrottle()` |
| S3 · HU-15 | `POST /auth/change-password` | autenticado | `ChangePasswordRequest { currentPassword, newPassword }` → 204, sin cuerpo. Sesión inválida → 401 `UNAUTHORIZED`. Contraseña actual incorrecta o nueva contraseña inválida → 400 `VALIDATION_FAILED` con detalle en el campo correspondiente |
| S3 · HU-53 | `GET /indicators/school` | IA, T | `IndicatorsQuery` (`from`, `to` `YYYY-MM-DD` de Bogotá, ambas incluidas; por defecto los últimos 90 días; máximo 366; `from > to` → 400 `VALIDATION_FAILED`) → `SchoolIndicators`. Lee solo `school_metrics_daily` del colegio de la membresía (nunca de un parámetro). `latest` y desgloses del último corte del rango; `series` con la fila total por fecha. Sin cortes en el rango → `lastMetricDate: null` y bloques en cero o vacíos. Conteos reales (sin "menos de 5") |
| S3 · HU-53 | `GET /indicators/district` | SA | `DistrictIndicatorsQuery` (lo mismo, más `localityId` y `campaignId` de una campaña distrital; campaña inexistente → 404 `NOT_FOUND`) → `DistrictIndicators`. Lee `district_metrics_daily` y, para la tabla de colegios, `school_metrics_daily` unida a `public.tenants`. Conteos de 1 a 4 → `'LT5'` (`MaskedCount`), también en la tabla de colegios. Con `localityId`, los números son de la localidad de residencia y la tabla de colegios se filtra por la localidad del colegio |
| S3 · HU-53 | `POST /indicators/recalculate` | SA | Sin cuerpo → 202 `RecalculateIndicatorsResponse { metricDate }`; el cálculo sigue en segundo plano (todos los colegios activos y luego el distrito). Si ya hay uno corriendo → 409 `METRICS_RUN_IN_PROGRESS`. `@SensitiveThrottle()` |
| S4 · HU-57 | `GET /indicators/school.xlsx` · `GET /indicators/district.xlsx` | IA / SA | Mismos filtros que su tablero y mismos errores. Excel (.xlsx, una hoja, `@SensitiveThrottle`; reemplaza a los `.csv`, Habith, 28 dic) con las columnas Fecha, Indicador, Desglose, Valor, Categoría y Cantidad: una fila por número, con nombres de catálogo en vez de ids. El distrital agrega las filas por colegio y escribe los conteos de 1 a 4 como "menos de 5" (texto; las demás cantidades van como número) |
| S4 · HU-17 | `POST /auth/mfa/setup` | SA | `MfaSetupRequest { currentPassword }` → 200 `MfaSetupResponse { otpauthUrl }`. Genera un secreto nuevo y lo guarda cifrado con `mfa_enabled_at` en null; si ya había uno sin verificar, lo reemplaza. Contraseña incorrecta → 400 `VALIDATION_FAILED` en `currentPassword`. MFA ya activo → 409 `MFA_ALREADY_ENABLED`. `@SensitiveThrottle()` |
| S4 · HU-17 | `POST /auth/mfa/verify` | SA | `MfaVerifyRequest { code }` → 204, sin cuerpo. Si el código es correcto con el secreto pendiente, pone `mfa_enabled_at` y `mfa_last_used_step` y audita `AUTH_MFA_ENABLED`. Código incorrecto → 400 `VALIDATION_FAILED` en `code` (no 401, para no confundirlo con una sesión vencida). Sin setup previo → 409 `MFA_NOT_SET_UP`; ya activo → 409 `MFA_ALREADY_ENABLED`. `@SensitiveThrottle()` |
| S4 · HU-17 | `POST /auth/login/mfa` | P | `LoginMfaRequest { mfaToken, code }` → `LoginResponse` + cookie. `mfaToken` inválido o vencido → 401 `UNAUTHORIZED` (el front vuelve al login). Código incorrecto, vencido o ya usado → 401 `MFA_CODE_INVALID`, audita `AUTH_MFA_FAILED` y cuenta para las alertas de HU-74. `@SensitiveThrottle()`. 5 códigos errados de la misma cuenta en 15 min → 429 `RATE_LIMITED` sin revisar el código. |
| S4 · HU-21 | `POST /tenants/:id/contextual-access` | SA | `OpenContextualAccessRequest { reason }` (10 a 300 caracteres tras `trim`) → 201 `ContextualAccessSession { tenantId, expiresAt }`. Dura 30 min. Si el superadmin tenía otra sesión abierta (de cualquier colegio) se cierra y queda solo la nueva. 404 `NOT_FOUND` si el colegio no existe; 409 `CONFLICT` si el colegio no está `ACTIVE`; 400 `VALIDATION_FAILED` si el motivo no cumple. Audita `CONTEXTUAL_ACCESS_OPENED` (con el id del colegio, sin el motivo en `metadata`: el motivo queda en `tenant_access_sessions`). `@SensitiveThrottle()` |
| S4 · HU-21 | `DELETE /contextual-access` | SA | Sin cuerpo → 204. Cierra la sesión abierta del superadmin (`closed_at`); si no tiene ninguna, igual responde 204 (idempotente) |
| S4 · ADR 0017 | `GET /me/exit-requests` | ST, T | → `MyExitRequestsResponse { canRequest, requiresGuardian, items }`, de la más reciente a la más antigua. `canRequest` es `false` si hay una pendiente o si no está `ACTIVE`. 404 si no hay perfil |
| S4 · ADR 0017 | `POST /me/exit-requests` | ST, T | `CreateExitRequest { kind, reason, guardian? }` → 201 `MyExitRequestItem`. `guardian` es obligatorio si es menor y no se admite si es mayor (400 `VALIDATION_FAILED`). Ya hay una pendiente → 409 `EXIT_REQUEST_ALREADY_OPEN`; no está activo → 409 `STUDENT_NOT_WITHDRAWABLE`. Avisa en la página a los admins del colegio. `@SensitiveThrottle()` |
| S4 · ADR 0017 | `POST /me/exit-requests/:id/cancel` | ST, T | Sin cuerpo → 204. De otro estudiante → 404; ya respondida o cancelada → 409 `EXIT_REQUEST_NOT_PENDING` |
| S4 · ADR 0017 | `GET /exit-requests` | IA, T | `ListExitRequestsQuery` (`page`, `pageSize`, `status`) → `PageResult<ExitRequestItem>`. Orden fijo: pendientes primero, luego de la más reciente a la más antigua. En modo soporte responde 403 (`@NoContextualAccess()`), igual que las tres filas siguientes |
| S4 · ADR 0017 | `POST /exit-requests/:id/accept` | IA, T | Sin cuerpo → 204. Retira al estudiante (§3.2.1) en una sola transacción y le avisa por correo. De otro colegio → 404; ya cerrada → 409 `EXIT_REQUEST_NOT_PENDING` |
| S4 · ADR 0017 | `POST /exit-requests/:id/reject` | IA, T | `RejectExitRequest { note }` (obligatoria, máx. 500) → 204. El colegio puede rechazar por cualquier motivo (Habith, 27 dic). El estudiante sigue activo, lee la respuesta en la página y en el correo, y puede volver a pedirlo |
| S4 · ADR 0017 | `POST /students/:id/withdraw` | IA, T | `WithdrawStudentRequest { kind, reason }` → 204. Retiro directo, sin petición. Egresado o ya retirado → 409 `STUDENT_NOT_WITHDRAWABLE`; con una petición pendiente → 409 `EXIT_REQUEST_ALREADY_OPEN` (se responde esa primero) |
| S4 · ADR 0017 | `POST /students` y `POST /imports` (cambio) | IA, T | Un documento que otro colegio ya retiró **no** es un duplicado: se matricula con el mismo usuario (en la carga cuenta como `CREATE`). Si sigue activo en otro colegio, 409 `STUDENT_DOCUMENT_TAKEN` (o error de la fila) con "Este estudiante sigue activo en otro colegio. Pide que lo retiren primero.", sin decir cuál. Si el tipo de documento o la fecha de nacimiento no coinciden, se rechaza (en la carga, `STUDENT_DATA_MISMATCH`) |

Las campañas se cierran con `PATCH` y `status: 'CLOSED'`. **Solo se eliminan los borradores** (HU-107, ADR 0018), y una campaña publicada no puede volver a `DRAFT` (400 `VALIDATION_FAILED`). Las altas aceptan `DRAFT` o `ACTIVE`, incluido el inicio programado. Cada `CampaignDetail` incluye `origin`, `isSystemCampaign` e `imageUrl` (nula mientras no haya una portada disponible). Solo Graduados lleva `endsAt: null`. En ambas listas, `search` busca por título y `sort` acepta `createdAt`, `startsAt` y `title` (anteponer `-` para descendente). El orden por defecto es `-createdAt`.

**Recordatorios (HU-46).** El servidor usa el correo de inicio de sesión y solo avisa a cuentas `ACTIVE`. `notified` cuenta los avisos in-app creados y `emailsQueued` los correos encolados. El envío directo sin Redis no suma a `emailsQueued`. `skippedPendingActivation` cuenta a quienes quedaron fuera porque su cuenta está pendiente de activación. Si falla la creación de avisos in-app, responde 500 `INTERNAL_ERROR` y se puede reintentar. La reserva de 24 h se toma antes de insertar los avisos y se restaura si falla su transacción. Después se procesa un correo por destinatario. Redis reintenta cada correo en la cola; el envío directo registra el fallo y continúa.

**Acceso contextual (HU-21).** Mientras la sesión está vigente, el front manda `X-Tenant-Id: <tenantId>` en cada petición. El `TenantGuard` la acepta solo si el usuario es `SUPER_ADMIN`, tiene una sesión vigente (no cerrada y sin vencer) para ese colegio y el método es GET; entonces pone `accessMode = CONTEXTUAL_ACCESS`, y la auditoría registra al superadmin como actor con ese modo. Sin sesión o con la sesión vencida → 403 `FORBIDDEN`; un método distinto de GET en modo contextual → 403 `FORBIDDEN`. Cada consulta en modo soporte se audita como `CONTEXTUAL_ACCESS_REQUEST` con el colegio, el método y el patrón de la ruta (sin ids ni query), sin datos personales; si la auditoría falla, se deniega. Para los demás roles la cabecera se ignora y el colegio sigue saliendo de la membresía. Al vencer, el front quita el banner y deja de mandar la cabecera. Para llegar al `TenantGuard`, el `RolesGuard` deja pasar al superadmin con las condiciones de §5.1 (decidido por Habith, 22 dic). Sesión de otro colegio o colegio inactivo → 403 `FORBIDDEN`. **Las exportaciones con datos personales quedan fuera del modo soporte**: `GET /imports/:id/errors.xlsx` y `GET /campaigns/INSTITUTIONAL/:id/follow-up.xlsx` llevan el decorador `@NoContextualAccess()` y responden 403 `FORBIDDEN` en modo contextual. Toda exportación nueva con datos personales lleva el mismo decorador. En modo soporte, el front oculta esos botones de descarga (HU-21F).

**Restablecimiento por correo (HU-15).** La solicitud válida devuelve `{ "message": "Si el correo corresponde a una cuenta activa, recibirás un enlace para restablecer tu contraseña." }`. Para una cuenta activa se emite un token `PASSWORD_RESET` de un solo uso y una hora de vigencia. Un enlace nuevo reemplaza el anterior.

- Al completar el restablecimiento, la misma transacción guarda el hash Argon2id, marca el token como usado, invalida los demás enlaces de restablecimiento del usuario y revoca todos sus refresh tokens. Los JWT de acceso ya emitidos conservan su fecha de vencimiento original y expiran por sí solos en un máximo de 15 minutos con la vigencia configurada en §5. La web lleva al usuario a `/login` para abrir una nueva sesión.
- Si la nueva contraseña incumple la política de §5, el enlace sigue disponible mientras esté vigente. En el cambio autenticado se verifica la contraseña actual, se invalidan los enlaces de restablecimiento pendientes y se revocan las demás sesiones, conservando la de la petición.

Límites de peticiones (HU-12): login 5/min por IP+correo; recuperación, activación, inscripción, importación y exportación con límites propios en `THROTTLE_*`.

**Pendientes de la carga masiva (HU-39).** No frenan el back.

- **Pantalla (José, HU-39F):** `GET /imports/:id` trae `stalled`. Cuando es `true`, el lote sigue en `VALIDATING` o `IMPORTING` pero su trabajo se perdió de la cola: la pantalla deja de mostrar solo el avance y ofrece "Intentar de nuevo" (`POST /imports/:id/retry`), igual que en un lote `FAILED` con `failureReason = WORKER_ERROR`.
- **Borrado de datos (Jorge):** un lote `FAILED` con `WORKER_ERROR` conserva `file_data` o sus `import_rows` para poder reintentarlo, y hoy nada los borra si nadie lo reintenta. Son datos de menores; el plazo está sin decidir (`docs/context/DEBT.md`).

---

## 7. Servicios internos (lo que un módulo le ofrece a otro)

| Servicio | Firma | Creado en | Lo usan |
|---|---|---|---|
| `AuditService` | `log(entry: { action: AuditAction; entityType?: string; entityId?: string; tenantId?: string \| null; actorUserId?: string \| null; metadata?: Record<string, unknown> }): Promise<void>` — toma actor, IP, `correlationId` y `accessMode` del `RequestContext`; `actorUserId` opcional solo para casos sin sesión (login fallido con un correo existente). Nunca guarda contraseñas, tokens ni datos personales en `metadata`. | S1 · HU-12 (mínimo) · S3 · HU-16 (completo) | auth, tenants, students, imports, campaigns |
| `AuditAction` | Vive en `@nexoedu/shared/audit.ts`. `'AUTH_LOGIN' \| 'AUTH_LOGIN_FAILED' \| 'AUTH_LOGOUT' \| 'AUTH_REFRESH_REUSE' \| 'TENANT_CREATED' \| 'TENANT_UPDATED' \| 'TENANT_DEACTIVATED' \| 'TENANT_REACTIVATED' \| 'TENANT_LOGO_UPDATED' \| 'ADMIN_INVITED' \| 'ADMIN_DEACTIVATED' \| 'ADMIN_REACTIVATED' \| 'STUDENT_INVITED' \| 'STUDENT_PROFILE_VIEWED' \| 'STUDENT_VIEWED' \| 'STUDENT_CREATED' \| 'STUDENT_UPDATED' \| 'STUDENTS_GRADUATED' \| 'IMPORT_CONFIRMED' \| 'IMPORT_RETRIED' \| 'CAMPAIGN_IMAGE_UPDATED' \| 'CAMPAIGN_DISCARDED' \| 'CAMPAIGN_STAGE_ADVANCED' \| 'CAMPAIGN_DOCUMENT_UPDATED' \| 'CAMPAIGN_DOCUMENT_SUBMITTED' \| 'CAMPAIGN_DOCUMENT_VIEWED' \| 'CAMPAIGN_DOCUMENT_REVIEWED' \| 'CAMPAIGN_DOCUMENTS_PURGED' \| 'METRICS_RECALCULATED' \| 'CONSENT_GIVEN' \| 'CONSENT_POLICY_UPDATED' \| 'CROSS_TENANT_DENIED' \| 'CONTEXTUAL_ACCESS_OPENED' \| 'CONTEXTUAL_ACCESS_CLOSED' \| 'CONTEXTUAL_ACCESS_REQUEST' \| 'EXIT_REQUEST_CREATED' \| 'EXIT_REQUEST_CANCELLED' \| 'EXIT_REQUEST_REJECTED' \| 'STUDENT_WITHDRAWN' \| 'STUDENT_REENROLLED' \| 'MAIL_FAILED' \| …` (se agregan en el PR que los usa) | S1 | |
| `MailService` | `send(message: { to: string; template: MailTemplate; data: Record<string, string> }, options?: { jobId?: string }): Promise<void>` — por defecto **encola** (sin Redis envía directo y lanza si el proveedor falla); el adaptador lo elige `MAIL_PROVIDER` (`console` \| `smtp` \| `brevo`). `getPendingCount(): Promise<number>` (en cola o reprogramados por el límite diario) · `getFailedCount(): Promise<number>` (agotaron los 3 intentos); ambos 0 sin Redis. `sendReminder(message, jobId): Promise<boolean>` encola un recordatorio con una clave determinista por campaña, usuario y fecha de Bogotá y devuelve `true`; en modo directo devuelve `false` tras enviar. Detalle en `docs/mail.md`. `hasJob(jobId): Promise<boolean>` dice si la cola todavía tiene ese trabajo por salir (false sin Redis, o si no existe, terminó o falló). `registerTemplateHooks(template, { prepare?(data): Promise<Record<string, string> \| null>, onSent?(data), onSkipped?(data), onAttemptFailed?(data), onFailed?(data) })` (S3 · HU-39, decidido por Habith el 21 dic): `prepare` corre en el worker **después** de revisar el cupo diario y justo antes de renderizar, así el token de `STUDENT_INVITATION` se emite cuando el correo sale y no vence en la cola; sin Redis corre dentro de `send()`. Antes de emitir vuelve a revisar la cuenta y la membresía (tablas de `public`, comparando el colegio con el `tenantId` del trabajo): si devuelve `null` (la cuenta ya no está `PENDING_ACTIVATION` o ya no es estudiante de ese colegio) el correo se omite sin reintentar ni auditar `MAIL_FAILED` y se llama `onSkipped` (la invitación queda `SKIPPED`). `onSent` avisa que el proveedor lo aceptó (no que se entregó); si una entrega falla (`onAttemptFailed`) se cierra el token recién emitido, como hace hoy `OneTimeTokenService.issue()` con `deliver` (el siguiente intento emite uno nuevo); `onFailed` solo al agotar los reintentos. La firma de `issue()` no cambia (la usa la recuperación de contraseña). El trabajo de `STUDENT_INVITATION` viaja sin enlace, solo con `tenantId`, `userId` y `batchId` opcional; los trabajos viejos que ya traen `activationUrl` se entregan tal cual, sin `prepare`. El reenvío individual (`POST /students/:id/resend-invitation`) usa el mismo camino y valida `PENDING_ACTIVATION` **antes de encolar**, así sigue respondiendo 410 a una cuenta ya activa (revisado con Daniel, 21 dic). `prepare` y `onAttemptFailed` los registra el módulo de activación (auth). Una plantilla admite varios registros (imports agrega sus `onSent`/`onSkipped`/`onFailed` de `STUDENT_INVITATION`), pero un solo `prepare`; un aviso que falla solo queda en el log. | S1 · HU-22 (interfaz + `console`) · S2 · HU-49 (smtp, brevo, cola, límite diario) · S3 · HU-39 (hooks por plantilla) | auth, provisioning, students, imports, campaigns, alerts |
| `MailTemplate` | `'ADMIN_INVITATION' \| 'STUDENT_INVITATION' \| 'PASSWORD_RESET' \| 'CAMPAIGN_CONFIRMATION' \| 'CAMPAIGN_REMINDER' \| 'CAMPAIGN_STAGE' \| 'SECURITY_ALERT' \| 'EXIT_REQUEST_REJECTED' \| 'STUDENT_WITHDRAWN' \| 'STUDENT_REENROLLED'` | S1/S2 · S4 (ADR 0017) | |
| `OneTimeTokenService` | `issue(userId, purpose, ttl, deliver?): Promise<string>` (devuelve el token en claro una sola vez; invalida los anteriores del mismo propósito. Si se pasa `deliver(token)` y falla, cierra solo el token recién emitido) · `consume(token, purpose): Promise<userId>` · `hasValid(userId, purpose): Promise<boolean>` · `revokeAll(userId, purpose): Promise<void>` (cierra los enlaces vigentes) | S1 · HU-22 | activación, recuperación |
| `TenantMigrator` | `migrateSchema(schemaName): Promise<MigrationReport>` · `migrateAll(): Promise<MigrationReport[]>`, con `MigrationReport = { schemaName, result: 'APPLIED' \| 'SKIPPED' \| 'FAILED', appliedMigrations: string[], error: string \| null }`. Si la migración falla, **devuelve** `result: 'FAILED'` (no lanza); solo lanza si el nombre es inválido o ningún colegio tiene ese schema. Se obtiene importando `TenantMigrationsModule` (`src/tenant-platform/migrations/`), que no está en `AppModule` y necesita `DIRECT_URL` | S1 · HU-08 | provisioning, runner CLI |
| `ProvisioningService` | `provision(tenantId): Promise<void>` idempotente; pasos: `createSchema → migrate → grantRuntimeAccess (da `USAGE` al rol `nexoedu_runtime` si existe; HU-73) → inviteAdmin → markActive`. La migración tenant crea Graduados (S3 · HU-43). Nunca lanza: si un paso falla deja `status=ERROR` y en `provisioning_error` un mensaje fijo por paso (`PROVISIONING_ERROR_MESSAGES`, sin SQL ni URLs); el detalle va al log. `inviteAdmin` se salta si el admin ya activó su cuenta o ya tiene un enlace vigente, así el reintento no manda otro correo. Crea el schema con `DIRECT_URL` | S1 · HU-22 | tenants |
| `CatalogService` | `getAll()` (cacheado en memoria) · `assertValid({documentTypeCode?, genderCode?, gradeCode?, localityId?, neighborhoodId?})` lanza 400 si un código no existe o el barrio no es de la localidad | S0 · HU-07 (Daniel; datos de Oscar) | students, imports, tenants |
| `StudentIdentityService` | `findTakenDocument(documentNumber): Promise<TakenDocument \| undefined>` · `findTakenDocuments(numbers: readonly string[]): Promise<TakenDocument[]>`, con `TakenDocument = { documentNumber, tenantId, userId, released? }`: `released` llega solo si su colegio ya lo retiró, y entonces se puede volver a matricular (ADR 0017) · `isEmailTaken(email): Promise<boolean>` · `findTakenEmails(emails: readonly string[]): Promise<{ email: string; userId: string }[]>`. Exportado por `StudentsModule`. Recibe valores normalizados y lee solo coincidencias de `public.student_profiles` y `public.users`. El colegio de cada documento se usa internamente para clasificar las filas de importación. La escritura la hace `PublicIdentityWriter` | S2 · HU-27 | students, imports |
| `PublicIdentityWriter` | `createStudentIdentity(tx, input): Promise<{ userId: string }>` · `createManyStudentIdentities(tx, inputs[])` · `closeStudentIdentity(tx, userId, 'TRANSFER' \| 'WITHDRAWN'): Promise<boolean>` · `reopenStudentIdentity(tx, …)` (S4 · ADR 0017) · `updateStudentDocument(tx, userId, document)` · `updatePendingEmail(tx, userId, email)` (S5 · HU-103). Escribe `users`, `tenant_memberships` y `student_profiles` con `$executeRaw` (plantilla etiquetada) dentro de la transacción del cliente del colegio (ADR 0008). Vive en `src/modules/students/public-identity.writer.ts` | S2 · HU-38 (T2.1) | students (HU-27), imports (HU-38) |
| `StudentReenrollmentWriter` | `reenroll(tx, { data, taken, source, changedByUserId })`: matricula a alguien que otro colegio ya retiró, con su mismo usuario. Se llama dentro de la transacción del alta o de la carga | S4 · ADR 0017 | students, imports |
| `TenantContextService.forget(userId)` | Olvida la membresía guardada en memoria (30 s) para que un retirado pierda el acceso de inmediato. Con más de una instancia de la API, las demás tardan hasta 30 s | S4 · ADR 0017 | exit-requests |
| `StudentHistoryService` | `recordChanges(tx, { studentId, before, after, fields, source, changedByUserId })` usando la función pura `diffStudent(before, after, fields): FieldChange[]` (`fields` = los campos que se comparan; `changedByUserId` es `null` si lo hace el sistema). Se llama dentro de la transacción de quien modifica al estudiante y `students.data_updated_at` se actualiza solo si hubo cambios reales | S2 · HU-32 | students, campaigns, imports |
| `getFreshnessLight(lastUpdate: Date \| null, today: Date): 'GREEN' \| 'YELLOW' \| 'RED'` | función pura en `@nexoedu/shared` (≤90 verde, 91–180 amarillo, >180 o nunca rojo) | S2 · HU-33 | students, indicators, web |
| `QueueService` / colas BullMQ | colas `mail`, `imports`, `metrics`, `reminders`. Si Redis no está, la API arranca, avisa en el log y el correo se envía directo. | S2 · HU-04 · S3 · HU-39 | mail, imports, indicators |
| `NotificationsService` | `notify(userId, { type, title, body, link?, tenantId? }): Promise<void>` · `notifyMany(userIds, { type, title, body, link?, tenantId? }): Promise<number>` (devuelve cuántas creó). `listRemindedSince(userIds, since): Promise<Set<string>>` (S4 · HU-51: quiénes ya recibieron un `CAMPAIGN_REMINDER` desde esa fecha). `tenantId?: string \| null`: `null` (o sin él) para notificaciones del superadmin o sin colegio; quien llama lo toma del `RequestContext`. `notifyMany` quita ids repetidos, no hace nada si la lista queda vacía e inserta en bloque con `createMany` en lotes de 1.000 dentro de una transacción, sin cola (decidido por Habith el 15 dic: con ~2.000 elegibles son 2 consultas; la firma no cambia si algún día pasa a cola). Vive en `src/modules/notifications/` | S3 · HU-50 | campaigns, imports |
| `CampaignsService.findSummaries(ids, includeInstitutional)` | título, origen, inicio, cierre y estado de campañas por id; las institucionales solo del colegio de la petición | S3 · HU-53 | indicators |
| `EligibilityService` | `listEligibleCampaigns(studentId)` (una sola consulta, colegio de la petición; devuelve institucionales y distritales abiertas con `enrollmentStatus`, Graduados primero) · `countEligible(criteria, schemaName?)` · `listEligibleStudentIds(criteria, schemaName?)` (sin `schemaName` usan el colegio de la petición; las distritales lo pasan para recorrer cada colegio del alcance) · función pura `isEligible(student, criteria, today)` en `eligibility.rules.ts` | S3 · HU-42 | campaigns, indicators |
| `tenantSql(schemaName)` | Helper en `src/tenant-platform/` que valida `^tenant_[0-9a-f]{12}$` y devuelve el identificador citado (`Prisma.raw`) para usar dentro de `$queryRaw` etiquetado. Única forma permitida de poner un schema en SQL crudo. | S1 · HU-19 | elegibilidad, métricas, seguimiento |
| `CampaignNotifier` | `onEnrollmentCompleted(enrollment)`: al pasar a `UPDATED`, encola `CAMPAIGN_CONFIRMATION` con el título y `emailMessage` de la campaña y, si usa etapas, la que sigue (HU-113). Usa el correo de inicio de sesión. Un fallo de correo no revierte la inscripción | S3 · HU-45 | inscripción (HU-44) |
| `StorageService` | `put(key, data: Buffer, contentType): Promise<void>` · `getSignedUrl(key): Promise<string>` · `delete(key): Promise<void>`; adaptador por `STORAGE_PROVIDER` (`local` \| `s3`). Solo el adaptador `s3` importa el SDK de AWS (ADR 0012/0016) | S3 · HU-76 | campaigns |
| `AlertService` | `recordSecurityEvent(type: SecurityEventType): Promise<void>` con `SecurityEventType = 'LOGIN_FAILED' \| 'CROSS_TENANT_DENIED' \| 'SERVER_ERROR' \| 'MAIL_FAILED'`. Cuenta el evento en una ventana deslizante y envía `SECURITY_ALERT` a `ALERT_EMAIL_TO` al pasar el umbral (pausa de 30 min por tipo). **Nunca lanza**: sus errores van al log. | S3 · HU-74 | auth, tenant guard, filtro de errores, mail (`MAIL_FAILED`) |

Transacción todo o nada entre `public` y el schema del colegio (HU-27, HU-38): como son dos clientes Prisma, se usa **un solo cliente** para la transacción: el cliente del colegio con SQL calificado a `public` mediante `$executeRaw` con plantilla etiquetada para `users`, `tenant_memberships` y `student_profiles`, encapsulado en `PublicIdentityWriter`. Lo fija el ADR 0008 (T2.1, lunes 21 de diciembre, antes de que arranque HU-27). No se usa compensación (crear en public y borrarlo si falla el colegio) porque deja basura si el proceso muere a mitad.

### 7.1 Traspasos entre dueños (reparto S2-S4 del 14 dic)

Cuando una HU arranca sobre lo que dejó otra persona, el punto de entrega es **un servicio exportado o un estado de datos ya mergeado en `develop`**, nunca código a medias. Quien recibe solo llama a lo que está en la tabla de §7 (o en la fila de §6.2). Si le falta algo, se lo pide al dueño para que lo exporte; no lo copia ni lo modifica. El detalle de cada traspaso, con fechas, está en la sección "Traspasos" de `sprint-2.md`, `sprint-3.md` y `sprint-4.md`.

| Entrega | Dueño | Qué entrega (contrato) | Quién arranca desde ahí |
|---|---|---|---|
| HU-27 (S2) | Daniel | `StudentIdentityService` exportado por `students` | HU-37 y HU-38 (Jorge) |
| HU-37 (S2) | Jorge | Lote en `import_batches` con `status = VALID` y filas normalizadas en `import_rows` (las de actualización marcadas, ADR 0014) | HU-38 (Jorge desde el 16 dic) |
| HU-38 (S2) | Jorge (16 dic; era de Oscar) | Confirmación en un método del servicio de imports que recibe el id del lote (sin lógica en el controller) | HU-39 (Jorge, S3, la pasa a la cola) |
| HU-14 (S2, hecha) | Daniel | `OneTimeTokenService.issue` y envío de invitación (#107) | HU-24 (Oscar) |
| HU-27/28/29 (S2) | Daniel | Módulo `students` (servicio, repositorio, `PATCH /students/:id`) | HU-34, HU-35 y el endpoint de HU-32 (Oscar, S3), que agregan métodos nuevos sin cambiar los existentes |
| HU-32 base (S2) | Oscar | `StudentHistoryService.recordChanges` | HU-29 (Daniel), HU-38 (Jorge), HU-34/35 y el endpoint de HU-32 (Oscar), HU-44 (Habith) |
| HU-50 (S3) | Oscar | `NotificationsService` (`notify`, `notifyMany`) | HU-43 y HU-46 (Daniel), HU-39 (Jorge), que solo lo llaman |
| HU-24 (S2) | Oscar | Endpoints de admins en el módulo `tenants` | HU-25 (Oscar, S3) |
| HU-53 (S3) | Jorge | `GET /indicators/school` y `/district`, `SchoolIndicators` y `DistrictIndicators` | HU-54 y HU-55 (José), HU-57 (Oscar) |
| HU-42/47 (S3) | Habith | `listEligibleStudentIds`, seguimiento con `state=missing` | HU-51 (Oscar, S4) |
| Módulo auth (S1-S3) | Daniel | Login, refresh y guards | HU-17 (Jorge, S4), que agrega el paso de MFA del superadmin sin cambiar el resto; Daniel revisa el PR |
| Todo contrato de back (S2-S4) | El dueño del back | Tipos en `@nexoedu/shared` y fila en §6.2, mergeados el primer día del sprint | La HU F (José) con datos simulados y `// TODO(Tn.x)` |

---

## 8. Front: contratos

- `lib/api/client.ts` [S1 · HU-60]: `apiFetch<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T>`. Antepone `/api`, agrega `Authorization: Bearer` desde la sesión, manda `credentials: 'same-origin'`; ante 401 intenta **una** vez `POST /api/auth/refresh` y repite; si falla, limpia la sesión y redirige a `/login`. Los errores se lanzan como `ApiError { status, code: ErrorCode, message, details, correlationId }`.
- `lib/api/errors.ts`: `toastApiError(error)` muestra `message` (ya viene en español) con `sonner`.
- `lib/auth/session.tsx` [S1 · HU-13]: `SessionProvider`, `useSession(): { user: SessionUser | null; status: 'loading' | 'authenticated' | 'anonymous'; login(); logout(); startSession(response: LoginResponse) }`. `startSession` [S2 · HU-14F] ya existe dentro del provider y se expone para las pantallas que reciben una sesión sin pasar por el login: la activación (`POST /auth/activate` devuelve `LoginResponse`) y el consentimiento (después de `POST /consents` se llama `renewSession()` y su respuesta va a `startSession`, para que `user.mustConsent` quede al día). [S4 · HU-17F] `login()` devuelve el `SessionUser`, o el `MfaChallengeResponse` sin abrir sesión: ahí la web pasa a `/login/mfa`, y la respuesta de `POST /auth/login/mfa` va a `startSession`.
- Barrido al iniciar sesión [S5 · HU-111F]: `playLoginSweep()` de `lib/auth/login-sweep.ts` cumple su promesa cuando la pantalla ya está tapada y ahí se navega; `LoginSweep` (una sola vez, en `main.tsx`) lo dibuja. Lo llaman `/login`, `/login/mfa`, el final de `/account/mfa/setup` cuando venía del login y la activación de la cuenta; nunca el refresh. Con "reducir movimiento" se cumple de una sin animar.
- Archivos: para **subir** se usa `apiFetch(path, { method: 'POST' | 'PUT', body: formData })` sin `json` ni `Content-Type` (lo pone el navegador). Para **descargar** (plantilla, `errors.xlsx`, Excel de seguimiento e indicadores) se usa `apiDownload(path): Promise<void>` [S2 · HU-40] en `lib/api/client.ts`: pide con el token y la misma renovación ante 401 que `apiFetch`, convierte la respuesta en `Blob` y dispara la descarga con el nombre de `Content-Disposition`. Un `<a href="/api/...">` no sirve porque esas rutas piden el access token en la cabecera.
- Consentimiento [S2 · HU-31F]: `RequireAuth` manda a `/consent` a todo estudiante con `user.mustConsent`, y si una petición responde 403 `CONSENT_REQUIRED` (por ejemplo, el colegio publicó otra política con la app abierta) el front también navega a `/consent`.
- Guía corta de estas decisiones, con su motivo, para el front: [`guia-frontend.md`](guia-frontend.md).
- Datos con **TanStack Query**. Llaves: `['tenants', params]`, `['tenant', id]`, `['students', params]`, `['student', id]`, `['me']`, `['catalogs']`, `['imports']`, `['campaigns', params]`, `['notifications']`, `['indicators', scope, params]`.
- Formularios: `react-hook-form` + `zod`; los mensajes de error en español.
- Estilos: Tailwind v4 (`@tailwindcss/vite`) con tokens en `src/index.css` (`@theme`), componentes base de shadcn/ui en `components/ui/`. **Nunca** `dangerouslySetInnerHTML` ni `innerHTML`.
- Seguridad (HU-13): `vercel.json` (pruebas) y `nginx/default.conf.template` (Docker/Alcaldía) envían las **mismas** cabeceras: `Content-Security-Policy` sin `unsafe-inline` para scripts, `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`, `object-src 'none'`, `X-Content-Type-Options`, `Referrer-Policy`. El build de Vite no mete scripts en línea, así que no hace falta nonce.
- Rutas: React Router en modo datos (`createBrowserRouter` en `src/router.tsx`). Navegación con `<Link>`/`useNavigate`, parámetros con `useParams` (por ejemplo `/activate/:token`).
- Gráficas: Recharts [S4]. Mapa: Leaflet + react-leaflet con GeoJSON local [S4]. Las teselas públicas de OpenStreetMap exigen la atribución visible, no permiten descargas masivas ni uso offline y no tienen garantía de servicio ([política de uso](https://operations.osmfoundation.org/policies/tiles/)). Sirven para pruebas y la demo; antes de producción se revisa con la Alcaldía si usa sus propias teselas o un proveedor.

---

## 9. Variables de entorno (registro acumulado)

Toda variable nueva: se lee **solo** en `src/config/env.ts` (API) o, en la web, en `vite.config.ts`/plantilla de nginx (las del proxy) o `src/config/env.ts` (las `VITE_*`, que quedan públicas en el bundle), se documenta en el `.env.example` correspondiente, en `render.yaml` (si aplica) y en esta tabla, todo en el mismo PR.

**Valores de ejemplo en producción (S4 · HU-75):** con `NODE_ENV=production`, la API, el seed y el runner de colegios no arrancan si `DATABASE_URL`, `DIRECT_URL`, `REDIS_URL`, `JWT_ACCESS_SECRET`, `MFA_ENCRYPTION_KEY`, `STORAGE_SIGNING_SECRET`, `BREVO_API_KEY`, `SEED_SUPERADMIN_PASSWORD` o `DEMO_SEED_PASSWORD` traen un valor de ejemplo (`…change-before-deploy`, `CHANGE_ME…` o la clave local `nexoedu` de Postgres). El error dice qué variable es, nunca su valor.

| Variable | App | Desde | Ejemplo / valor por defecto | Nota |
|---|---|---|---|---|
| `PORT` | api | S0 | `3001` | |
| `NODE_ENV` | api (la web es estática y solo lo usa Vite al compilar) | S0 | `production` en Render y Alcaldía | |
| `DATABASE_URL` | api | S0 | pooler de transacciones (6543) en Supabase | En S2 (HU-73) usa el rol `nexoedu_runtime` |
| `DIRECT_URL` | api (CLI y provisioning) | S0 | pooler de sesión (5432) en Supabase | Lo usan las migraciones y, desde S1, `TenantMigrator`/provisioning dentro de la API (crear schemas). Nunca para clientes de colegio (el pooler de sesión de Supabase solo admite 15 conexiones). Es el rol que migra: `postgres` en Supabase y `nexoedu_migrator` en la Alcaldía (HU-73, ADR 0009) |
| `CORS_ORIGINS` | api | S0 | `https://nexoedu-ashen.vercel.app` | Comodín `*` solo cubre `[a-z0-9-]` (HU-12) |
| `SWAGGER_ENABLED` | api | S0 | `true` en pruebas, `false` en producción | |
| `SWAGGER_USER`, `SWAGGER_PASSWORD` | api | S0 · HU-02 | — | Obligatorias si Swagger está encendido en `production` |
| `API_URL` | web | S0 | `http://localhost:3001` (local), `http://api:3001` (Docker) | Destino del proxy `/api` en Vite y nginx. No llega al navegador. En Vercel no existe: el destino está en `vercel.json` |
| `SEED_SUPERADMIN_EMAIL`, `SEED_SUPERADMIN_PASSWORD` | api (seed) | S1 · HU-10 | — | Solo para `db:seed`; nunca valores de ejemplo en producción |
| `JWT_ACCESS_SECRET` | api | S1 · HU-10 | ≥32 caracteres | Obligatorio al arrancar. En `production` se rechaza el valor de `.env.example` |
| `JWT_ISSUER`, `JWT_AUDIENCE` | api | S1 | `nexoedu-api`, `nexoedu-web` | |
| `JWT_ACCESS_TTL_SECONDS` | api | S1 | `900` | |
| `REFRESH_TOKEN_TTL_DAYS` | api | S1 | `7` | |
| `COOKIE_SECURE` | api | S1 | `true` (solo `false` en local http) | |
| `TRUST_PROXY` | api | S1 · HU-12 | `3` en Render, `2` en la Alcaldía | Cuántos proxies hay delante de la API, para leer la IP real. En la Alcaldía son dos nginx: el proxy y el de la web (ADR 0010) |
| `PROXY_SHARED_SECRET` | api y Vercel | S4 · HU-12 | ≥32 caracteres, igual en ambos | Opcional, solo en pruebas. Vercel la manda en `x-nexoedu-proxy-secret` y la API solo entonces toma la primera IP de `x-forwarded-for`. Vacía en local y en la Alcaldía |
| `THROTTLE_LOGIN_PER_MINUTE` | api | S1 · HU-12 | `5` | Intentos de login por minuto para una misma IP y correo |
| `THROTTLE_SENSITIVE_PER_MINUTE` | api | S1 · HU-12 | `10` | Por IP, para recuperación, activación, inscripción, importación y exportación (`@SensitiveThrottle()`). Además hay un límite global fijo de 100/min por IP |
| `TENANT_DB_POOL_MAX` | api | S1 · HU-19 | `2` | Conexiones por cliente de colegio. Ojo con el total: `TENANT_DB_POOL_MAX × TENANT_CLIENT_CACHE_SIZE` (40 con los valores por defecto) tiene que caber en el pooler de transacciones |
| `TENANT_CLIENT_CACHE_SIZE` | api | S1 · HU-19 | `20` | Clientes de colegio abiertos a la vez; al pasarse se cierra el menos usado |
| `WEB_BASE_URL` | api | S1 · HU-22 | `https://nexoedu-ashen.vercel.app` | Para armar enlaces de correo |
| `MAIL_PROVIDER` | api | S1 | `console` · `smtp` (S2) · `brevo` (S2) | |
| `MAIL_FROM` | api | S2 · HU-49 | `NexoEdu <no-reply@…>` | |
| `SMTP_HOST`, `SMTP_PORT` | api | S2 | `localhost`, `1025` (Mailpit) | |
| `BREVO_API_KEY` | api | S2 | — | Secreto |
| `MAIL_DAILY_LIMIT` | api | S2 | `300` | |
| `REDIS_URL` | api | S2 · HU-04 | `redis://localhost:6379` | Opcional. Acepta `redis://` y `rediss://`. Si falta o no conecta al arrancar, la API arranca sin colas y avisa. En Compose usa `redis://redis:6379`. |
| `IMPORT_MAX_ROWS`, `IMPORT_MAX_FILE_MB` | api | S2 · HU-37 | `5000`, `5` | |
| `ALERT_EMAIL_TO` | api | S3 · HU-74 | — | Opcional. Correo del equipo que recibe las alertas; en minúsculas y sin espacios. Sin él las alertas quedan apagadas. |
| `ALERT_WINDOW_MINUTES` | api | S3 · HU-74 | `10` | Ventana deslizante en minutos (mínimo 1). La pausa entre alertas del mismo tipo es fija: 30 min. |
| `ALERT_FAILED_LOGIN_THRESHOLD` | api | S3 · HU-74 | `20` | Logins fallidos en la ventana (mínimo 1). |
| `ALERT_CROSS_TENANT_THRESHOLD` | api | S3 · HU-74 | `5` | Accesos denegados entre colegios en la ventana (mínimo 1). |
| `ALERT_SERVER_ERROR_THRESHOLD` | api | S3 · HU-74 | `10` | Errores 5xx en la ventana (mínimo 1). |
| `ALERT_MAIL_FAILED_THRESHOLD` | api | S3 · HU-74 | `3` | Correos que agotaron reintentos en la ventana (mínimo 1). |
| `METRICS_CRON` | api | S3 · HU-53 | `0 5 * * *` (hora del servidor en UTC). Vacía = cron apagado | |
| `REMINDERS_CRON` | api | S4 · HU-51 | `0 13 * * 1` | Opcional, en UTC (lunes 8:00 a. m. de Bogotá). Sin valor no se programa; en pruebas se corre `reminders:run` a mano |
| `DOCUMENT_PURGE_CRON` | api | S5 · HU-114 | `0 6 * * *` | Opcional, en UTC (1:00 a. m. de Bogotá). Sin valor no se programa; en pruebas se corre `documents:purge` a mano |
| `LOG_LEVEL` | api | S4 · HU-67 | `info` | |
| `MFA_ISSUER` | api | S4 · HU-17 | `NexoEdu` | |
| `MFA_ENCRYPTION_KEY` | api | S4 · HU-17 | 32 bytes en base64 | Cifra los secretos TOTP en la BD. Obligatoria en `production`; fuera de ella hay una llave de desarrollo |
| `ALLOW_DEMO_SEED` | api (seed) | S3 · HU-09 | `false` | `db:seed:demo` se niega en `production` salvo `true` |
| `DEMO_SEED_PASSWORD` | api (seed) | S3 · HU-09 | — | Contraseña de las cuentas demo. Debe cumplir la política de contraseñas y nunca sale en logs. Si falta, quedan en `PENDING_ACTIVATION` |
| `STORAGE_PROVIDER` | api | S3 · HU-76 | `local` (por defecto fuera de `production`) · `s3` (pruebas) | ADR 0012 y 0016. Con `NODE_ENV=production` es obligatoria: la API no arranca si falta, para que Render no caiga en `local` sin avisar y pierda las imágenes en cada despliegue |
| `STORAGE_LOCAL_DIR` | api | S3 · HU-76 | `/data/uploads` | Solo con `local`; volumen de Docker |
| `STORAGE_SIGNING_SECRET` | api | S3 · HU-76 | ≥32 caracteres | Solo con `local`: firma los enlaces `/files/...`. Secreto |
| `S3_ENDPOINT` | api | S3 · HU-76 | `https://<proyecto>.supabase.co/storage/v1/s3` | Solo con `s3`, y obligatoria. En pruebas, Supabase Storage por protocolo S3 (ADR 0016) |
| `S3_REGION` | api | S3 · HU-76 | `us-east-1` | Solo con `s3` |
| `S3_BUCKET` | api | S3 · HU-76 | `campaign-images` | Bucket privado, sin acceso público |
| `S3_ACCESS_KEY_ID` | api | S3 · HU-76 | — | Solo con `s3`, y obligatoria. Secreto (en Render, nunca en el repo) |
| `S3_SECRET_ACCESS_KEY` | api | S3 · HU-76 | — | Solo con `s3`, y obligatoria. Secreto (en Render, nunca en el repo) |
| `STORAGE_SIGNED_URL_TTL_MINUTES` | api | S3 · HU-76 | `60` | Vigencia de las URLs firmadas |
| `CAMPAIGN_IMAGE_MAX_MB` | api | S3 · HU-76 | `2` | También es el límite del logo del colegio (HU-26) |
| `STORAGE_PUBLIC_ORIGIN` | web | S3 · HU-76 | vacío (local) · `https://<proyecto>.supabase.co` (S3) | Solo en la imagen Docker de la web: nginx lo agrega a `img-src` de la CSP. En Vercel no existe: el dominio del proyecto de pruebas va en `vercel.json` (no es secreto, ya viene en cada `imageUrl`) |
| `NEXOEDU_VERSION` | compose de la Alcaldía | S4 · HU-75 | `v2.0.0` | Tag de git del que se construyen las imágenes. Esta fila y las dos siguientes solo las usa `deploy/alcaldia/docker-compose.prod.yml`; la API no las lee |
| `POSTGRES_PASSWORD`, `MIGRATOR_DB_PASSWORD`, `RUNTIME_DB_PASSWORD` | compose de la Alcaldía | S4 · HU-75 | `openssl rand -hex 32` | Superusuario, `nexoedu_migrator` y `nexoedu_runtime` (ADR 0009). Con las dos últimas se arman `DIRECT_URL` y `DATABASE_URL`. Secretos |
| `REDIS_PASSWORD` | compose de la Alcaldía | S4 · HU-75 | `openssl rand -hex 32` | Va dentro de `REDIS_URL`. Secreto |

---

## 10. Scripts `pnpm` (contrato para el CI, Render y la Alcaldía)

| Script | Dónde | Desde |
|---|---|---|
| `pnpm dev` / `build` / `lint` / `typecheck` / `test` | raíz (`pnpm -r`, en orden de dependencias) | S0 |
| `pnpm format` / `format:check` | raíz (Prettier; `format:check` corre en el CI) | S0 · HU-03 |
| `pnpm --filter api test:e2e` | api | S1 · HU-20 |
| `psql "$DIRECT_URL" -v runtime_password=… -v migrator_role=… -f apps/api/prisma/sql/roles.sql` (no es script `pnpm`: necesita `psql`) | despliegue, después de `db:migrate:tenants` | S2 · HU-73 |
| `pnpm --filter api db:generate` | api (ambos clientes) | S0/S1 |
| `pnpm --filter api db:migrate:core` | api | S0 · HU-06 (reemplaza a `db:migrate:deploy`) |
| `pnpm --filter api db:migrate:tenant:dev` | api | S1 · HU-08 |
| `pnpm --filter api db:migrate:tenants` | api | S1 · HU-08 |
| `pnpm --filter api db:migrate:tenant:new <nombre>` | api | S2 · T2.0 (ADR 0015) |
| `pnpm --filter api db:check:tenant-migrations` | api | S2 · T2.0 (ADR 0015) |
| `pnpm --filter api db:seed` | api | S0 · HU-07 |
| `pnpm --filter api db:seed:demo` | api | S3 · HU-09 |
| `pnpm --filter api metrics:run` | api | S3 · HU-53 |
| `pnpm --filter api names:format [--apply]` (una vez: arregla las mayúsculas de los nombres guardados antes de HU-80; sin `--apply` solo cuenta) | api | S5 · HU-80 |
| `pnpm --filter api reminders:run` (compila y corre `src/scripts/run-reminders.ts`; en la imagen: `node dist/scripts/run-reminders.js`) | api | S4 · HU-51 |
| `pnpm --filter api documents:purge` (borra los documentos de campañas vencidos, ADR 0019; en la imagen: `node dist/scripts/purge-documents.js`) | api | S5 · HU-114 |
| `pnpm --filter api mfa:disable <correo>` (soporte: quita el MFA de un superadmin; en la imagen: `node dist/scripts/disable-mfa.js <correo>`) | api | S4 · HU-17 |

---

## 11. ADR reservados (para no chocar números)

| Nº | Tema | Historia | Responsable | Sprint |
|---|---|---|---|---|
| 0005 | Modelo de datos Core y tenant (ERD) | HU-05 | Jorge | S0 |
| 0006 | Estrategia de Prisma para schemas por colegio | HU-70 | Jorge | S0 |
| 0007 | Campañas distritales e institucionales | HU-41 | Habith | S2 (ya escrita) |
| 0008 | Transacción de la carga masiva entre public y tenant | HU-38 | Daniel | S2 (aceptada el 14 dic) |
| 0009 | Roles de base de datos con mínimo privilegio | HU-73 | Habith | S2 (ya escrita) |
| 0010 | Despliegue en los servidores de la Alcaldía | HU-66/75 | Daniel | S4 (ya escrita) |
| 0011 | Frontend en React + Vite (SPA) en lugar de Next.js | — | Habith | S0 (ya escrita) |
| 0012 | Almacenamiento de archivos (imágenes de campañas en Azure Blob Storage) | HU-76 | Habith | S3 (ya escrita) |
| 0013 | Tipografía y paleta del sistema de diseño (MIV 2024) | HU-58 | Habith/José | S0 |
| 0014 | Integridad de datos: staging, upsert y marcas de agua (migraciones, carga masiva y métricas) | — | Habith/Jorge | S1 (ya escrita) |
| 0015 | Transacción y prueba previa en las migraciones de los colegios | T2.0 | Habith/Jorge | S2 (ya escrita) |
| 0016 | Almacenamiento S3 en lugar de Azure (Supabase Storage por S3 en pruebas) | — | Habith/Jorge | S4 (ya escrita) |
| 0017 | Traslado y retiro de estudiantes: lo resuelven los colegios | — (sin historia en Jira todavía) | Habith | S4 (ya escrita) |
| 0018 | Los borradores de campaña se pueden descartar | HU-107 | Habith | S5 (ya escrita) |
| 0019 | Documentos de campaña: quién los ve y cuándo se borran | HU-114 | Habith | S5 (ya escrita) |

---

## 12. Despliegue: los dos entornos con el mismo artefacto

| Pieza | Pruebas (hoy) | Alcaldía (anticipado) |
|---|---|---|
| Web | Vercel (rama `develop`), build estático + `vercel.json` (rewrite `/api` → Render) | Contenedor `apps/web/Dockerfile` (nginx con el build y proxy `/api` → `API_URL`) detrás del proxy inverso |
| API | Render, contenedor `apps/api/Dockerfile` | El mismo contenedor |
| Proxy inverso | Lo hace Vercel (`vercel.json`) | Nginx: TLS, HSTS, `/` y `/api/` → `web:3000` (el nginx de la web reenvía `/api` a la API) |
| BD | Supabase (solo Postgres) | PostgreSQL 17 estándar, red interna de Docker |
| Redis | Render Key Value (S2, aprobado el 9 dic) | Contenedor `redis` interno |
| Correo | Brevo por HTTP | Brevo. Para el SMTP de la Alcaldía primero hay que agregarle usuario y TLS a `SmtpMailAdapter` (ADR 0010) |
| Migraciones | GitHub Actions: core → seed → tenants → `roles.sql` → Deploy Hook | Runbook: `docker compose run --rm migrate` (mismas etapas) y luego `docker compose run --rm roles` (`roles.sql`) |
| Secretos | Render, Vercel y environment `pruebas` de GitHub | Archivo `.env` con permisos 600 o Docker secrets |

Todo PR que agregue infraestructura (Redis, cron, colas, archivos) debe funcionar en `docker compose up` **y** describir en su PR cómo se configura en Render.

## 13. Pendientes por revisar

| Tema | Qué falta decidir | Mientras tanto |
|---|---|---|
| Destino de los respaldos (HU-65, [`backup.md`](../backup.md)) | Con la Alcaldía: carpeta de red en otro equipo o almacenamiento en la nube (un bucket), y quién guarda la clave privada de `age`. Subir a un bucket necesita una herramienta que no está en el plan | Un respaldo de pruebas en una carpeta privada de Drive, sin datos reales (todavía sin subir) |
