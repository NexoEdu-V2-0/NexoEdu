# Arquitectura de NexoEdu v2

Resumen operativo del PDF `Propuesta_Arquitectura_Multitenant_NexoEdu` (v1.0, nov 2026), que es la base aceptada. Ante dudas, manda el PDF; los cambios se registran como ADR.

## Estilo arquitectónico (ADR 0003)
**Monolito modular en capas, multitenant por schema.**
- **Monolito:** una sola aplicación NestJS que se despliega como una unidad (no microservicios).
- **Modular:** un módulo por dominio (auth, tenants, students, campaigns, indicators, imports…), cada uno con su carpeta y responsabilidad. Un módulo usa a otro solo por los servicios que este exporta.
- **En capas:** `Controller` (HTTP, DTOs y validación) → `Service` (reglas de negocio) → `Repository` (acceso a datos con Prisma vía `CorePrismaService` o `TenantPrismaFactory`). Cada capa solo llama a la de abajo.
- **Multitenant por schema:** `public` central y un `tenant_<hex>` por institución; el backend resuelve el schema en cada petición.
- Sin arquitectura hexagonal ni clean completa. La lógica compleja (p. ej. elegibilidad de campañas, semáforo de vigencia) va en funciones puras fáciles de probar.

## Modelo de aislamiento
- **`public` (Core / plano de control):** `users` (UUID, email y username normalizados, password_hash, status), `roles` (SUPER_ADMIN, INSTITUTION_ADMIN, STUDENT, ALUMNI, TEACHER; scope GLOBAL/TENANT), `permissions`, `role_permissions`, `tenants` (name, slug, schema_name, status PROVISIONING/ACTIVE/SUSPENDED/ERROR/INACTIVE, schema_version), `tenant_memberships` (user, tenant, role, status, vigencia), `student_profiles` y `teacher_profiles` (índice de identidad: user + tenant + id local), `audit_logs` (append-only), `tenant_migrations`, `tenant_context_sessions` (opcional).
- **`tenant_<hex>` (uno por institución, misma estructura):** estudiantes/egresados, acudientes, vinculación y periodos, campañas institucionales (targets, preguntas, respuestas), `profile_updates`, `data_change_history`, `consent_records`, catálogos académicos, `import_batches`/`import_rows`/`validation_errors`.
- Sin tablas de autenticación en los tenants. El vínculo tenant→`public.users` es por UUID, validado en servicio (no hay FK entre schemas).
- ⚠️ Por decidir: catálogos geográficos (localidades, 187 barrios de Barranquilla) probablemente en Core.

## Flujo por petición
`JwtAuthGuard` (firma, iss, aud, exp, sid) → `TenantResolverGuard` (tenant existe y ACTIVE, membresía vigente o permiso SUPER_ADMIN, `schemaName` desde Core) → `TenantContext` por request → `TenantPrismaFactory` → Controller → Service → Repository → `AuditInterceptor`.

## Módulos NestJS (`apps/api/src`)
`common/` (guards, pipes, filters, interceptors) · `core/` (auth, users, roles, permissions, tenants, memberships, profiles, audit, migrations, health, prisma) · `tenant-platform/` (context, resolver, prisma, provisioning) · `modules/` (institutions, students, alumni, teachers, campaigns, indicators, data-updates, consents, imports, exports) · `infrastructure/` (queue, cache, observability).

## Superadmin
Opera en `public`. Para ver una institución abre un **contexto administrativo** temporal (con MFA, motivo y expiración); la auditoría guarda al superadmin como actor y `access_mode=ADMIN_IMPERSONATION`. No se emite un token que suplante al admin del colegio. Lecturas concurrentes no se bloquean.

## Provisioning y migraciones
- Alta de institución idempotente: `tenants` en PROVISIONING → lock → `CREATE SCHEMA` → migraciones → catálogos → admin inicial → health check → ACTIVE.
- Migraciones Core y tenant separadas. `TenantMigrationRunner` (CLI/job, nunca al arrancar la API) recorre todos los tenants registrados, con lock global y por tenant; cada uno queda APPLIED, FAILED o SKIPPED_APPROVED. Expand-contract y tenant canario.
- La cuenta runtime de la BD no puede crear ni borrar schemas.

## Métricas distritales
No se consultan en vivo todos los schemas: un proceso asíncrono publica agregados en tablas Core (p. ej. `district_metrics_daily`).

## Plan del PDF (8 fases)
1 Diseño y spike Prisma · 2 Core + Auth · 3 Tenant foundation · 4 Provisioning · 5 Migration runner · 6 Módulos NexoEdu · 7 Superadmin · 8 Hardening. **Primero una prueba vertical con dos tenants** antes de construir módulos.

## Riesgo principal
Prisma con schemas dinámicos. El spike del Anexo B (dos schemas, mismo cliente generado, aislamiento concurrente, runner) decide la estrategia final y se registra como ADR.
