# Arquitectura de NexoEdu v2

Resumen operativo del PDF `Propuesta_Arquitectura_Multitenant_NexoEdu` (v1.0, nov 2026), que es la base aceptada. Ante dudas, manda el PDF, salvo lo que cambian los ADR de `docs/decisions/`.

## Estilo arquitectónico (ADR 0003)
**Monolito modular en capas, multitenant por schema.**
- **Monolito:** una sola aplicación NestJS que se despliega como una unidad (no microservicios).
- **Modular:** un módulo por dominio (auth, tenants, students, campaigns, indicators, imports…), cada uno con su carpeta y responsabilidad. Un módulo usa a otro solo por los servicios que este exporta.
- **En capas:** `Controller` (HTTP, DTOs y validación) → `Service` (reglas de negocio) → `Repository` (acceso a datos con Prisma vía `CorePrismaService` o `TenantPrismaFactory`). Cada capa solo llama a la de abajo.
- **Multitenant por schema:** `public` central y un `tenant_<hex>` por colegio; el backend resuelve el schema en cada petición.
- Sin arquitectura hexagonal ni clean completa. La lógica compleja (p. ej. elegibilidad de campañas, semáforo de vigencia, validación de la carga masiva) va en funciones puras fáciles de probar.

## Roles y alcance (ADR 0004)
- Roles: `SUPER_ADMIN` (global), `INSTITUTION_ADMIN` y `STUDENT` (por colegio). Egresado es un estado del estudiante, no un rol.
- No hay docentes ni padres como usuarios. Solo colegios (no universidades).
- Consentimiento: el acudiente lo da desde la cuenta del estudiante menor de edad; el mayor de edad consiente solo.
- El documento del estudiante es único en todo el sistema (`UNIQUE` en `public`).

## Modelo de aislamiento
- **`public` (Core / plano de control):** `users` (UUID, email normalizado, password_hash, status), `roles` (scope GLOBAL/TENANT), `tenants` (name, slug, schema_name, status PROVISIONING/ACTIVE/SUSPENDED/ERROR/INACTIVE, schema_version), `tenant_memberships` (user, tenant, role, status, vigencia), `student_profiles` (índice de identidad: user + tenant + id local) y el registro global de documentos, refresh tokens, `audit_logs` (append-only), `tenant_migrations`, `tenant_context_sessions`, catálogos y geografía (localidades y barrios), tablas de métricas agregadas.
- **`tenant_<hex>` (uno por colegio, misma estructura):** estudiantes y egresados, vinculación y periodos, campañas institucionales (criterios, inscripciones, respuestas), `data_change_history`, `consent_records` (con datos del acudiente), catálogos académicos, `import_batches` y errores de validación.
- El detalle exacto de tablas lo fija el ERD (HU-05).
- Sin tablas de autenticación en los tenants. El vínculo tenant→`public.users` es por UUID, validado en servicio (no hay FK entre schemas).

## Flujo por petición
`JwtAuthGuard` (firma, iss, aud, exp, sid) → `TenantResolverGuard` (tenant existe y ACTIVE, membresía vigente o permiso SUPER_ADMIN, `schemaName` desde Core) → `TenantContext` por request (AsyncLocalStorage) → `TenantPrismaFactory` → Controller → Service → Repository → `AuditInterceptor`.

El frontend nunca envía el `schemaName`. Nunca se ejecuta `SET search_path` sobre una conexión compartida entre colegios; la estrategia concreta la decide el spike HU-70.

## Módulos NestJS (`apps/api/src`)
`common/` (guards, pipes, filters, interceptors) · `core/` (auth, users, roles, tenants, memberships, profiles, audit, migrations, health, prisma) · `tenant-platform/` (context, resolver, prisma, provisioning) · `modules/` (institutions, students, campaigns, indicators, data-updates, consents, imports, notifications) · `infrastructure/` (queue, cache, mail, observability).

## Superadmin
Opera en `public`. Para ver un colegio abre un **acceso contextual** temporal (con motivo y expiración); la auditoría guarda al superadmin como actor y `access_mode=ADMIN_IMPERSONATION`. No se emite un token que suplante al admin del colegio. Lecturas concurrentes no se bloquean. El MFA está pendiente de decidir (HU-17).

## Provisioning y migraciones
- Alta de colegio idempotente: `tenants` en PROVISIONING → lock → `CREATE SCHEMA` → migraciones → catálogos → campaña Graduados → admin inicial → health check → ACTIVE.
- Migraciones Core y tenant separadas. `TenantMigrationRunner` (CLI/job, nunca al arrancar la API) recorre todos los tenants registrados, con lock global y por tenant; cada uno queda APPLIED, FAILED o SKIPPED_APPROVED. Expand-contract y tenant canario.
- La cuenta runtime de la BD no debería crear ni borrar schemas: la credencial de provisioning está por definir (ver `DEBT.md`).

## Campañas, carga masiva e indicadores
- Campañas institucionales en el schema del colegio; distritales en `public` con su alcance (HU-41).
- Carga masiva todo o nada con plantilla fija y validación previa (ADR 0004).
- No se consultan en vivo todos los schemas: un proceso programado publica agregados en tablas Core (p. ej. `district_metrics_daily`).

## Plan del PDF (8 fases)
1 Diseño y spike Prisma · 2 Core + Auth · 3 Tenant foundation · 4 Provisioning · 5 Migration runner · 6 Módulos NexoEdu · 7 Superadmin · 8 Hardening. **Primero una prueba vertical con dos colegios** antes de construir módulos.

## Riesgo principal
Prisma con schemas dinámicos detrás del pooler de conexiones. El spike HU-70 (dos schemas, mismo cliente generado, aislamiento concurrente, runner) decide la estrategia final y se registra como ADR.
