# Sprint 1 — Auth + Multitenancy (lunes 14 a domingo 20 de diciembre de 2026)

**Objetivo del sprint:** la **prueba vertical con dos colegios** que pide el PDF. Al final, el superadmin entra por la web, registra dos colegios, cada colegio queda con su schema `tenant_<hex>` migrado, su admin invitado, y una suite en CI demuestra que el admin del colegio A no puede leer ni escribir nada del colegio B.

**Viene de S0:** tablas Core, `CorePrismaService`, catálogos y `GET /catalogs`, `@nexoedu/shared`, ESLint/Vitest, Postgres en CI, ADR 0005 (modelo) y ADR 0006 (estrategia Prisma), componentes base.

**Deja para S2:** sesión completa (login, refresh, logout, guards), `RequestContext`, `TenantPrismaFactory`, runner de migraciones tenant en el despliegue, provisioning idempotente, `MailService` (consola) y `OneTimeTokenService`, `AuditService` mínimo, módulo `students` con lista mínima, base de pruebas e2e con dos colegios, cliente de API tipado, layout por rol y pantallas de colegios.

Referencias: [`contratos.md`](contratos.md) §3.3, §4, §5, §6, §7, §8, §9.

## Reparto (aprobado por Habith: equilibrado y respetando el rol de cada uno)

| Persona | Historias | Puntos |
|---|---|---|
| Daniel (backend) | HU-10, HU-11, HU-18, HU-23 (back) | 5+3+5+1 |
| Jorge (datos + apoyo backend) | HU-08, HU-12, HU-19, HU-22 (back), HU-20 | 8+3+5+6+5 |
| Habith (SM + datos) | HU-52, HU-71, HU-72 | 3+2+2 |
| Oscar (datos + apoyo frontend) | HU-60, HU-22 (front), HU-13, HU-23 (front) | 3+2+3+2 |
| José (frontend) | HU-59 (volvió a él el 14 dic) | 3 |

> S1 es el sprint más cargado de backend y solo Daniel y Jorge hacen backend. Por eso el front de HU-22 pasa a Oscar, HU-72 (documento de amenazas) a Habith, y José y Oscar adelantan pantallas con datos simulados contra los contratos.
>
> **Cambio del 11 dic (Habith):** José está incapacitado y no alcanza a arrancar el sprint, así que HU-59, HU-13 y el front de HU-23 pasan a Oscar. Oscar ya entregó HU-60 (#40), por eso tiene margen. Todo el front de S1 queda en sus manos.
>
> **Cambio del 12 dic (Habith):** el back de HU-22 (T1.8) lo hizo Jorge (#74), no Daniel, porque ya tenía el runner y la factory (T1.5 y T1.7) que el provisioning necesitaba. Jira ya lo tiene a él. Daniel se quedó con el back de HU-23 (#80).
>
> **Cambio del 14 dic:** José regresa y retoma HU-59: el layout que dejó Oscar se rehace con el diseño institucional (sidebar, menú móvil y cabecera).

## Tareas

### T1.1 — `RequestContext` y correlationId (Daniel) · primera parte de HU-18 · NEXOEDU-30

- **Va el lunes 14 por la mañana; es un PR pequeño.** Lo necesitan Jorge (filtro de errores, auditoría) y el propio Daniel (auth).
- **Cómo:** `src/common/context/request-context.ts` con `AsyncLocalStorage` según `contratos.md §5.2`. Middleware global `RequestContextMiddleware` que crea el contexto por petición: `correlationId` = cabecera `x-correlation-id` si es un UUID válido, si no `randomUUID()`; lo devuelve en la cabecera de respuesta; guarda `ip` (`req.ip`, ya con `trust proxy`). Prueba unitaria: dos peticiones simultáneas no comparten contexto.
- **Contrato:** `RequestContext.get()`, `getUserOrThrow()`, `getTenantOrThrow()`.

### T1.2 — HU-12 Protecciones base + `AuditService` mínimo (Jorge) · NEXOEDU-24 · 3 pts

- **Depende de:** T1.1. **Bloquea:** nada directo, pero todo PR posterior hereda estas protecciones.
- **Cómo:**
  1. `helmet()` en `main.ts`. `app.set('trust proxy', config.trustProxy)` con `TRUST_PROXY`.
  2. **CORS:** el comodín ya quedó limitado a `[a-z0-9-]+` con pruebas en el PR #6. Aquí solo: `credentials: true` y verificar que las pruebas siguen pasando.
  3. `ValidationPipe` global (`whitelist`, `forbidNonWhitelisted`, `transform`) y `exceptionFactory` que produzca el cuerpo `VALIDATION_FAILED` con `details[]`.
  4. `HttpExceptionFilter` global (`src/common/filters/`): siempre responde `ApiErrorBody` (`contratos.md §6.1`) con `correlationId`; errores desconocidos → 500 `INTERNAL_ERROR` con mensaje genérico (el detalle solo al log). Mapear Prisma `P2002` → 409 `CONFLICT`, `P2025` → 404 `NOT_FOUND`, sin nombres de tablas ni columnas.
  5. `@nestjs/throttler`: límite global suave (100/min por IP) y `@Throttle` en login (`THROTTLE_LOGIN_PER_MINUTE`, 5). Dejar un decorador `@SensitiveThrottle()` listo para recuperación, activación, inscripción, importación y exportación (S2/S3).
  6. `src/core/audit/`: `AuditModule` (`@Global`), `AuditRepository`, `AuditService.log()` según `contratos.md §7` (toma actor, IP y correlationId del contexto). Tipo `AuditAction` con los valores de S1. La tabla ya existe desde S0.
  7. Pruebas: e2e de cabeceras helmet, 429 en el sexto login fallido, 400 con campo extra, 500 sin stack trace, CORS con orígenes permitidos y rechazados.
  8. Documentar `TRUST_PROXY` y `THROTTLE_*` en `.env.example` y `render.yaml`. Habith actualiza `CORS_ORIGINS` en Render si hace falta.
- **Hecho cuando:** los 8 criterios de HU-12 se cumplen (el de "fail closed" lo cubre T1.6 con prueba).

### T1.3 — HU-10 Login con JWT y refresh rotatorio (Daniel) · NEXOEDU-22 · 5 pts

- **Depende de:** tablas `users`, `tenant_memberships`, `refresh_tokens` (S0), T1.1. **Bloquea:** T1.4, T1.6, T1.10 (front), todo lo autenticado.
- **Cómo:**
  1. `src/core/users/` (`UsersRepository`: `findByEmail`, `findById`, `findActiveMembershipWithTenant`). `src/core/auth/`: `AuthModule`, `AuthController`, `AuthService`, `TokenService` (firma/verificación JWT con `@nestjs/jwt`), `RefreshTokenRepository`, `PasswordHasher` (`argon2`, Argon2id, parámetros por defecto de la librería).
  2. Variables nuevas en `env.ts`: `JWT_ACCESS_SECRET` (falla si < 32 caracteres o si en `production` es igual al del `.env.example`), `JWT_ISSUER`, `JWT_AUDIENCE`, `JWT_ACCESS_TTL_SECONDS`, `REFRESH_TOKEN_TTL_DAYS`, `COOKIE_SECURE`.
  3. `POST /auth/login`: normaliza el correo, busca usuario, verifica con Argon2 (si el usuario no existe, igual corre un `verify` contra un hash falso para no revelar por tiempo), exige `status=ACTIVE`, membresía `ACTIVE` y colegio `ACTIVE` (salvo superadmin). Respuesta `LoginResponse` y cookie `nx_refresh` (`contratos.md §5`). Error único: 401 `INVALID_CREDENTIALS` "Correo o contraseña incorrectos." Audita `AUTH_LOGIN` y `AUTH_LOGIN_FAILED` (sin la contraseña).
  4. `POST /auth/refresh`: lee la cookie, busca por SHA-256; si está revocada → revoca todas las sesiones del usuario, audita `AUTH_REFRESH_REUSE`, 401. Si es válida → marca revocada, crea una nueva con el mismo `session_id` y `replaced_by_id`, devuelve nuevo access token y cookie.
  5. `POST /auth/logout`: revoca la familia (`session_id`) y borra la cookie. `GET /me`: devuelve `SessionUser` (`mustConsent` = `false` hasta S2).
  6. Seed: crear el superadmin desde `SEED_SUPERADMIN_EMAIL`/`SEED_SUPERADMIN_PASSWORD` si no existe (no lo sobrescribe si ya existe).
  7. Tipos en `@nexoedu/shared/auth.ts`: `LoginRequest`, `LoginResponse`, `SessionUser`.
  8. e2e: login OK, credenciales malas, refresh rota, reuso revoca todo, logout invalida, JWT con `aud` distinto rechazado, contraseña guardada como `$argon2id$`.
  9. Swagger: documentar la cookie en las respuestas.
- **Hecho cuando:** los 9 criterios de HU-10 se cumplen; Habith carga `JWT_ACCESS_SECRET`, `SEED_SUPERADMIN_*` en Render y en el environment `pruebas`.

### T1.4 — HU-11 Roles y guards (Daniel) · NEXOEDU-23 · 3 pts

- **Depende de:** T1.3. **Bloquea:** todos los endpoints protegidos.
- **Cómo:** `src/common/decorators/`: `@Public()`, `@Roles(...roles)`, `@CurrentUser()`. `src/common/guards/`: `JwtAuthGuard` (global vía `APP_GUARD`; valida firma, `iss`, `aud`, `exp`; llena `RequestContext.user`), `RolesGuard` (global). Marcar como `@Public()`: `/health`, `/catalogs`, `/auth/login`, `/auth/refresh`. Pruebas e2e por rol: sin token → 401; estudiante en ruta de admin → 403.
- **Contrato:** cualquier controlador nuevo es privado por defecto; se abre con `@Public()` y se restringe con `@Roles()`.
- **Nota:** el criterio "estudiante pide el registro de otro → 404" se prueba en S2 cuando existan endpoints de estudiante; dejar el caso como `it.todo` en la suite.

### T1.5 — HU-08 Esquema tenant y runner de migraciones (Jorge) · NEXOEDU-20 · 8 pts

- **Depende de:** ADR 0006 (estrategia), ADR 0005 (tablas). **Bloquea:** T1.6, T1.8 (provisioning), T1.9.
- **Cómo (ajustar a lo que diga el ADR 0006):**
  1. `prisma/tenant/schema.prisma` con salida `src/generated/tenant` y los modelos de S1: `Student` completo según `contratos.md §3.3` (aunque se use en S2, así la migración inicial no cambia) y sus enums. `prisma.tenant.config.ts` con migraciones en `prisma/tenant/migrations`.
  2. Script `db:migrate:tenant:dev`: crea el schema `tenant_000000000000` si no existe y corre `prisma migrate dev` contra él. Migración inicial `0001_tenant_init`. Verificar que el SQL **no** tiene el nombre del schema.
  3. `src/tenant-platform/migrations/tenant-migrator.ts` (`TenantMigrator`, `contratos.md §7`): `migrateSchema(schemaName)` valida el nombre con `^tenant_[0-9a-f]{12}$`, aplica pendientes según la estrategia del ADR 0006, registra en `public.tenant_migration_runs` y actualiza `tenants.schema_version`. Usa `DIRECT_URL` (conexión de sesión, nunca el pooler de transacciones).
  4. `scripts/migrate-tenants.ts` (`db:migrate:tenants`): `pg_advisory_lock(<constante documentada>)` (si no lo obtiene en 10 s, sale con error "ya hay otra ejecución"), recorre los colegios, sigue aunque uno falle, imprime una tabla `schema | resultado | migraciones aplicadas | error` y sale con código 1 si alguno falló.
  5. Pruebas e2e con dos schemas: aplica a ambos, segunda ejecución no hace nada, un schema roto se reporta FAILED sin detener al otro, dos ejecuciones simultáneas → la segunda sale por el lock.
  6. Despliegue: en `.github/workflows/deploy-api.yml` el orden queda **migrate core → seed → migrate tenants → Deploy Hook**. Igual en la etapa `migrator` del `Dockerfile` (un script `migrate-all.sh` que corre las tres en orden) y en `docker-compose.yml`.
  7. `db:generate` genera ambos clientes (core y tenant).
- **Hecho cuando:** los 4 criterios de HU-08 se cumplen y el workflow de despliegue está en verde.

### T1.6 — HU-18 Contexto de colegio por petición (Daniel) · NEXOEDU-30 · 5 pts

- **Depende de:** T1.1, T1.4. **Bloquea:** todo endpoint `@TenantScoped`.
- **Cómo:** decorador `@TenantScoped()` y `TenantGuard` (`src/tenant-platform/tenant-resolver.guard.ts`, `contratos.md §5.1`): con el `user` del contexto busca su membresía `ACTIVE` (única) y el colegio en Core (con caché corta de 30 s por usuario), exige ambos `ACTIVE`, llena `RequestContext.tenant`. Superadmin en ruta `@TenantScoped` sin acceso contextual → 403 (el acceso contextual llega en S4). Cualquier excepción → 403 `FORBIDDEN` (fail closed), audita `CROSS_TENANT_DENIED` cuando aplique. Prueba de concurrencia: 100 peticiones intercaladas de dos colegios, cada una lee su propio `schemaName`.
- **Contrato:** dentro de un endpoint `@TenantScoped`, `RequestContext.getTenantOrThrow()` siempre devuelve el colegio del usuario.

### T1.7 — HU-19 Cliente Prisma por colegio (Jorge) · NEXOEDU-31 · 5 pts

- **Depende de:** T1.5, T1.6, ADR 0006. **Bloquea:** T1.8, T1.9 y todo S2.
- **Cómo:** `TenantPrismaFactory` (`contratos.md §4.1`) como provider `@Global`. Caché LRU simple con `Map` (`TENANT_CLIENT_CACHE_SIZE`), cada cliente con `TENANT_DB_POOL_MAX` conexiones, `$disconnect` al expulsar y en `onModuleDestroy`. Pruebas: mismo schema → misma instancia; nombre inválido → error; con caché de 2 y 3 colegios se expulsa el más viejo. La regla de ESLint de S0 ya impide `new PrismaClient` fuera de estos archivos; agregar al `CONTRIBUTING.md` la regla de revisión.

### T1.8 — HU-22 Alta de colegio con provisioning automático (Jorge back, Oscar front) · NEXOEDU-34 · 8 pts

- **Depende de:** T1.4, T1.5, T1.7, catálogos. **Bloquea:** T1.9 (fixtures), S2 HU-24, S3 HU-46.
- **Back (Jorge):**
  1. `src/core/tenants/` (`TenantsModule`, `TenantsController`, `TenantsService`, `TenantsRepository`), DTO `CreateTenantDto implements CreateTenantRequest` (nombre, código DANE de 12 dígitos, barrio, correo del admin; la localidad sale del barrio).
  2. `POST /tenants` (SA): crea `tenants` con `status=PROVISIONING`, `schema_name = 'tenant_' + randomBytes(6).toString('hex')`, crea el usuario admin (`PENDING_ACTIVATION`) y su membresía `INSTITUTION_ADMIN`, responde 202 y lanza `ProvisioningService.provision(id)` sin esperar (en S3 pasa a cola).
  3. `src/tenant-platform/provisioning/provisioning.service.ts`: pasos idempotentes (`contratos.md §7`), cada uno verifica si ya está hecho: `CREATE SCHEMA IF NOT EXISTS` con el nombre validado por regex **y** citado como identificador → `TenantMigrator.migrateSchema` → `createGraduatesCampaign` (vacío con `// TODO(HU-46, S3)`: en S3 se quita, porque Graduados la crea la migración tenant) → invitar admin → `ACTIVE`. Si falla: `status=ERROR`, `provisioning_error` con mensaje corto, sin datos sensibles. `POST /tenants/:id/retry-provisioning` reanuda.
  4. `src/infrastructure/mail/`: interfaz `MailService`, `MailTemplate`, adaptador `ConsoleMailAdapter` (imprime destinatario, plantilla y enlace; **en producción enmascara el correo**). `MAIL_PROVIDER=console`.
  5. `src/core/auth/one-time-token.service.ts` (`OneTimeTokenService`): token de 32 bytes, guarda SHA-256, `ACTIVATION` 72 h. El enlace es `${WEB_BASE_URL}/activate/<token>`; la página llega en S2.
  6. Auditoría `TENANT_CREATED`, `ADMIN_INVITED`.
  7. e2e: alta completa, reintento sin duplicar, nombre de schema inválido detiene el proceso, DANE duplicado → 409.
- **Front (Oscar):** página `/superadmin/schools/new` con `react-hook-form` + `zod`: selector localidad → barrio con datos de `GET /catalogs`, validación de DANE (12 dígitos) y correo, al guardar redirige al detalle y muestra el estado. Usa solo componentes de `components/ui`.
- **Hecho cuando:** los 5 criterios de HU-22 se cumplen (la campaña Graduados queda como paso pendiente documentado hasta S3).

### T1.9 — HU-20 Pruebas de aislamiento entre colegios (Jorge) · NEXOEDU-32 · 5 pts

- **Depende de:** T1.3–T1.8. **Bloquea:** el cierre del sprint. **Se hace jueves a sábado.**
- **Cómo:**
  1. Base e2e en `apps/api/test/`: `helpers/app.ts` (levanta la app Nest), `helpers/db.ts` (limpia y migra la base de prueba), `helpers/fixtures.ts` (`createSchoolWithAdmin('A')`, `createStudent(school, …)`, `loginAs(user)`). Script `test:e2e` con `vitest run --config test/vitest.e2e.config.ts` (un solo hilo: `fileParallelism: false`, porque todas las suites comparten la base).
  2. **Módulo `students` mínimo** (para tener datos de colegio que probar): `src/modules/students/` con `StudentsRepository` (vía `TenantPrismaFactory.forCurrentTenant()`), `StudentsService` y `GET /students` (lista paginada simple, IA) y `GET /students/:id` (IA). En S2 Daniel y José lo amplían; la estructura de archivos debe seguir `contratos.md §2.1`.
  3. Suite `test/isolation.e2e-spec.ts`: el admin de A lista estudiantes y solo ve los de A; pide `GET /students/<id de B>` → 404; manipular el JWT o mandar cabeceras `X-Tenant-Id` no cambia de colegio; peticiones paralelas de A y B no se mezclan.
  4. CI: job separado `e2e` en `ci.yml` con servicio Postgres 17, `db:migrate:core`, `db:seed`, `test:e2e`.
  5. En `CONTRIBUTING.md`, regla: "todo PR que toque datos de colegio agrega su caso en `isolation.e2e-spec.ts`".
- **Hecho cuando:** los 3 criterios de HU-20 se cumplen y el job e2e es obligatorio en el ruleset (Habith lo agrega a los checks requeridos).

### T1.10 — HU-13 Pantalla de login y manejo de sesión (Oscar; era de José) · NEXOEDU-25 · 3 pts

- **Depende de:** T1.12 (cliente), contrato de T1.3 (puede empezar con datos falsos). **Bloquea:** todas las pantallas privadas.
- **Cómo:**
  1. Cabeceras de seguridad, **iguales** en `apps/web/vercel.json` (bloque `headers`, fuente `/(.*)`) y en `apps/web/nginx/default.conf.template` (`add_header ... always`): CSP (`default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://*.tile.openstreetmap.org; connect-src 'self'; frame-ancestors 'none'`), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`. El rewrite de `/api` ya existe desde el esqueleto (ADR 0011). El build de Vite no usa scripts en línea, así que no hace falta nonce; comprobar en el preview que la consola no muestra errores de CSP.
  2. `lib/auth/session.tsx` (`SessionProvider`, `useSession`, `contratos.md §8`): al montar llama `POST /api/auth/refresh`; guarda el token en el `tokenStore` (T1.12, ya en develop); programa una renovación 60 s antes de `expiresIn`.
  3. `src/pages/public/LoginPage.tsx` (ruta `/login` en `src/router.tsx`): formulario con `react-hook-form` + `zod`, error genérico del backend, botón con estado de carga, redirección por rol (`contratos.md §5`).
  4. `src/routes/RequireAuth.tsx`: envuelve las rutas privadas en `src/router.tsx`. Mientras `useSession().status` es `'loading'` muestra un cargando; si es `'anonymous'` hace `<Navigate to={`/login?redirectTo=${ruta}`} replace />`; si hay sesión pinta `<Outlet />`. Después del login se vuelve a `redirectTo` solo si es una ruta interna (empieza por `/` y no por `//`).
  5. Logout en el menú de usuario: `POST /api/auth/logout`, limpia sesión, va a `/login`.
- **Hecho cuando:** los 5 criterios de HU-13 se cumplen en el preview de Vercel contra Render.

### T1.11 — HU-59 Layout y navegación por rol (José; la primera versión la hizo Oscar) · NEXOEDU-71 · 3 pts

- **Cómo:** `src/layouts/AppLayout.tsx` (con `<Outlet />`, hijo de `RequireAuth` en `src/router.tsx`) que conecta la sesión y la ruta con `components/layout/AppShell.tsx`: sidebar colapsable (escritorio), panel lateral (móvil) y cabecera con la organización y la sección. El usuario y el cierre de sesión van al pie del menú (desde el 14 dic ya no hay `BrandStripe` ni menú de usuario en la cabecera). Menú por rol en `components/layout/nav-items.ts` (un arreglo por rol, así S2–S4 solo agregan entradas). Página de inicio por rol con un `EmptyState` provisional. La ruta `/` (hoy la página de estado del esqueleto) pasa a ser solo una redirección: sin sesión a `/login`, con sesión al inicio de su rol. No hay landing pública (HU-62 descartada, `contratos.md §5`). Si el rol no coincide con la sección (`/admin/*` siendo estudiante), `src/routes/RequireRole.tsx` redirige a su inicio.
- **Contrato:** las nuevas pantallas de S2–S4 se registran en `nav-items.ts`.

### T1.12 — HU-60 Cliente de API tipado (Oscar) · NEXOEDU-72 · 3 pts

- **Va el lunes 14 y martes 15.** Bloquea T1.10.
- **Cómo:** `lib/api/client.ts` (`apiFetch`, `ApiError`), `lib/api/token-store.ts` (variable en memoria con `getAccessToken`, `setAccessToken`, `clear`), `lib/api/errors.ts` (`toastApiError`), `lib/api/query-client.tsx` (TanStack Query con `retry` desactivado para 4xx). Renovación ante 401 con **una sola** petición de refresh en curso aunque fallen varias a la vez (promesa compartida). Pruebas Vitest con `fetch` simulado: agrega bearer, renueva y repite, redirige si el refresh falla, convierte el cuerpo de error en `ApiError`.
- **Contrato:** nadie usa `fetch` directo para la API; todo pasa por `apiFetch` y hooks en `features/<dominio>/api.ts`.

### T1.13 — HU-23 Lista y detalle de colegios (Oscar front, Daniel back) · NEXOEDU-35 · 3 pts

- **Back (Daniel, viernes 18):** `GET /tenants` paginado en servidor con `search` (nombre o DANE), `status`, `localityId`; `GET /tenants/:id` con admins, `studentCount` (cuenta en el schema del colegio con `forSchema`, solo si `ACTIVE`) y `schemaVersion`. Tipos `TenantSummary`, `TenantDetail` en shared.
- **Front (Oscar):** `/superadmin/schools` (tabla con búsqueda con espera de 300 ms, filtros y paginación del servidor; chip de estado PROVISIONING/ACTIVE/ERROR/INACTIVE; botón "Registrar colegio") y `/superadmin/schools/:id` (datos, admins, número de estudiantes, versión del schema; botón "Reintentar" si `ERROR`). Mientras esté `PROVISIONING`, refresca cada 3 s.
- **Estado (12 dic, Habith): cerrada.** Daniel mergeó el back en #80 (`GET /tenants` y `GET /tenants/:id`, subtarea `NEXOEDU-163`, con e2e y caso de aislamiento) y Oscar conectó la lista y el detalle a la API real en #82 (sin `mock-tenants.ts` ni `TODO(T1.13)`).

### T1.14 — HU-52 Definición de indicadores (Habith) · NEXOEDU-64 · 3 pts

- **Cómo:** `docs/indicators/README.md` (plantilla) y una ficha por indicador (`docs/indicators/<metric_key>.md`): nombre, `metric_key` (snake_case, será la clave en `*_metrics_daily`), fórmula en palabras y en pseudo-SQL, fuente (tablas), dimensiones (colegio, localidad, barrio, grado, campaña), frecuencia, quién lo ve (SA/IA), cómo se pinta. Indicadores mínimos: `students_total`, `students_by_status`, `freshness_by_light`, `campaign_participation`, `graduates_progress`, `alumni_occupation`. Boceto de los dos tableros (imagen o Excalidraw). Revisar con Jorge (HU-53) y José/Oscar (HU-54/55).
- **Contrato:** la lista de `metric_key` y dimensiones que consumen HU-53 (S3) y HU-54/55 (S4). Se copia a `contratos.md §3.5`.
- **Cierre (11 dic, Habith):** cerrada sin la revisión previa con el equipo. Jorge, José y Oscar revisan las fichas al arrancar HU-53, HU-54 y HU-55. Detalle en [`docs/indicators/README.md`](../indicators/README.md).

### T1.15 — HU-71 Controles de cadena de suministro en CI (Habith) · NEXOEDU-310 · 2 pts

- **Ya hecho (PR #6 y #12):** CodeQL, dependency review (`high`), `pnpm audit --audit-level high`, `minimumReleaseAge` de 3 días, checklist de seguridad en la plantilla de PR, `SECURITY.md`.
- **Falta:** fijar versiones exactas de las imágenes base (`node:22.x.y-alpine`, `nginxinc/nginx-unprivileged:1.x.y-alpine` de la web, `postgres:17.x-alpine`, `redis:7.x-alpine`) en Dockerfiles y `docker-compose.yml`; marcar CodeQL, dependency review y e2e como checks obligatorios del ruleset; confirmar que secret scanning con push protection y las alertas de Dependabot están activos.

### T1.16 — HU-72 Modelo de amenazas (Habith, sesión con todo el equipo) · NEXOEDU-311 · 2 pts

- **Cómo:** sesión de 30 min el sábado 19. `docs/security/threat-model.md` de una página con STRIDE simple sobre: aislamiento entre colegios, datos de menores, carga masiva, autenticación y despliegue (Vercel/Render/Supabase y Alcaldía). Cada amenaza enlaza la historia o criterio que la cierra, o se marca riesgo aceptado con motivo. Retención de datos de menores: pregunta abierta para la Alcaldía.

## Dependencias y coordinación (actualizado el 11 dic)

> Esta sección manda sobre el calendario y el orden de merge que había antes. La leen las personas y las IA antes de tomar una tarea: dice quién arranca primero, quién puede ir en paralelo y a quién hay que esperar.

**Ya en `develop` (11 dic):** T1.1, T1.2 (HU-12), T1.3 (HU-10), T1.12 (HU-60), T1.8f (front de HU-22, #53), ADR 0005 y shadcn/ui. Las tablas Core que usa S1 (`tenants` con `schema_version` y `provisioning_error`, `one_time_tokens`, `tenant_migration_runs`) ya existen desde S0, así que **en S1 no se espera ninguna migración Core nueva**.

### Quién depende de quién

| Tarea | Dueño | Necesita antes | Desbloquea |
|---|---|---|---|
| T1.4 · HU-11 roles y guards | Daniel | T1.3 ✓ | T1.6, T1.8 back, T1.13 back |
| T1.5 · HU-08 esquema tenant + runner | Jorge | ADR 0005 ✓, ADR 0006 ✓ | T1.7, T1.8 back, T1.9 |
| T1.6 · HU-18 contexto de colegio | Daniel | T1.1 ✓, T1.4 | T1.7 (`forCurrentTenant`), T1.9 |
| T1.7 · HU-19 cliente Prisma por colegio | Jorge | T1.5; T1.6 solo para `forCurrentTenant` | T1.8 back, `studentCount` de T1.13, T1.9 |
| T1.8 back · HU-22 alta + provisioning | Jorge | T1.4, T1.5, T1.7, `shared/tenants.ts` ✓ | T1.9 (fixtures) |
| T1.11 · HU-59 layout por rol | José | Nada (usuario falso con `TODO(T1.10)`) | T1.10, T1.13f |
| T1.10 · HU-13 login y sesión | Oscar | T1.12 ✓, T1.3 ✓, T1.11 | Todas las pantallas privadas |
| T1.13 back · HU-23 lista y detalle | Daniel | T1.4; `studentCount` necesita T1.7 | T1.13f con datos reales |
| T1.13f · HU-23 front | Oscar | T1.11, T1.10; API real cuando salga T1.13 back | Prueba de punta a punta |
| T1.9 · HU-20 aislamiento | Jorge | T1.3 a T1.8 | Cierre del sprint, check `e2e` obligatorio |
| T1.15 · HU-71 | Habith | Para marcar `e2e` obligatorio: T1.9 | — |
| T1.14 · HU-52, T1.16 · HU-72 | Habith | Nada | — |

**Ruta crítica:** T1.5 (Jorge) → T1.7 (Jorge) → T1.8 back (Jorge) → T1.9 (Jorge). Si T1.5 no está en `develop` el **miércoles 16** y T1.7 el **jueves 17**, T1.9 se corre al domingo.

### Quién arranca, quién va en paralelo y quién espera

- **Arrancan ya, en paralelo y sin esperar a nadie:** Daniel (T1.4), Jorge (T1.5), Oscar (T1.11) y Habith (T1.14).
- **Jorge espera a Daniel** solo para `forCurrentTenant` de T1.7 (necesita T1.6). Mientras tanto hace `forSchema`.
- **Daniel espera a Jorge** para cerrar el provisioning de T1.8 (necesita T1.5 y T1.7). Mientras tanto adelanta `TenantsModule`, `POST /tenants`, `MailService`, `OneTimeTokenService`, auditoría y T1.13 back, y programa `ProvisioningService` contra la interfaz de `TenantMigrator` (`contratos.md §7`).
- **Jorge espera a Daniel** para los fixtures de T1.9 (necesita T1.8 back). Mientras tanto arma `helpers/app.ts`, `helpers/db.ts`, el módulo `students` mínimo y el job `e2e`.
- **Oscar no espera a nadie para avanzar:** construye contra el contrato con datos simulados y `TODO(T1.x)`. Solo necesita a Daniel para cambiar los mocks por la API real.

### Calendario

| Día | Habith | Jorge | Oscar | Daniel |
|---|---|---|---|---|
| Lun 14 | HU-52 · revisión | HU-08 | HU-59 | HU-11 (PR) |
| Mar 15 | HU-52 · secretos de Render (`JWT_ACCESS_SECRET`, `SEED_SUPERADMIN_*`) | HU-08 | HU-59 (PR) | HU-18 |
| Mié 16 | Prueba de cookie con Oscar · revisión | **HU-08 (PR)** · HU-19 `forSchema` | HU-13: cabeceras, sesión, login; **prueba de cookie en Vercel** | HU-18 (PR) · HU-22 back sin provisioning |
| Jue 17 | HU-52 (PR) · revisión | **HU-19 (PR)** | HU-13 (PR): `RequireAuth`, logout, meter las rutas privadas | `ProvisioningService` · HU-23 back |
| Vie 18 | HU-71 (después de que HU-08 toque Dockerfile y compose) | HU-20 base: helpers, `students`, job `e2e` | HU-23 front con mocks | HU-23 back (PR) · HU-22 back (PR) |
| Sáb 19 | HU-72 sesión (PR) · marcar `e2e` obligatorio **después** de HU-20 | HU-20 fixtures + suite (PR) | HU-23 (PR) · prueba de punta a punta | Correcciones e2e |
| Dom 20 | Review + retro + PR release `develop → main` | Correcciones | Verificación en Render | Correcciones |

José está incapacitado; al volver coordina con Habith y Oscar antes de tomar algo.

### Orden de merge

**T1.4 → T1.5 → T1.11 → T1.6 → T1.7 → T1.10 → T1.13 back → T1.8 back → T1.13f → T1.9 → T1.15.** T1.14 y T1.16 (documentos) en cualquier momento.

- T1.11 va antes que T1.10 porque `RequireAuth` envuelve el layout.
- T1.13 back puede ir antes que T1.8 back porque no depende de Jorge; `TenantsModule` nace en el primero de los dos que se mergee y el otro solo le agrega.
- Si una tarea se atrasa, las que no dependen de ella siguen y se mergean en cuanto estén aprobadas.
- Revisión: primero los PR de la ruta crítica (T1.5, T1.6, T1.7, T1.8 back).

### Zonas compartidas: reglas para no pisarse

| Zona | Regla |
|---|---|
| `packages/shared/src/tenants.ts` | Ya existe (#53). Daniel **no** crea otro archivo: agrega `TenantDetail` y `UpdateTenantRequest` ahí. |
| `packages/shared/src/index.ts` y `errors.ts` | Una línea por PR, al final. En un conflicto se conservan ambas. |
| `apps/web/src/router.tsx` | Solo lo toca Oscar en S1. Cada PR sale de `develop` después de mergear el anterior (T1.11 → T1.10 → T1.13f). |
| `apps/api/src/app.module.ts` | Daniel agrega `TenantsModule` y el de correo; Jorge, el de tenant-platform y `StudentsModule`. Una línea cada uno; en conflicto se conservan ambas. Los guards van como `APP_GUARD` en su módulo, no en `main.ts`. |
| `src/tenant-platform/` | Jorge: `migrations/` y `TenantPrismaFactory`. Daniel: `tenant-resolver.guard.ts` y `provisioning/`. Cada uno usa lo que el otro exporta; nadie edita archivos del otro. |
| Migraciones | Tenant (`prisma/tenant/migrations`): **solo Jorge**. Core: ninguna prevista en S1; quien necesite una lo avisa en el canal antes de generarla. |
| `Dockerfile`, `docker-compose.yml`, `deploy-api.yml`, `ci.yml` | Primero Jorge (T1.5 y job `e2e` de T1.9), después Habith (T1.15). |
| `.env.example`, `render.yaml`, `contratos.md §9` | Daniel (`MAIL_PROVIDER`, `WEB_BASE_URL`) y Jorge (`TENANT_CLIENT_CACHE_SIZE`, `TENANT_DB_POOL_MAX`) solo agregan líneas. |
| `CONTRIBUTING.md` | Solo Jorge (reglas de T1.7 y T1.9). |
| `pnpm-lock.yaml` | Nunca se resuelve a mano: rebase y `pnpm install`. |
| Todos | `git fetch origin && git rebase origin/develop` cada mañana. |

## Prueba de punta a punta del sprint (domingo 20, en Vercel + Render)

1. Superadmin entra en `nexoedu-ashen.vercel.app/login` y llega a `/superadmin/schools`.
2. Registra "Colegio Demo A" y "Colegio Demo B"; ambos pasan a `ACTIVE`; el log de Render muestra los enlaces de invitación (enmascarados).
3. En Supabase existen `tenant_<hex>` para cada uno, con la tabla `students` y su `_prisma_migrations` (o tabla de control del ADR 0006).
4. El job `e2e` del CI está verde con la suite de aislamiento.
5. Cerrar sesión, recargar una página privada → vuelve a `/login`.

## Entregables que consume el Sprint 2 (criterio de salida)

- [x] Login, refresh, logout, `GET /me`; guards globales; `@Public`, `@Roles`, `@TenantScoped`.
- [x] `RequestContext` con usuario, colegio y correlationId.
- [x] `TenantPrismaFactory` + `TenantMigrator` + runner en el despliegue.
- [x] Provisioning idempotente; `MailService` (consola) y `OneTimeTokenService` (activación de 72 h).
- [x] `AuditService.log()`; filtro de errores con `ApiErrorBody`; throttling.
- [x] Módulo `students` mínimo + base e2e con fixtures de dos colegios + job e2e obligatorio.
- [x] Front: `apiFetch`, sesión, `RequireAuth`, layout por rol con `nav-items.ts`, pantallas de colegios.
- [x] Fichas de indicadores y lista de `metric_key`.

Verificado el 12 dic contra `develop` (458b5c1): todos los entregables están mergeados y el CI (incluido el job `e2e`) está en verde. La prueba de punta a punta pasó el 12 dic (los 5 pasos, con los colegios Demo A y Demo B en `ACTIVE`) y la sesión del modelo de amenazas (T1.16) ya se hizo. Sprint cerrado: pasa a `main` con el PR `chore(release): sprint 1`.

## Riesgos

| Riesgo | Acción |
|---|---|
| Render Free duerme y la primera petición tarda ~1 min | En la demo, despertar la API antes; no es un error del código. |
| La cookie no llega por el rewrite de Vercel (`vercel.json`) | Verificar que la respuesta pasa `Set-Cookie` sin `Domain` (la cookie queda en el dominio del front). Probarlo el miércoles 16 con un login real, no el sábado. |
| El provisioning es lento en Supabase | Responder 202 y refrescar el estado en la UI (ya está en el diseño). |
| Ruta crítica T1.5 → T1.7 → T1.8 back → T1.9 encadenada en 5 días | T1.5 en `develop` el miércoles 16 y T1.7 el jueves 17. Daniel adelanta todo lo que no es provisioning. |
| Un solo revisor (Habith) | Revisar primero los PR de la ruta crítica; un PR sin revisar medio día atrasa a dos personas. |
| Marcar `e2e` como check obligatorio antes de que exista el job | Habith lo marca solo después de mergear T1.9; si no, bloquea todos los PR. |
| Oscar con cuatro PR seguidos sobre `router.tsx` | Encadenarlos: cada uno sale de `develop` después de mergear el anterior. |
| Choques en `app.module.ts` y `main.ts` | Cada PR agrega una línea por módulo; al resolver conflictos se conservan ambas. Rebase diario contra `develop`. |
