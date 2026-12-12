# 0005 — Modelo de datos Core y tenant

- **Estado:** Aceptada
- **Fecha:** 2026-12-09 (propuesta) · 2026-12-11 (aceptada)
- **Decide:** Habith
- **¿Se aparta del PDF de arquitectura?:** Sí (modelo de identidad/membresías y simplificación del alcance funcional conforme a ADR 0004 y contratos §3)

## Contexto

NexoEdu v2 utiliza un monolito modular multitenant por schema: un schema central `public` y un schema `tenant_<hex>` por colegio. El modelo debe preservar el aislamiento de datos institucionales, permitir autenticación global y mantener una identidad documental única en todo el sistema.

El PDF de arquitectura aceptado es la base técnica, pero los contratos compartidos y ADR 0004 concretan el alcance funcional vigente: solo existen los roles `SUPER_ADMIN`, `INSTITUTION_ADMIN` y `STUDENT`; no hay docentes ni padres como usuarios; el colegio precarga estudiantes y estos activan su cuenta; el documento del estudiante es único globalmente.

## Opciones

1. **Mantener el modelo relacional del PDF sin ajustes:** conserva su selector de colegio y el modelo de múltiples membresías activas, pero no coincide con la decisión posterior de un solo colegio activo por usuario.
2. **Separar Core y datos institucionales por schema según contratos §3:** centraliza identidad, tenants, membresías, catálogos y auditoría en `public`; guarda información personal/académica y operación institucional en cada tenant. Mantiene una única membresía activa y su historial.

## Decisión

Se elige la opción 2, conforme al contrato compartido:

- **Core (`public`):** usuarios, tenants, membresías, índice global de identidad/documentos, tokens, auditoría, migraciones, catálogos geográficos y de referencia. Los datos globales necesarios para resolver tenant y autenticar no se duplican en los schemas institucionales.
- **Tenant (`tenant_<hex>`):** estudiantes y egresados, cambios de datos, consentimientos, importaciones, campañas institucionales e inscripciones.
- **Catálogos en `public`:** tipos de documento, géneros, grados, localidades y barrios se centralizan para evitar divergencias entre colegios y permitir validaciones comunes. Los estados que gobiernan lógica del código son enums, no tablas de catálogo.
- **UUID:** se utiliza como identificador general para entidades; los catálogos conservan claves naturales o `smallint` según contrato.
- **Documento único global:** `public.student_profiles.document_number` tiene unicidad global. El registro enlaza `tenant_id`, `user_id` y `student_id`; no se crea FK entre schemas.
- **Una membresía activa:** `tenant_memberships` conserva membresías anteriores, pero un índice único parcial impide más de una fila `ACTIVE` por `user_id`. El login y el TenantGuard resuelven el colegio a partir de esa membresía, sin selector de colegio.
- **Traslado:** se cierra la membresía actual con `DISABLED`, `ended_at` y `end_reason='TRANSFER'`; se crea una nueva membresía activa. El índice global se actualiza y el registro local anterior queda `INACTIVE`. El flujo completo permanece como deuda de producto/implementación.
- **Relaciones entre schemas:** no se crean FK cross-schema. El vínculo por UUID se valida en el servicio. El frontend no proporciona `schemaName`; el backend lo resuelve desde Core y el contexto autenticado.
- **Campañas:** las institucionales viven en el tenant; las distritales en `public`. Los criterios de elegibilidad se expresan como arrays/campos opcionales y no como tabla relacional independiente.

Esta ADR registra el modelo y sus decisiones de diseño. Los cambios al contrato se reflejan en `docs/plans/contratos.md §3` en este mismo PR y requieren revisión y aprobación de Habith.

## Consecuencias

- El login y la resolución de tenant consultan la única membresía activa.
- La unicidad documental se garantiza en Core; las operaciones que escriben Core y tenant deben coordinarse desde el servicio sin FK cross-schema.
- La separación evita tablas de autenticación en cada colegio y concentra los catálogos compartidos.
- El índice único parcial requiere SQL manual en la migración, porque Prisma no lo genera directamente.
- El modelo de traslado está representado, pero el flujo completo sigue fuera del backlog actual (DEBT #4).
- El ERD de `docs/data-model.md` documenta el modelo objetivo; los tipos SQL o columnas no detallados en el contrato deben confirmarse al crear las migraciones.
- Grados: el catálogo `grades` cubre de 1.° a 11.°. Transición (preescolar, "grado 0") queda fuera del alcance.

## Puntos abiertos resueltos al aceptar (11 dic 2026)

- **RN-042:** no existió. Fue un salto en la numeración de las reglas de la v1, no una regla perdida.
- **Grado 0 (Transición):** no se incluye. El sistema maneja de 1.° a 11.°.
- **Traslado de colegio:** el modelo lo soporta; el flujo completo sigue como deuda (DEBT #4).
- **`notifications` y `tenant_access_sessions`:** se definen en S3 y S4, en sus historias.
