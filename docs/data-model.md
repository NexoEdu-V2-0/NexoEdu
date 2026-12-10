# Modelo de datos — NexoEdu v2

> Estado: documentación de diseño basada en `docs/plans/contratos.md §3`. No sustituye el contrato. Las entidades marcadas como S2/S3/S4 son parte del modelo objetivo, no necesariamente de la primera migración S0.
>
> **Convención de lectura:** el contrato general establece UUID para tablas, salvo catálogos con clave natural o `smallint`. Cuando el contrato no declara el tipo SQL exacto de una columna, se indica `tipo por confirmar`; no se infiere un tipo para cerrar el diagrama. Las relaciones entre schemas se validan en servicio y no se dibujan como FK.

## 1. Inventario de las 17 tablas de v1

La clasificación describe la correspondencia conceptual, no una migración automática de datos. No se copiaron datos personales ni credenciales.

| Tabla v1 | Destino v2 (migrada / rediseñada / descartada) | Schema | Motivo |
|---|---|---|---|
| `USER_ROLES` | Descartada como tabla; roles definidos por contrato/código | `public` / shared | `Role` es un tipo compartido calculado; `MembershipRole` almacena el rol de membresía. No existe catálogo relacional de roles. |
| `CREDENTIALS` | Rediseñada como `users`, `refresh_tokens` y `one_time_tokens` | `public` | Se separa la identidad de usuario del ciclo de credenciales/sesiones; no hay autenticación dentro de tenants. |
| `DOCUMENT_TYPES` | Migrada/rediseñada | `public` | Catálogo con clave natural `code` y nombre; la referencia del estudiante usa el código. |
| `GENDERS` | Migrada/rediseñada | `public` | Catálogo centralizado con `code` y `name`. |
| `GRADES` | Migrada/rediseñada | `public` | Catálogo centralizado con `code`, `name` y `sort_order`. |
| `STATUSES` | Descartada como catálogo; rediseñada como enum | tenant | `StudentStatus` contiene `ACTIVE`, `ALUMNI`, `INACTIVE`; los estados son enums, no catálogos. |
| `LOCALITIES` | Migrada/rediseñada | `public` | Catálogo geográfico con PK `smallint`, código y nombre. |
| `NEIGHBORHOODS` | Migrada/rediseñada | `public` | Catálogo geográfico con PK `smallint`, `locality_id`, código y nombre; mantiene unicidad por localidad y nombre. |
| `PEOPLE` | Rediseñada dentro de `students` y parcialmente `public.student_profiles` | tenant + public | v2 mantiene datos personales y académicos del estudiante en `students`; `student_profiles` es el índice global de identidad, no un perfil académico. |
| `PERSONAL_CONTACTS` | Rediseñada como `student_contacts` | tenant | Contactos asociados al estudiante; sin credenciales e incluyendo `is_legal_guardian`. |
| `INSTITUTIONS` | Rediseñada como `tenants` | `public` | El tenant representa al colegio e incluye identificación, ubicación, estado y schema. |
| `STUDENT_PROFILES` | Rediseñada como `students` + `public.student_profiles` + `tenant_memberships` | tenant + public | Datos escolares viven en `students`; identidad documental global en Core; relación de acceso/historial en membresías. |
| `CAMPAIGNS` | Rediseñada como campañas institucionales y distritales | tenant + public | `tenant.campaigns` y `public.district_campaigns` son entidades separadas por alcance de operación. |
| `CAMPAIGN_SCOPE` | Rediseñada | `public` | El alcance distrital se expresa mediante `scope`, `scope_locality_ids` y `scope_tenant_ids`; no se conserva una tabla genérica de scopes. |
| `CAMPAIGN_CRITERIA` | Rediseñada como columnas de criterios | tenant + public | Los filtros opcionales son arrays y escalares en la campaña; no hay tabla relacional de criterios. |
| `CAMPAIGN_ENROLLMENTS` | Migrada/rediseñada como `campaign_enrollments` | tenant | Conserva la participación, incorpora origen y estado, y usa unicidad por estudiante/origen/campaña. |
| `UPDATES` | Rediseñada como `data_change_history` y `audit_logs` | tenant + public | Historial de cambios de campos del estudiante en tenant; auditoría de acciones del sistema en Core. No es una equivalencia uno-a-uno. |

## 2. Revisión de reglas de negocio v1

La v1 enumera RN-001 a RN-045, pero **RN-042 no aparece en el documento consultado**. Se conserva como no localizada y no se reconstruye por inferencia. “Vigente” indica que el principio sigue en v2; “adaptada” indica que cambió su implementación o alcance; “no vigente” indica que la solución v2 no mantiene esa regla como estaba formulada.

| Regla | Estado en v2 | Dónde se refleja / observación |
|---|---|---|
| RN-001 | Vigente, adaptada | Identificadores únicos: UUID en tablas; catálogos usan claves naturales o `smallint`. |
| RN-002 | Adaptada | `public.users`, `refresh_tokens`, `one_time_tokens`; el colegio precarga al estudiante y este activa la cuenta. |
| RN-003 | Adaptada | v1 separaba `PEOPLE` y `STUDENT_PROFILES`; v2 combina los datos personales/académicos en `tenant.students` y mantiene un índice global en `public.student_profiles`. |
| RN-004 | Vigente | `public.localities` → `public.neighborhoods`; la pertenencia se valida por catálogo. |
| RN-005 | Vigente, adaptada | Alcance distrital en `district_campaigns.scope` y campos asociados; elegibilidad en columnas `criteria_*`. |
| RN-006 | Adaptada | No hay tabla `USER_ROLES`; `MembershipRole` limita roles por membresía y `Role` se calcula. |
| RN-007 | Vigente | Documento único global en `public.student_profiles.document_number`; también existe en `tenant.students`. |
| RN-008 | Vigente, adaptada | `tenant.student_contacts` mantiene una relación 1:N con `students`, sin credenciales e incluye `is_legal_guardian`. El consentimiento del acudiente se evidencia además en `consent_records`. |
| RN-009 | Adaptada | El colegio guarda `locality_id` y `neighborhood_id` en `public.tenants`; la regla v1 de almacenar solo barrio no se conserva literalmente. |
| RN-010 | Vigente, adaptada | Un tenant contiene múltiples `students`; el vínculo se refleja además en `tenant_memberships`. |
| RN-011 | Adaptada | `UNIQUE(user_id)` en `public.student_profiles` y `UNIQUE(user_id)` en `tenant.students`; una membresía activa por usuario. |
| RN-012 | Vigente, adaptada | `created_by_user_id` en campañas tenant y campo equivalente en campañas distritales según contrato. |
| RN-013 | Adaptada | El alcance de campaña distrital se expresa con `scope`; no hay `CAMPAIGN_SCOPE` genérica en v2. |
| RN-014 | Vigente, adaptada | Criterios opcionales `criteria_*`; los filtros se aplican en el servicio. |
| RN-015 | Vigente | Alcance geográfico y elegibilidad permanecen como conceptos distintos. |
| RN-016 | Vigente, adaptada | Arrays y campos opcionales permiten combinar varios filtros sin filas de criterios. |
| RN-017 | Vigente | Se conserva `birth_date`; la edad se calcula con la fecha de Bogotá. |
| RN-018 | Vigente, adaptada | Campañas tienen `starts_at` y `ends_at`; validación de fechas según reglas del dominio. |
| RN-019 | Vigente con aclaración | `created_at` es independiente de `starts_at`/`ends_at`; no se sustituye la fecha de inicio por creación. |
| RN-020 | Vigente, adaptada | `UNIQUE(student_id, campaign_origin, campaign_id)` en `campaign_enrollments`. |
| RN-021 | Vigente | `enrolled_at` registra la fecha/hora de inscripción. |
| RN-022 | Vigente, adaptada | `data_change_history` conserva cambios de campos; `audit_logs` conserva acciones del sistema. |
| RN-023 | Vigente, adaptada | Historiales admiten múltiples eventos por actor/estudiante; no se limita a un evento por persona. |
| RN-024 | Adaptada | Alcance distrital por localidades o tenants, sin enumerar instituciones individuales cuando el alcance geográfico basta. |
| RN-025 | Vigente | La autorización y el aislamiento por institución se aplican en backend/tenant context. |
| RN-026 | Vigente | Autorización institucional se aplica en la capa de aplicación; no basta con las relaciones de BD. |
| RN-027 | Vigente | Datos institucionales en `public.tenants`; datos personales del estudiante en `tenant.students`. |
| RN-028 | Adaptada | Catálogos de referencia centralizados; roles y estados son enums/tipos, no tablas de catálogo. |
| RN-029 | Vigente, adaptada | FK dentro de cada schema; referencias entre Core y tenant se validan en servicio, sin FK cross-schema. |
| RN-030 | Vigente, adaptada | Ciclos de vida específicos: usuarios deshabilitados, tenants inactivos, membresías cerradas; auditoría/consentimiento append-only; filas temporales de importación eliminadas al completar. |
| RN-031 | Vigente, adaptada | Campañas conservan sus datos generales separados conceptualmente de alcance y criterios, aunque criterios se modelan como columnas. |
| RN-032 | Vigente | Ubicaciones deben corresponder a catálogos válidos; barrio debe pertenecer a localidad. |
| RN-033 | Adaptada | v2 almacena localidad y barrio del colegio en `tenants`; se debe validar que el barrio corresponda a la localidad. |
| RN-034 | Adaptada | La relación estudiante-colegio se expresa con `students`, `student_profiles` y `tenant_memberships`; ya no existe el perfil académico v1. |
| RN-035 | Vigente, adaptada | Criterios opcionales; vacío o no especificado significa que no filtra. |
| RN-036 | Vigente | La inscripción requiere una campaña válida; la integridad local se define en el schema tenant. |
| RN-037 | Vigente | `campaign_enrollments.student_id` referencia al estudiante del mismo tenant. |
| RN-038 | Vigente | Inscripciones conservan su historial aunque cambien los datos del estudiante. |
| RN-039 | Vigente, adaptada | Unicidad de valores de catálogo mediante claves naturales/constraints según el catálogo. |
| RN-040 | Adaptada | UUID general; excepción explícita de catálogos con clave natural o `smallint`. |
| RN-041 | Vigente | Campos esenciales no nulos según contrato; nulabilidad específica debe respetar §3. |
| RN-042 | No localizada | No se encontró RN-042 en el documento de reglas v1 consultado. Requiere confirmar si existe otra fuente. |
| RN-043 | Vigente, adaptada | Creador y entidad beneficiaria son conceptos distintos; creador se identifica por usuario. |
| RN-044 | Vigente, adaptada | Alcance distrital por localidad/tenant permite resolver colegios sin almacenar cada uno como scope. |
| RN-045 | Vigente | Autorización pertenece al backend; la BD mantiene integridad y relaciones. |

## 3. ERD — schema `public` (Core)

Este diagrama representa tablas de Core definidas en §3.2 y tablas de S2/S3/S4 identificadas en el contrato. Las columnas sin tipo SQL explícito en §3.2 se anotan como `tipo_por_confirmar` para evitar inventar detalles. Los atributos de campañas distritales y métricas se documentan en sus secciones contractuales.

```mermaid
erDiagram
  users {
    uuid id PK
    varchar email UK
    varchar password_hash
    UserStatus status
    boolean is_super_admin
    timestamptz password_changed_at
    timestamptz last_login_at
    text mfa_secret
    timestamptz created_at
    timestamptz updated_at
  }
  tenants {
    uuid id PK
    varchar name
    varchar dane_code UK
    varchar slug UK
    varchar schema_name UK
    varchar address
    varchar phone
    varchar email
    varchar website
    numeric latitude
    numeric longitude
    smallint locality_id
    smallint neighborhood_id
    TenantStatus status
    varchar schema_version
    text provisioning_error
    timestamptz created_at
    timestamptz updated_at
  }
  tenant_memberships {
    uuid id PK
    uuid user_id FK
    uuid tenant_id FK
    MembershipRole role
    MembershipStatus status
    timestamptz started_at
    timestamptz ended_at
    varchar end_reason
    timestamptz created_at
    timestamptz updated_at
    varchar uq_user_active UK
  }
  student_profiles {
    uuid id PK
    varchar document_type_code
    varchar document_number UK
    uuid tenant_id
    uuid user_id UK
    uuid student_id
    timestamptz created_at
  }
  refresh_tokens {
    uuid id PK
    uuid user_id FK
    uuid session_id
    char token_hash UK
    timestamptz expires_at
    timestamptz revoked_at
    uuid replaced_by_id
    varchar ip
    varchar user_agent
    timestamptz created_at
  }
  one_time_tokens {
    uuid id PK
    uuid user_id FK
    OneTimeTokenPurpose purpose
    char token_hash UK
    timestamptz expires_at
    timestamptz used_at
    timestamptz created_at
  }
  audit_logs {
    uuid id PK
    uuid actor_user_id
    varchar actor_role
    uuid tenant_id
    varchar action
    varchar entity_type
    uuid entity_id
    AccessMode access_mode
    varchar ip
    uuid correlation_id
    jsonb metadata
    timestamptz created_at
  }
  tenant_migration_runs {
    uuid id PK
    uuid tenant_id FK
    varchar migration_name
    varchar status
    text error
    timestamptz started_at
    timestamptz finished_at
  }
  document_types {
    varchar code PK
    varchar name
    boolean is_active
  }
  genders {
    varchar code PK
    varchar name
    boolean is_active
  }
  grades {
    varchar code PK
    varchar name
    smallint sort_order
    boolean is_active
  }
  localities {
    smallint id PK
    varchar code
    varchar name
    boolean is_active
  }
  neighborhoods {
    smallint id PK
    smallint locality_id FK
    varchar name
    varchar code
    boolean is_active
  }
  consent_policies {
    varchar version PK
    text content
    timestamptz published_at
    boolean is_current
  }
  district_campaigns {
    uuid id PK
    varchar scope
    smallint_array scope_locality_ids
    uuid_array scope_tenant_ids
    varchar criteria_grades
    varchar criteria_statuses
    smallint_array criteria_locality_ids
    smallint_array criteria_neighborhood_ids
    smallint criteria_min_age
    smallint criteria_max_age
    boolean criteria_ready_to_graduate
  }
  notifications {
    uuid id PK
  }
  school_metrics_daily {
    date metric_date UK
    uuid tenant_id FK
    varchar metric_key UK
    varchar category UK
    varchar dimension_key UK
    varchar dimension_value UK
    numeric value
  }
  district_metrics_daily {
    date metric_date UK
    varchar metric_key UK
    varchar category UK
    varchar dimension_key UK
    varchar dimension_value UK
    numeric value
  }
  tenant_access_sessions {
    uuid id PK
    uuid tenant_id
    uuid user_id
  }
  users ||--o{ tenant_memberships : has
  tenants ||--o{ tenant_memberships : contains
  users ||--o{ refresh_tokens : owns
  users ||--o{ one_time_tokens : owns
  tenants ||--o{ tenant_migration_runs : tracks
  localities ||--o{ neighborhoods : contains
  tenants }o..|| localities : locality_catalog_reference
  tenants }o..|| neighborhoods : neighborhood_catalog_reference
  tenants ||--o{ school_metrics_daily : aggregates
```

**Notas del ERD Core**

- `users.mfa_secret` es `text`, admite `NULL` y se utiliza en Sprint 4 (MFA).

- En ambas tablas de métricas, `category` es `varchar NOT NULL DEFAULT 'all'`. Índices de lectura: `school_metrics_daily(tenant_id, metric_key, metric_date)` y `district_metrics_daily(metric_key, metric_date)`.

- El índice único parcial de membresías es `UNIQUE(user_id) WHERE status = 'ACTIVE'`; la etiqueta `uq_user_active` representa ese índice, no una columna real.
- `student_profiles.tenant_id`, `user_id`, `student_id` son referencias lógicas al tenant/usuario/estudiante. No hay FK entre schemas.
- `tenants.schema_name` tiene `CHECK (schema_name ~ '^tenant_[0-9a-f]{12}
- `district_campaigns`, `notifications`, `tenant_access_sessions` y algunas relaciones de métricas son de sprints posteriores. El contrato no detalla todos sus campos; el ERD muestra únicamente los atributos declarados.
- El tipo exacto de los arrays enum de criterios y de varios campos no está totalmente especificado en el contrato; verificar contra la migración cuando se implemente.

## 4. ERD — schema `tenant_<hex>`

```mermaid
erDiagram
  students {
    uuid id PK
    uuid user_id UK
    varchar document_type_code
    varchar document_number UK
    varchar first_names
    varchar last_names
    date birth_date
    varchar gender_code
    varchar email
    varchar phone
    varchar address
    smallint locality_id
    smallint neighborhood_id
    varchar grade_code
    varchar group_name
    StudentStatus status
    boolean ready_to_graduate
    timestamptz graduated_at
    OccupationStatus occupation_status
    varchar occupation_place
    timestamptz occupation_since
    timestamptz data_updated_at
    timestamptz created_at
    timestamptz updated_at
  }
  data_change_history {
    uuid id PK
    uuid student_id FK
    varchar field
    text old_value
    text new_value
    uuid changed_by_user_id
    ChangeSource source
    timestamptz changed_at
  }
  student_contacts {
    uuid id PK
    uuid student_id FK
    boolean is_legal_guardian
  }
  consent_records {
    uuid id PK
    uuid student_id FK
    uuid user_id
    varchar policy_version
    ConsentGivenBy given_by
    varchar guardian_full_name
    varchar guardian_document_type
    varchar guardian_document_number
    varchar guardian_relationship
    varchar ip
    varchar user_agent
    timestamptz accepted_at
  }
  import_batches {
    uuid id PK
    varchar file_name
    char file_sha256
    ImportStatus status
    integer total_rows
    integer error_count
    integer imported_count
    uuid uploaded_by_user_id
    timestamptz created_at
    timestamptz finished_at
  }
  import_errors {
    uuid id PK
    uuid batch_id FK
    integer row_number
    varchar column
    varchar code
    text message
  }
  import_rows {
    uuid id PK
    uuid batch_id FK
    integer row_number
    jsonb data
  }
  campaigns {
    uuid id PK
    varchar title
    text description
    timestamptz starts_at
    timestamptz ends_at
    CampaignStatus status
    boolean is_system
    varchar system_key
    text_array criteria_grades
    StudentStatus_array criteria_statuses
    smallint_array criteria_locality_ids
    smallint_array criteria_neighborhood_ids
    smallint criteria_min_age
    smallint criteria_max_age
    boolean criteria_ready_to_graduate
    text_array fields_to_update
    text email_message
    uuid created_by_user_id
    timestamptz created_at
    timestamptz updated_at
  }
  campaign_enrollments {
    uuid id PK
    uuid student_id FK
    CampaignOrigin campaign_origin
    uuid campaign_id
    EnrollmentStatus status
    timestamptz enrolled_at
    timestamptz updated_at
  }
  students ||--o{ data_change_history : changes
  students ||--o{ student_contacts : has_contacts
  students ||--o{ consent_records : consents
  import_batches ||--o{ import_errors : reports
  import_batches ||--o{ import_rows : stages
  students ||--o{ campaign_enrollments : enrolls
```

**Notas del ERD tenant**

- `campaign_enrollments.campaign_id` depende de `campaign_origin`: campaña institucional en el schema tenant o campaña distrital en `public`. No se declara FK cross-schema.
- `students.user_id` referencia lógicamente a `public.users.id`; se valida en servicio.
- `import_rows.data` contiene filas normalizadas temporalmente y se elimina al completar la importación.
- `student_contacts` mantiene una relación 1:N con `students`, no tiene credenciales e incluye `is_legal_guardian`.
- `consent_records` es append-only. El consentimiento es obligatorio para usar el sistema, pero no para crear ni importar estudiantes. Los datos de acudiente solo se registran cuando `given_by = GUARDIAN`.

## 5. Diccionario de datos y datos personales

| Tabla | Propósito | Datos personales / sensibles |
|---|---|---|
| `public.users` | Identidad y estado de acceso global | Email, hash de contraseña, fechas de actividad y secreto MFA (cuando aplique). |
| `public.tenants` | Registro del colegio y configuración de su schema | Datos de contacto institucionales y ubicación del colegio (dirección, teléfono, email, website, latitud y longitud). |
| `public.tenant_memberships` | Relación histórica usuario-colegio y rol | Identificadores de usuario; no almacenar datos de estudiantes en metadata. |
| `public.student_profiles` | Índice global para unicidad documental y resolución del estudiante | Tipo/número de documento e identificadores vinculados. |
| `public.refresh_tokens` | Sesiones y revocación de refresh tokens | Hash de token, IP, user-agent e identificadores de sesión. |
| `public.one_time_tokens` | Activación y recuperación de contraseña | Hash de token y relación con usuario. |
| `public.audit_logs` | Trazabilidad de acciones | Actor, IP, entidad y metadata; no incluir datos personales en metadata. |
| `public.tenant_migration_runs` | Seguimiento de migraciones por tenant | No debería contener datos personales; `error` debe evitar secretos/datos personales. |
| `public.document_types` | Catálogo de documentos | Código, nombre y `is_active`. |
| `public.genders` | Catálogo de género | Código, nombre y `is_active`. |
| `public.grades` | Catálogo de grados | Código, nombre, orden y `is_active`; grado 0 (Transición) pendiente de decisión. |
| `public.localities` | Catálogo de localidades | Código, nombre y `is_active`. |
| `public.neighborhoods` | Catálogo de barrios | Localidad, nombre, código y `is_active`. |
| `public.consent_policies` | Versiones de políticas de consentimiento | Texto normativo; no contiene datos de quien consiente. |
| `public.district_campaigns` | Campañas distritales, alcance y elegibilidad | Criterios agregados; evitar incluir listas de personas. |
| `public.notifications` | Notificaciones globales | El contrato consultado no detalla columnas; revisar al implementar para identificar datos personales. |
| `public.school_metrics_daily` | Agregados diarios por colegio | Métricas agregadas; pueden derivarse de población estudiantil. |
| `public.district_metrics_daily` | Agregados diarios distritales | Métricas agregadas; el endpoint oculta conteos de 1 a 4. |
| `public.tenant_access_sessions` | Acceso contextual temporal | Identificadores de usuario/tenant y motivo/expiración según diseño futuro. |
| `tenant.student_contacts` | Contactos de un estudiante (relación 1:N); sin credenciales e incluye `is_legal_guardian` | Datos identificativos y de contacto; otros atributos deben detallarse en el contrato. |
| `tenant.students` | Registro personal, académico y de contacto del estudiante | Nombres, documento, nacimiento, género, email, teléfono, dirección y ubicación residencial. |
| `tenant.data_change_history` | Historial de cambios de campos del estudiante | Valores anteriores/nuevos, actor e identificador de estudiante; puede contener datos personales. |
| `tenant.consent_records` | Evidencia de consentimiento | Identidad del estudiante y del acudiente, documento, parentesco, IP, user-agent y fecha. |
| `tenant.import_batches` | Metadatos de carga masiva | Nombre de archivo, hash, usuario que carga; evitar nombres de archivo con datos personales. |
| `tenant.import_errors` | Errores de validación por fila/columna | Mensajes no deben reproducir datos personales de la fila. |
| `tenant.import_rows` | Almacenamiento temporal de filas válidas | Puede contener el conjunto de datos personales importado; se elimina al finalizar. |
| `tenant.campaigns` | Campañas institucionales, criterios y configuración | Mensajes/campos solicitados; no almacenar listados personales dentro de criterios. |
| `tenant.campaign_enrollments` | Participación de estudiantes en campañas | Relación estudiante-campaña, estado y fechas de participación. |

## 6. Límites y puntos por confirmar

- El grado `0` (Transición) del catálogo `grades` está pendiente de decisión del equipo.

1. Los tipos SQL exactos de columnas no descritos en `contratos.md §3` deben confirmarse al crear/consultar los schemas Prisma y migraciones.
2. La lista de columnas completa de `district_campaigns`, `notifications` y `tenant_access_sessions` no está definida en §3.2; este documento no inventa las que faltan.
3. RN-042 no aparece en el documento v1 consultado. Se requiere confirmar con el equipo si existe otra versión de las reglas.
4. La validación de coherencia entre `tenants.locality_id` y `tenants.neighborhood_id` debe quedar garantizada por la restricción/servicio que se defina en implementación.
5. La carga masiva cruza Core y tenant; el diseño transaccional pertenece a HU-38 y no se decide en este ERD.
)`.
- `district_campaigns`, `notifications`, `tenant_access_sessions` y algunas relaciones de métricas son de sprints posteriores. El contrato no detalla todos sus campos; el ERD muestra únicamente los atributos declarados.
- El tipo exacto de los arrays enum de criterios y de varios campos no está totalmente especificado en el contrato; verificar contra la migración cuando se implemente.

## 4. ERD — schema `tenant_<hex>`

```mermaid
erDiagram
  students {
    uuid id PK
    uuid user_id UK
    varchar document_type_code
    varchar document_number UK
    varchar first_names
    varchar last_names
    date birth_date
    varchar gender_code
    varchar email
    varchar phone
    varchar address
    smallint locality_id
    smallint neighborhood_id
    varchar grade_code
    varchar group_name
    StudentStatus status
    boolean ready_to_graduate
    timestamptz graduated_at
    OccupationStatus occupation_status
    varchar occupation_place
    timestamptz occupation_since
    timestamptz data_updated_at
    timestamptz created_at
    timestamptz updated_at
  }
  data_change_history {
    uuid id PK
    uuid student_id FK
    varchar field
    text old_value
    text new_value
    uuid changed_by_user_id
    ChangeSource source
    timestamptz changed_at
  }
  student_contacts {
    uuid id PK
    uuid student_id FK
    boolean is_legal_guardian
  }
  consent_records {
    uuid id PK
    uuid student_id FK
    uuid user_id
    varchar policy_version
    ConsentGivenBy given_by
    varchar guardian_full_name
    varchar guardian_document_type
    varchar guardian_document_number
    varchar guardian_relationship
    varchar ip
    varchar user_agent
    timestamptz accepted_at
  }
  import_batches {
    uuid id PK
    varchar file_name
    char file_sha256
    ImportStatus status
    integer total_rows
    integer error_count
    integer imported_count
    uuid uploaded_by_user_id
    timestamptz created_at
    timestamptz finished_at
  }
  import_errors {
    uuid id PK
    uuid batch_id FK
    integer row_number
    varchar column
    varchar code
    text message
  }
  import_rows {
    uuid id PK
    uuid batch_id FK
    integer row_number
    jsonb data
  }
  campaigns {
    uuid id PK
    varchar title
    text description
    timestamptz starts_at
    timestamptz ends_at
    CampaignStatus status
    boolean is_system
    varchar system_key
    text_array criteria_grades
    StudentStatus_array criteria_statuses
    smallint_array criteria_locality_ids
    smallint_array criteria_neighborhood_ids
    smallint criteria_min_age
    smallint criteria_max_age
    boolean criteria_ready_to_graduate
    text_array fields_to_update
    text email_message
    uuid created_by_user_id
    timestamptz created_at
    timestamptz updated_at
  }
  campaign_enrollments {
    uuid id PK
    uuid student_id FK
    CampaignOrigin campaign_origin
    uuid campaign_id
    EnrollmentStatus status
    timestamptz enrolled_at
    timestamptz updated_at
  }
  students ||--o{ data_change_history : changes
  students ||--o{ student_contacts : has_contacts
  students ||--o{ consent_records : consents
  import_batches ||--o{ import_errors : reports
  import_batches ||--o{ import_rows : stages
  students ||--o{ campaign_enrollments : enrolls
```

**Notas del ERD tenant**

- `campaign_enrollments.campaign_id` depende de `campaign_origin`: campaña institucional en el schema tenant o campaña distrital en `public`. No se declara FK cross-schema.
- `students.user_id` referencia lógicamente a `public.users.id`; se valida en servicio.
- `import_rows.data` contiene filas normalizadas temporalmente y se elimina al completar la importación.
- `student_contacts` mantiene una relación 1:N con `students`, no tiene credenciales e incluye `is_legal_guardian`.
- `consent_records` es append-only. El consentimiento es obligatorio para usar el sistema, pero no para crear ni importar estudiantes. Los datos de acudiente solo se registran cuando `given_by = GUARDIAN`.

## 5. Diccionario de datos y datos personales

| Tabla | Propósito | Datos personales / sensibles |
|---|---|---|
| `public.users` | Identidad y estado de acceso global | Email, hash de contraseña, fechas de actividad y secreto MFA (cuando aplique). |
| `public.tenants` | Registro del colegio y configuración de su schema | Datos de contacto institucionales y ubicación del colegio (dirección, teléfono, email, website, latitud y longitud). |
| `public.tenant_memberships` | Relación histórica usuario-colegio y rol | Identificadores de usuario; no almacenar datos de estudiantes en metadata. |
| `public.student_profiles` | Índice global para unicidad documental y resolución del estudiante | Tipo/número de documento e identificadores vinculados. |
| `public.refresh_tokens` | Sesiones y revocación de refresh tokens | Hash de token, IP, user-agent e identificadores de sesión. |
| `public.one_time_tokens` | Activación y recuperación de contraseña | Hash de token y relación con usuario. |
| `public.audit_logs` | Trazabilidad de acciones | Actor, IP, entidad y metadata; no incluir datos personales en metadata. |
| `public.tenant_migration_runs` | Seguimiento de migraciones por tenant | No debería contener datos personales; `error` debe evitar secretos/datos personales. |
| `public.document_types` | Catálogo de documentos | Código, nombre y `is_active`. |
| `public.genders` | Catálogo de género | Código, nombre y `is_active`. |
| `public.grades` | Catálogo de grados | Código, nombre, orden y `is_active`; grado 0 (Transición) pendiente de decisión. |
| `public.localities` | Catálogo de localidades | Código, nombre y `is_active`. |
| `public.neighborhoods` | Catálogo de barrios | Localidad, nombre, código y `is_active`. |
| `public.consent_policies` | Versiones de políticas de consentimiento | Texto normativo; no contiene datos de quien consiente. |
| `public.district_campaigns` | Campañas distritales, alcance y elegibilidad | Criterios agregados; evitar incluir listas de personas. |
| `public.notifications` | Notificaciones globales | El contrato consultado no detalla columnas; revisar al implementar para identificar datos personales. |
| `public.school_metrics_daily` | Agregados diarios por colegio | Métricas agregadas; pueden derivarse de población estudiantil. |
| `public.district_metrics_daily` | Agregados diarios distritales | Métricas agregadas; el endpoint oculta conteos de 1 a 4. |
| `public.tenant_access_sessions` | Acceso contextual temporal | Identificadores de usuario/tenant y motivo/expiración según diseño futuro. |
| `tenant.student_contacts` | Contactos de un estudiante (relación 1:N); sin credenciales e incluye `is_legal_guardian` | Datos identificativos y de contacto; otros atributos deben detallarse en el contrato. |
| `tenant.students` | Registro personal, académico y de contacto del estudiante | Nombres, documento, nacimiento, género, email, teléfono, dirección y ubicación residencial. |
| `tenant.data_change_history` | Historial de cambios de campos del estudiante | Valores anteriores/nuevos, actor e identificador de estudiante; puede contener datos personales. |
| `tenant.consent_records` | Evidencia de consentimiento | Identidad del estudiante y del acudiente, documento, parentesco, IP, user-agent y fecha. |
| `tenant.import_batches` | Metadatos de carga masiva | Nombre de archivo, hash, usuario que carga; evitar nombres de archivo con datos personales. |
| `tenant.import_errors` | Errores de validación por fila/columna | Mensajes no deben reproducir datos personales de la fila. |
| `tenant.import_rows` | Almacenamiento temporal de filas válidas | Puede contener el conjunto de datos personales importado; se elimina al finalizar. |
| `tenant.campaigns` | Campañas institucionales, criterios y configuración | Mensajes/campos solicitados; no almacenar listados personales dentro de criterios. |
| `tenant.campaign_enrollments` | Participación de estudiantes en campañas | Relación estudiante-campaña, estado y fechas de participación. |

## 6. Límites y puntos por confirmar

- El grado `0` (Transición) del catálogo `grades` está pendiente de decisión del equipo.

1. Los tipos SQL exactos de columnas no descritos en `contratos.md §3` deben confirmarse al crear/consultar los schemas Prisma y migraciones.
2. La lista de columnas completa de `district_campaigns`, `notifications` y `tenant_access_sessions` no está definida en §3.2; este documento no inventa las que faltan.
3. RN-042 no aparece en el documento v1 consultado. Se requiere confirmar con el equipo si existe otra versión de las reglas.
4. La validación de coherencia entre `tenants.locality_id` y `tenants.neighborhood_id` debe quedar garantizada por la restricción/servicio que se defina en implementación.
5. La carga masiva cruza Core y tenant; el diseño transaccional pertenece a HU-38 y no se decide en este ERD.
