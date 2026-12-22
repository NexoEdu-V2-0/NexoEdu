# Sprint 3 — Campañas + graduados (lunes 28 de diciembre de 2026 a domingo 3 de enero de 2027)

**Objetivo del sprint:** el corazón del producto. El superadmin publica campañas distritales y el colegio las institucionales; cada estudiante ve solo las campañas para las que es elegible, se inscribe, actualiza sus datos y recibe la confirmación por correo. Cada colegio tiene su campaña Graduados obligatoria para grado 11 "por graduarse". El admin sigue el avance, gradúa estudiantes y los egresados registran su ocupación. Por debajo: auditoría completa, colas, notificaciones, alertas, métricas precalculadas con sus endpoints de lectura y datos demo realistas.

**Viene de S2:** estudiantes completos, `StudentIdentityService`, `StudentHistoryService`, `getFreshnessLight`, activación, consentimiento con `ConsentGuard`, correo real con cola, Redis/BullMQ, carga masiva síncrona, `csvEscape`, ADR 0007 (campañas), ADR 0008 (transacción), roles de BD.

**Deja para S4:** endpoints de indicadores listos y validados (S4 solo pinta), datos demo, auditoría consultable, notificaciones, alertas, recuperación de contraseña. **S4 no agrega tablas nuevas salvo `tenant_access_sessions` (HU-21).**

Nota de calendario: el 1 de enero es festivo. Ninguna entrega obligatoria el viernes 1.

## Reparto (una HU, un dueño; aprobado por Habith el 12 dic)

Cada historia y todas sus subtareas son de una sola persona. Las HU mixtas se parten: la HU de back conserva su clave de Jira y la pantalla pasa a una HU hermana con sufijo F (HU-43 y HU-43F). La primera subtarea de cada HU de back es publicar el contrato (tipos en `@nexoedu/shared` y fila en `contratos.md`), mergeado el primer día del sprint; la HU F arranca contra ese contrato con datos simulados.

| Persona | Trabajo | Historias |
|---|---|---|
| Daniel | Campañas (tablas y CRUD), Graduados, correo de confirmación y recuperación de contraseña (back) | HU-43, HU-46, HU-45, HU-15 |
| Jorge | Auditoría completa, colas para la carga masiva, métricas + endpoints de lectura, alertas, imagen de campaña (back + Azure) | HU-16, HU-39, HU-53, HU-74, HU-76 |
| Habith | Elegibilidad, "Mis campañas" e inscripción (back) y seguimiento (back): una sola cadena | HU-42, HU-44, HU-47 |
| Oscar | Datos demo; back de editar/desactivar colegio (sigue a su HU-24), de graduar y ocupación de egresados, de notificaciones y el endpoint del historial (sigue a su base de S2), desde el 14 dic | HU-09, HU-25, HU-34, HU-35, HU-50, HU-32 |
| José | **Todo el frontend del sprint** (desde el 14 dic): pantallas del admin del colegio (campañas, Graduados, graduar, historial, barra de progreso, imagen de campaña, seguimiento), del estudiante (Mis campañas, ocupación, contraseña, campana de notificaciones) y del superadmin (auditoría, editar colegio) | HU-43F, HU-46F, HU-34F, HU-32F, HU-39F, HU-76F, HU-47F, HU-15F, HU-16F, HU-35F, HU-44F, HU-50F, HU-25F |

> **Reparto S2-S4 del 14 dic (Habith):** todo el frontend es de José. Para descargar a Daniel sin cortar su cadena de campañas (T3.1 → HU-43 → HU-46 → HU-45), HU-25 pasa a Oscar (sigue en el módulo `tenants`, donde deja HU-24 en S2) y la cadena HU-34 → HU-35 pasa entera a Oscar (datos de egresados que alimentan `alumni_occupation`). Oscar sigue en datos (HU-09). Esa misma noche Habith pasa a Oscar HU-50 y el endpoint de HU-32 para tener tiempo de Scrum Master; Habith se queda solo con la cadena HU-42 → HU-44 → HU-47, que no se parte. Los puntos de entrega están en [Traspasos](#traspasos-quién-entrega-qué-y-desde-dónde-arranca-el-siguiente).

**Tipos que se publican el lunes 28** (hoy sin campos o sin nombre; cada dueño de back publica los suyos): `CampaignInput` y `CampaignDetail` (HU-43), la tarjeta de Mis campañas (HU-44), la fila de seguimiento (HU-47), la notificación (HU-50), la fila de auditoría (HU-16), `ChangeHistoryItem` (HU-32), `OccupationRequest` (HU-35), `SchoolIndicators` y `DistrictIndicators` (HU-53, los usan las pantallas de S4).

## Tareas

### T3.1 — Tablas de campañas (Daniel) · primera parte de HU-43 · NEXOEDU-55

- **Lunes 28 por la mañana. Bloquea todo el sprint.**
- **Cómo (según ADR 0007):** migración Core `district_campaigns` (con `scope` y criterios, `contratos.md §3.4`). Migración tenant `campaigns` + `campaign_enrollments` con `UNIQUE(system_key)` parcial y `UNIQUE(student_id, campaign_origin, campaign_id)`. **En la misma migración tenant**, un `INSERT … ON CONFLICT DO NOTHING` de la campaña Graduados (`is_system_campaign=true`, `system_key='GRADUATES'`, `criteria_grades={'11'}`, `criteria_ready_to_graduate=true`, `criteria_statuses={'ACTIVE'}`, sin fecha de cierre, `created_by_user_id` null porque la crea la migración, campos a actualizar: correo, teléfono, dirección, localidad, barrio). Así los colegios existentes la reciben con el runner y los nuevos con el provisioning. Quitar el paso vacío `createGraduatesCampaign` del provisioning y dejar un comentario que explique por qué ya no hace falta. Tipos `Campaign*`, `EligibilityCriteria`, `CampaignOrigin` en `@nexoedu/shared/campaigns.ts`.

### T3.2 — HU-42 Elegibilidad de campañas (Habith) · NEXOEDU-54 · 8 pts

- **Depende de:** T3.1. **Bloquea:** T3.4, T3.8, T3.10, notificaciones.
- **Cómo:**
  1. Función pura `isEligible(student, criteria, today)` en `src/modules/campaigns/eligibility.rules.ts` (edad en fecha de Bogotá; arreglos vacíos no filtran). Pruebas con una tabla de casos (sí y no por cada criterio).
  2. Portar el CTE de elegibilidad de la v1 a `EligibilityRepository.listEligibleCampaigns(studentId)`: **una sola consulta** que une las institucionales del schema del colegio y las distritales de `public` cuyo alcance incluye al colegio (`ALL`, localidad del colegio, o su id en `scope_tenant_ids`), activas por fechas, que cumplen los criterios, con el estado de inscripción del estudiante. `$queryRaw` con plantilla etiquetada; el nombre del schema entra solo por el helper `tenantSql(schemaName)` de `src/tenant-platform/` (valida la regex y lo cita con `Prisma.raw`; nunca `$queryRawUnsafe`).
  3. `countEligible(campaign)` y `listEligibleStudentIds(campaign)` para un colegio (los usan seguimiento y notificaciones).
  4. Pruebas e2e con datos fijos: estudiantes que cumplen y que no, por cada criterio, en dos colegios, con una distrital por localidad.
  5. Medir el tiempo con los datos demo (T3.15): objetivo < 200 ms por estudiante. Anotarlo en este plan (ver Estado).
- **Estado (21 dic): hecha y medida.** Reglas, consulta única y e2e en el #184. Paso 5 (NEXOEDU-224): con 200 y 2.000 estudiantes por colegio, 20 campañas institucionales y 5 a 10 distritales, la consulta da p95 ≈ 1,9 ms y máximo 4,7 ms por estudiante (meta: 200 ms), en Postgres local y sin índices nuevos; el EXPLAIN muestra que busca al estudiante por su llave y la inscripción por su índice único. Repetida el 22 dic con los datos demo de T3.15 (400 estudiantes, 2 colegios, Postgres 16 local): p95 ≈ 2,2 ms y máximo 8,9 ms por estudiante.

### T3.3 — HU-43 Crear y editar campaña (back) (Daniel) · NEXOEDU-55 · 3 pts

- **Primera subtarea, publicar el contrato (lun 28):** `CampaignInput` y `CampaignDetail` en `@nexoedu/shared/campaigns.ts`, con sus filas en `contratos.md §6.2`. Mergeado el lunes; HU-43F arranca contra eso.
- **Back (Daniel):** `CampaignsModule`. Institucionales: `POST/GET/PATCH /campaigns` (IA, `@TenantScoped`). Distritales: `POST/GET/PATCH /district-campaigns` (SA). DTO con título, descripción (texto plano, máx. 2.000), fechas (`endsAt > startsAt`, inicio no en el pasado al crear), criterios, `fieldsToUpdate` (subconjunto de los campos editables por el estudiante: `email`, `phone`, `address`, `localityId`, `neighborhoodId`, `occupation*`), `emailMessage` (texto plano, máx. 1.000). Si la campaña ya empezó, criterios y alcance no se pueden cambiar (409 `CAMPAIGN_ALREADY_STARTED`). Las campañas del sistema no se pueden eliminar. Son inmutables `is_system_campaign`, `system_key`, `criteria_*`, `fields_to_update`, `starts_at`, `ends_at` y `status`; solo se pueden editar `title`, `description` y `email_message`. Un intento de modificar un campo protegido responde 409 `SYSTEM_CAMPAIGN_LOCKED` y se registra en auditoría. La migración incluye `COMMENT ON COLUMN campaigns.is_system_campaign` con la descripción contractual. Cada respuesta trae `origin` para el chip. Auditoría `CAMPAIGN_CREATED`/`CAMPAIGN_UPDATED`. Al pasar a activa, avisar a los elegibles (T3.12, Oscar). **Tope:** máximo 20 campañas institucionales abiertas por colegio (cuentan borradores, programadas y activas; no cuentan Graduados ni distritales), validado al crear y al reabrir con `campaigns.rules.ts` dentro de una transacción con `pg_advisory_xact_lock` → 409 `CAMPAIGN_LIMIT_REACHED`; `POST /campaigns` con `@SensitiveThrottle()`. Se puede extender una campaña o reabrir una cerrada con un `PATCH` que trae el nuevo `endsAt` (futuro); criterios y alcance no cambian y Graduados no se reabre. Detalle en `contratos.md §3.4`.

### T3.3F — HU-43F Pantallas de campañas del admin y del superadmin (José) · NEXOEDU-367 · 2 pts

- **Depende de:** el contrato de T3.3 (lun 28); antes de que entre el back, datos simulados con `// TODO(T3.3)`.
- **Front (José):** `/admin/campaigns` y `/superadmin/campaigns` (lista con chip "Distrital · Alcaldía" o "Institucional"), formulario con vista previa de la tarjeta, selector de criterios (grados, estados, localidad → barrio, edades, "por graduarse") y de campos a actualizar; para distritales, el selector de alcance. Agregar entradas en `nav-items.ts`. Botón "Reabrir o extender" en el detalle de una campaña institucional (no en Graduados) que pide la nueva fecha de cierre. Si la API responde 409 `CAMPAIGN_LIMIT_REACHED` (al crear o al reabrir), se muestra el mensaje con `toastApiError`.
- **Tipo local de S1:** usar `CampaignStatus` de `@nexoedu/shared` (llega en T3.1) y borrar `apps/web/src/types/campaign.ts`.

### T3.4 — HU-44 Mis campañas e inscripción (back) (Habith) · NEXOEDU-56 · 3 pts

- **Depende de:** T3.2 y T3.6 (`CampaignNotifier`, Daniel). **Primera subtarea, publicar el contrato (lun 28):** el tipo de la tarjeta de Mis campañas en `@nexoedu/shared/campaigns.ts`, con su fila en `contratos.md §6.2`. Mergeado el lunes; HU-44F arranca contra eso.
- **Back (Habith):** `GET /me/campaigns` (ST) usa `listEligibleCampaigns`. `POST /me/campaigns/:origin/:id/enroll` (vuelve a verificar elegibilidad; idempotente; `@SensitiveThrottle`). `PUT /me/campaigns/:origin/:id/data`: acepta **solo** los campos de `fieldsToUpdate` (documento, fecha de nacimiento y colegio nunca, aunque los manden); en una transacción actualiza el estudiante, `recordChanges(tx, { …, source: 'STUDENT_CAMPAIGN' })` y, aparte, con su propio update en la misma transacción, marca `data_updated_at = now()` aunque no cambie nada (confirmar también cuenta como actualizar; `recordChanges` solo lo toca si hubo cambios reales, decidido por Habith, 15 dic) y pasa la inscripción a `UPDATED`. Después dispara el correo de T3.6. Pruebas de aislamiento: un estudiante no puede inscribirse en la campaña institucional de otro colegio ni en una distrital fuera de su alcance (404).
- **Estado (17 dic): back hecho.** Contrato en el #188, servicio en el #189 y endpoints en el #190, con su caso en la suite de aislamiento. Quedan dos ganchos para otras tareas: `// TODO(T3.6)` en `my-campaigns.service.ts`, donde Daniel conecta `CampaignNotifier.onEnrollmentCompleted`, y `// TODO(T3.19)` en `my-campaigns.rules.ts` para la `imageUrl` firmada (hoy va `null`). `OccupationStatus` ya entró en `@nexoedu/shared/students.ts` con el #188.

### T3.4F — HU-44F Pantalla de Mis campañas (José; era de Oscar) · NEXOEDU-368 · 2 pts

- **Depende de:** el contrato de T3.4 (lun 28); antes de que entre el back, datos simulados con `// TODO(T3.4)`.
- **Front (José):** `/student/campaigns`: tarjetas con origen, fechas, estado (Nueva, Inscrito, Actualizado); al inscribirse abre el formulario solo con los campos pedidos, precargado con sus datos actuales; al guardar, la tarjeta pasa a "Actualizado".

### T3.5 — HU-46 Campaña Graduados (back) (Daniel) · NEXOEDU-58 · 3 pts

- **Depende de:** T3.1, T3.2, T3.9 (ambas de Habith). **Back (Daniel):** verificar con prueba que la campaña existe al provisionar y que no se puede borrar; visibilidad por criterios (grado 11 + por graduarse + activo). `GET /campaigns/INSTITUTIONAL/:id/follow-up` sirve también para Graduados (lo hace Habith en T3.9, incluido el filtro `state=missing`; Daniel solo lo usa). Para el recordatorio, Daniel agrega en el mismo módulo `FollowUpService.listMissingRecipients(origin, id)` (mismo filtro `missing`, sin paginar, con `userId` de `students.user_id` y correo de `public.users`, solo cuentas `ACTIVE`) sin cambiar los métodos existentes. El control de 24 h va en una columna `last_reminder_at` (migración tenant en `campaigns` y Core en `district_campaigns`) con un `UPDATE … WHERE last_reminder_at IS NULL OR last_reminder_at < now() - interval '24 hours'` atómico. `POST /campaigns/:origin/:id/remind` (IA; SA para distritales): correo `CAMPAIGN_REMINDER` + notificación a los que faltan, como máximo una vez cada 24 h por campaña (409 si se repite).

### T3.5F — HU-46F Graduados en la lista de campañas del admin (José) · NEXOEDU-369 · 2 pts

- **Depende de:** T3.3F (lista de campañas) y el contrato de T3.5; antes de que entre el back, datos simulados con `// TODO(T3.5)`.
- **Front (José):** en `/admin/campaigns` la campaña Graduados aparece fija arriba, con su avance y el botón "Enviar recordatorio".

### T3.6 — HU-45 Correo de confirmación de campaña (Daniel) · NEXOEDU-57 · 3 pts

- **Cómo:** al pasar una inscripción a `UPDATED`, encolar `CAMPAIGN_CONFIRMATION` con el título y el `emailMessage` de la campaña (escapados). Si el envío falla, la inscripción ya está guardada; el reintento es de la cola. Prueba con Mailpit en local (captura del correo en el PR).

### T3.7 — HU-34 Graduar estudiantes (back) (Oscar; era de Daniel) · NEXOEDU-46 · 2 pts

- **Arranca desde** el módulo `students` que Daniel deja en S2 y su propio `recordChanges` de S2 ([Traspasos](#traspasos-quién-entrega-qué-y-desde-dónde-arranca-el-siguiente), punto 2). **Primera subtarea (lun 28):** los tipos de la fila de `POST /students/graduate` de `contratos.md §6.2` en `@nexoedu/shared/students.ts`; HU-34F arranca contra eso.
- **Back (Oscar):** `POST /students/graduate { studentIds }` (IA): solo pasan los de grado 11 con `ready_to_graduate`; los demás se devuelven en `skipped` con el motivo. Cambia `status=ALUMNI`, `graduated_at`, historial `ADMIN_EDIT`, auditoría `STUDENTS_GRADUATED`. La cuenta y los datos se conservan.

### T3.7F — HU-34F Pantalla para graduar (José) · NEXOEDU-364 · 1 pt

- **Depende de:** T3.7; antes de que entre el back, datos simulados con `// TODO(T3.7)`.
- **Front (José):** selección múltiple en `/admin/students` con la acción "Graduar seleccionados" y confirmación.

### T3.8 — HU-35 Ocupación de egresados (back) (Oscar; era de Daniel) · NEXOEDU-47 · 2 pts

- **Primera subtarea, publicar el contrato (lun 28):** `OccupationRequest` en `@nexoedu/shared/students.ts` (el enum `OccupationStatus` ya está ahí desde el #188 de HU-44; se reusa, no se crea otro), con su fila en `contratos.md §6.2`. Mergeado el lunes; HU-35F arranca contra eso.
- **Back (Oscar):** va después de su HU-34. Las columnas ya existen desde S1. `PUT /me/student/occupation` (solo `ALUMNI`; si no, 403) con `OccupationRequest { status, place?, since? }` (si `NEITHER`, sin lugar). Historial `STUDENT_PROFILE`. El indicador `alumni_occupation` lo calcula T3.13.

### T3.8F — HU-35F Formulario de ocupación del egresado (José; era de Oscar) · NEXOEDU-365 · 1 pt

- **Depende de:** el contrato de T3.8 (lun 28); antes de que entre el back, datos simulados con `// TODO(T3.8)`.
- **Front (José):** formulario en `/student/profile` visible solo para egresados.

### T3.9 — HU-47 Seguimiento de campañas (back) (Habith) · NEXOEDU-59 · 2 pts

- **Depende de:** T3.2. **Primera subtarea, publicar el contrato (lun 28):** el tipo de la fila de seguimiento en `@nexoedu/shared/campaigns.ts`, con su fila en `contratos.md §6.2`. Mergeado el lunes; HU-47F arranca contra eso.
- **Back (Habith):** `GET /campaigns/:origin/:id/follow-up` → `{ eligible, enrolled, updated, missing, percentUpdated, students: PageResult<…> }` con filtro `state=missing|enrolled|updated`. Institucional: del colegio del admin. Distrital (SA): recorre los colegios del alcance con `forSchema` y suma (aceptable para una campaña; los tableros usan métricas). `GET …/follow-up.csv` con `csvEscape` y `@SensitiveThrottle`.
- **Estado (17 dic): back hecho.** Contrato en el #185, servicio en el #186 y endpoints en el #187. Las rutas tienen el origen fijo (`/campaigns/INSTITUTIONAL/:id/follow-up` para IA y `/campaigns/DISTRICT/:id/follow-up` para SA). `missing = eligible − updated` e incluye a los inscritos que no han actualizado.

### T3.9F — HU-47F Pantalla de seguimiento de campañas (José) · NEXOEDU-370 · 1 pt

- **Depende de:** el contrato de T3.9 (lun 28); antes de que entre el back, datos simulados con `// TODO(T3.9)`.
- **Front (José):** vista de detalle de campaña con tarjetas de conteo, barra de avance y tabla con filtro y "Exportar CSV".

### T3.10 — HU-16 Auditoría de acciones sensibles (back) (Jorge) · NEXOEDU-28 · 2 pts

- **Primera subtarea, publicar el contrato (lun 28):** el tipo de la fila de auditoría en `@nexoedu/shared`, con su fila en `contratos.md §6.2`. Mergeado el lunes; HU-16F arranca contra eso.
- **Cómo:** migración Core con trigger `plpgsql` que lanza excepción ante `UPDATE` o `DELETE` en `audit_logs` (además de los permisos de HU-73). Revisar que todas las acciones de `AuditAction` se llaman desde sus servicios (login, alta y cambios de colegio, cambios de estudiante, importación, consentimiento, acceso denegado entre colegios, accesos contextuales en S4) y completar las que falten. `GET /audit-logs` (SA) paginado con filtros. Pruebas: `UPDATE` directo falla; un login fallido queda con IP y correlationId.

### T3.10F — HU-16F Pantalla de auditoría (José; era de Oscar) · NEXOEDU-359 · 1 pt

- **Depende de:** el contrato de T3.10 (lun 28); antes de que entre el back, datos simulados con `// TODO(T3.10)`.
- **Front (José):** pantalla `/superadmin/audit`: tabla con fecha (hora de Bogotá), actor, rol, colegio, acción, IP, correlationId.

### T3.11 — HU-39 Carga masiva en cola con BullMQ (back) (Jorge) · NEXOEDU-51 · 4 pts

- **Depende de:** HU-04 (S2) y T3.12 (`NotificationsService`, Oscar).
- **Cómo:** columna `progress` (0–100) y `file_data bytea` (se borra al terminar la validación) en `import_batches`. `POST /imports` guarda el archivo y encola `imports:validate` → responde 202 con el lote en `VALIDATING`. `POST /imports/:id/confirm` encola `imports:confirm`. El worker reusa exactamente las funciones de S2 y actualiza `progress`. Si el worker cae, el lote queda `FAILED` y `POST /imports/:id/retry` lo reencola. Sin Redis, se procesa en línea como en S2 (mismo código). Al terminar, notificación al admin (T3.12).
- **Ajustes acordados (Habith, 21 dic; detalle en `contratos.md` §3.3, §6.2 y §7):** la validación corre por bloques, cede el control entre uno y otro y mueve `progress` (el worker corre en el mismo proceso de la API: medir en Render). Con Redis, confirm responde 202 `IMPORTING`; sin Redis, 200 `IMPORTED`, y el front decide por `status`. Si el lote falla, `failure_reason` dice si se reintenta (`WORKER_ERROR`) o no (`CONFLICT`). Las invitaciones salen en segundo plano por la cola `mail` y el token se emite en el worker, después de revisar el cupo diario (hooks por plantilla de `MailService`); el reenvío individual va por el mismo camino (coordinado con Daniel). Tabla `import_invitations` (una fila por lote y usuario, solo ids) con el estado de cada invitación y `POST /imports/:id/invitations/retry`, que reencola solo las `FAILED` del lote sin duplicar correos. La notificación `IMPORT_FINISHED` sale al guardar los estudiantes, sin esperar los correos; los conteos de invitaciones van en el detalle del lote. Además, `unchanged_count` para mostrar los cambios reales. Fuera de alcance: `MAIL_RATE_PER_MINUTE` y el seguimiento de rebotes (`docs/context/DEBT.md`).

### T3.11F — HU-39F Barra de progreso de la carga masiva (José) · NEXOEDU-366 · 1 pt

- **Depende de:** `ImportBatchSummary` de S2 con `progress`; antes de que entre el back, datos simulados con `// TODO(T3.11)`.
- **Front (José):** barra de progreso en `/admin/imports` con consulta cada 2 s a `GET /imports/:id` mientras esté en proceso.
- **Agregado (Habith, 21 dic), va en un PR aparte y no bloquea el back de T3.11:** en el detalle del lote, los conteos de invitaciones (enviadas, pendientes y con error) y un botón "Reenviar invitaciones fallidas" que llama `POST /imports/:id/invitations/retry` y muestra `requeued`. Se decide por `status` (no por el 200/202) y se sigue consultando mientras `invitationsPending > 0`.
- **Agregado (22 dic):** con `stalled: true` en `GET /imports/:id`, mostrar "Intentar de nuevo" (`POST /imports/:id/retry`) aunque el lote siga en `VALIDATING` o `IMPORTING`. Sin eso la pantalla se queda cargando.

### T3.12 — HU-50 Notificaciones in-app (back) (Oscar; era de Habith) · NEXOEDU-62 · 2 pts

- **Primera subtarea, publicar el contrato (lun 28):** el tipo de la notificación en `@nexoedu/shared/notifications.ts`, con sus filas en `contratos.md §6.2`. Mergeado el lunes; HU-50F arranca contra eso.
- **Back (Oscar):** migración Core `notifications` (`id`, `user_id`, `tenant_id`, `type`, `title`, `body`, `link`, `read_at`, `created_at`, índice `(user_id, read_at)`). `NotificationsService.notify(userId, { type, title, body, link?, tenantId? })` y `notifyMany(userIds, …)` (`tenantId` es `string | null`; quien llama lo toma del `RequestContext`). `notifyMany` NO usa cola: inserta en bloque con `createMany` en lotes de 1.000, porque con ~2.000 elegibles son 2 consultas y las únicas colas que existen son `mail`, `imports`, `metrics` y `reminders` (decidido por Habith el 15 dic). La firma no cambia si algún día pasa a cola. El módulo vive en `src/modules/notifications/` (tabla en `public` vía `CorePrismaService`). Endpoints de `contratos.md §6.2`; cada usuario solo ve las suyas. Eventos: campaña nueva para elegibles (T3.3, usa `listEligibleStudentIds` de su T3.2), recordatorio de Graduados (T3.5), importación terminada (T3.11). Los eventos se conectan cuando entren HU-43, HU-46 y HU-39.

### T3.12F — HU-50F Campana de notificaciones (José; era de Oscar) · NEXOEDU-371 · 1 pt

- **Depende de:** el contrato de T3.12 (lun 28); antes de que entre el back, datos simulados con `// TODO(T3.12)`.
- **Front (José):** `NotificationBell` en la cabecera, contador con consulta cada 60 s, lista desplegable, marcar como leída.

### T3.13 — HU-53 Agregación de métricas + endpoints de lectura (Jorge) · NEXOEDU-65 · 8 pts

- **Depende de:** fichas de HU-52 (S1), T3.2, T3.15 para validar.
- **Primera subtarea, publicar el contrato (lun 28):** `SchoolIndicators` y `DistrictIndicators` en `@nexoedu/shared/indicators.ts`, con la forma que necesitan las gráficas (series por fecha y desgloses), y sus filas en `contratos.md §6.2`. Mergeado el lunes; las pantallas de S4 arrancan contra eso.
- **Cómo:**
  1. Migración Core `school_metrics_daily` y `district_metrics_daily` (`contratos.md §3.5`).
  2. `src/modules/indicators/metrics/`: una función por `metric_key` que, para un colegio, corre su SQL (`$queryRaw` etiquetado + `tenantSql`) y devuelve filas `{ dimensionKey, dimensionValue, value }`. `MetricsRunner.runForDate(date)`: recorre los colegios `ACTIVE`, hace `upsert` en `school_metrics_daily`, y luego calcula `district_metrics_daily` sumando las de colegio con las mismas llaves (localidad y barrio son los de **residencia** del estudiante; la localidad del colegio solo se une al comparar colegios, ver `docs/indicators/README.md`). El endpoint distrital muestra los conteos de 1 a 4 como "menos de 5" (regla de conteos pequeños de las fichas). Un colegio que falla no detiene a los demás (se reporta). Por el ADR 0014, las filas de cada colegio se publican en **una sola transacción** (los tableros nunca ven un colegio a medio calcular) y cada colegio guarda una **marca de agua** con la fecha de su último cálculo exitoso, para volver a correr solo los atrasados. La marca no sirve para contar solo los estudiantes que cambiaron: el semáforo depende de la fecha de hoy. Dónde se guarda la marca (tabla o columna) se define aquí y se agrega a `contratos.md §3`.
  3. Tres formas de correrlo (las tres llaman `runForDate`): script `pnpm --filter api metrics:run` (CLI), cron dentro de la API con `@nestjs/schedule` si `METRICS_CRON` tiene valor, y `POST /indicators/recalculate` (SA). En pruebas, Render Free se duerme y el cron solo corre si la API está despierta: cuando haga falta, el superadmin llama a `POST /indicators/recalculate` o alguien corre `metrics:run` a mano contra Supabase. En la Alcaldía, el cron de la API (el servidor no se duerme).
  4. Endpoints de lectura que S4 solo pinta: `GET /indicators/school` (IA, su colegio) y `GET /indicators/district` (SA, con filtros de localidad y campaña), ambos leyendo **solo** las tablas de métricas. Tipos `SchoolIndicators`, `DistrictIndicators` en shared, con la forma que necesitan las gráficas (series por fecha y desgloses).
  5. Validación: con los datos demo, una hoja de cálculo manual (Habith) contra el resultado; adjuntar la comparación al PR. Prueba de aislamiento: `GET /indicators/school` del admin A no incluye nada de B. La hoja está en [`docs/evidence/hu-53-indicadores-a-mano.xlsx`](../evidence/hu-53-indicadores-a-mano.xlsx) (datos ficticios; las instrucciones para comparar están en su pestaña "Léeme").

### T3.14 — HU-15 Recuperación y cambio de contraseña (back) (Daniel) · NEXOEDU-27 · 2 pts

- **Depende de:** HU-49 (S2). **Back (Daniel):** `POST /auth/forgot-password` (respuesta 202 idéntica exista o no el correo; `@SensitiveThrottle`), token `PASSWORD_RESET` de 1 h, `POST /auth/reset-password`, `POST /auth/change-password` (pide la actual). Tras cambiar, revoca todas las demás sesiones. Validador de contraseña común en `src/core/auth/password-policy.ts`: mínimo 10 y no estar en `assets/common-passwords.txt` (lista pública de 10.000, con su licencia en el encabezado); aplicarlo también a la activación (S2).

### T3.14F — HU-15F Pantallas de recuperación y cambio de contraseña (José; era de Oscar) · NEXOEDU-358 · 1 pt

- **Depende de:** T3.14; antes de que entre el back, datos simulados con `// TODO(T3.14)`.
- **Front (José):** `/forgot-password`, `/reset-password/:token`, "Cambiar contraseña" en el menú de usuario (pie de la barra lateral desde HU-78).

### T3.15 — HU-09 Datos demo (Oscar) · NEXOEDU-21 · 3 pts

- **Lunes 28 a martes 29 (lo usan T3.2, T3.13 y S4).** `prisma/seed/demo/` con `@faker-js/faker` (locale `es`) y semilla fija (`faker.seed(2027)`): 2 colegios (`demo-colegio-a`, `demo-colegio-b`) en localidades distintas, ~200 estudiantes cada uno repartidos por grados, ~20% egresados con ocupación, fechas de actualización variadas para que haya verdes, amarillos y rojos, consentimientos, campañas activas y cerradas (institucionales y una distrital) con inscripciones. Documentos en un rango claramente falso (empiezan por `999`), correos `@demo.nexoedu.test`. `pnpm --filter api db:seed:demo` borra y recrea solo los colegios `demo-*`. Se niega a correr si `NODE_ENV=production` salvo `ALLOW_DEMO_SEED=true`. Al final corre `metrics:run`.
- "Mismo conjunto de datos" significa las mismas personas e ids; las fechas son relativas al día en que corre el seed.
- Para que los tableros tengan todos los casos, cada colegio trae además inscripciones en Graduados (cumplieron, inscritos y sin inscribirse), algunos inactivos, y egresados graduados el día del seed que aún no responden su ocupación. Conviene correr el seed el mismo año de la demo.

### T3.16 — HU-74 Alertas de eventos de seguridad (Jorge) · NEXOEDU-313 · 2 pts

- **Cómo:** `AlertService.recordSecurityEvent(type)` con ventana deslizante (Redis; en memoria si no hay Redis) para `LOGIN_FAILED`, `CROSS_TENANT_DENIED`, `SERVER_ERROR` (el filtro de errores lo llama en 5xx). Al pasar `ALERT_*_THRESHOLD` en `ALERT_WINDOW_MINUTES`, envía `SECURITY_ALERT` a `ALERT_EMAIL_TO` (como máximo una por tipo cada 30 min). Documentar todo en `.env.example` y `render.yaml`. Para la caída de la API no hay monitor externo: se verifica que el health check de Render y el `healthcheck` de Docker sobre `/health` reinician la API cuando falla (criterio 2 de HU-74).

### T3.17 — HU-32 Historial de cambios (endpoint) (Oscar; era de Habith) · NEXOEDU-44 · 2 pts

- **Depende de:** la base de S2 (T2.4, también de Oscar). **Primera subtarea, publicar el contrato (lun 28):** `ChangeHistoryItem` en `@nexoedu/shared/students.ts`, con la fila en `contratos.md §6.2`. Mergeado el lunes; HU-32F arranca contra eso.
- `GET /students/:id/history` (IA) paginado, más reciente primero, con nombre del autor (desde `public.users`).

### T3.17F — HU-32F Pestaña de historial del estudiante (José) · NEXOEDU-363 · 1 pt

- **Depende de:** el contrato de T3.17 (lun 28); antes de que entre el back, datos simulados con `// TODO(T3.17)`.
- **Front (José):** pestaña "Historial" en `/admin/students/:id`.

### T3.18 — HU-25 Editar y desactivar colegio (back) (Oscar; era de Daniel) · NEXOEDU-37 · 1 pt

- **Back (Oscar, en el módulo `tenants` donde dejó HU-24):** `PATCH /tenants/:id` (nombre, barrio, dirección, teléfono, correo y web; la localidad sale del barrio; el DANE no cambia; sin coordenadas), `POST /tenants/:id/deactivate` y `/activate`. Al desactivar: `status=INACTIVE`, revoca todas las sesiones de sus usuarios; los datos se conservan. Auditoría.

### T3.18F — HU-25F Pantalla de editar y desactivar colegio (José; era de Oscar) · NEXOEDU-362 · 1 pt

- **Depende de:** T3.18; antes de que entre el back, datos simulados con `// TODO(T3.18)`.
- **Front (José):** formulario de edición y botón "Desactivar" con `Dialog` que pide escribir el nombre del colegio para confirmar.

### T3.19 — HU-76 Imagen de la tarjeta de campaña (back) (Jorge) · NEXOEDU-343 · 3 pts

- **Depende de:** T3.3 (back de campañas, Daniel). **Decisión:** ADR 0012 (Azure Blob Storage en pruebas, disco local en Docker y en la Alcaldía).
- **Back (Jorge):** `StorageService` en `src/infrastructure/storage/` con adaptadores `local` y `azure` según `STORAGE_PROVIDER`; solo el adaptador `azure` importa `@azure/storage-blob`. Migración que agrega `image_key` a `campaigns` (tenant) y a `public.district_campaigns`. `PUT /campaigns/:id/image` (IA) y `PUT /district-campaigns/:id/image` (SA) con `multipart` `image`: límite de tamaño en el interceptor, tipo detectado con `sharp` por el contenido (JPG, PNG o WebP), se vuelve a codificar a WebP sin EXIF y se guarda como `campaigns/<tenantId|district>/<uuid>.webp`. Las respuestas de campañas traen `imageUrl` firmada (SAS de solo lectura, `STORAGE_SIGNED_URL_TTL_MINUTES`). Con `local`, `GET /files/:key?exp&sig` (HMAC). Auditoría `CAMPAIGN_IMAGE_UPDATED` sin datos personales. Errores `FILE_TOO_LARGE` y `FILE_TYPE_NOT_ALLOWED`. Variables en `.env.example`, `render.yaml` y `contratos.md §9`; volumen en `docker-compose.yml`. Caso de aislamiento: un admin no puede cambiar la imagen de una campaña de otro colegio (404).
- **Configurar Azure (Jorge):** cuenta de almacenamiento, contenedor privado `campaign-images` (sin acceso anónimo) y la cadena de conexión en Render. Explicar los pasos en el PR.

### T3.19F — HU-76F Imagen en el formulario y en la tarjeta de campaña (José) · NEXOEDU-372 · 2 pts

- **Depende de:** T3.3F (formulario de campaña) y el contrato de T3.19; antes de que entre el back, datos simulados con `// TODO(T3.19)`.
- **Front (José):** campo de imagen en el formulario de campaña (vista previa, aviso "No subas fotos de estudiantes ni datos personales") y la imagen en la tarjeta de la lista y de "Mis campañas", con un fondo por defecto si no hay imagen. Agregar el dominio de Azure en `img-src` de la CSP (`vercel.json` y plantilla de nginx).

## Calendario y orden de merge

Las tablas de campañas (T3.1, lunes 28 por la mañana) bloquean todo. El lunes 28 también se mergean los PR pequeños de contrato (tipos en `@nexoedu/shared` y fila en `contratos.md`) de cada HU de back. Cada back entra antes o el mismo día que su pantalla.

| Día | Habith | Jorge | Oscar | José | Daniel |
|---|---|---|---|---|---|
| Lun 28 | HU-42 · contratos de HU-44 y 47 (PR) | HU-16 · contratos de HU-16 y HU-53 (PR) | HU-09 · contratos de HU-25, 34, 35, 50 y 32 (PR) · HU-50 back | HU-43F, HU-16F, HU-50F y HU-15F (con datos simulados) | **T3.1 tablas (PR mañana)** · contrato de HU-43 (PR) · HU-43 back |
| Mar 29 | HU-42 | HU-16 back (PR) · HU-39 | HU-09 (PR) · HU-50 back (PR) · HU-25 back | HU-43F · HU-16F · HU-50F | HU-43 back (PR) · HU-15 back |
| Mié 30 | HU-42 (PR) · HU-47 back | HU-39 · HU-76 back | HU-25 back (PR) · HU-34 back | HU-43F (PR) · HU-16F · HU-50F · HU-15F · HU-46F | HU-15 back (PR) · HU-46 · HU-45 |
| Jue 31 | HU-47 back (PR) · HU-44 back | HU-39 back (PR) · HU-76 back · HU-53 | HU-34 back (PR) · HU-35 back | HU-16F, HU-50F y HU-15F (PR) · HU-46F · HU-47F · HU-39F · HU-25F · HU-44F | HU-46 back y HU-45 (PR) |
| Vie 1 | — | — | — | — | — |
| Sáb 2 | HU-44 back (PR) | HU-76 back (PR) · HU-53 · HU-74 | HU-35 back y HU-32 endpoint (PR) · apoyo a la validación de métricas | HU-46F, HU-47F y HU-39F (PR) · HU-25F · HU-34F · HU-35F · HU-44F · HU-32F · HU-76F | Correcciones · revisión de los PR de Oscar en `students` |
| Dom 3 | Review + release · valida métricas (hoja manual) | HU-53 y HU-74 (PR) | Valida métricas con Habith | HU-25F, HU-34F, HU-35F, HU-44F, HU-32F y HU-76F (PR) | Correcciones |

Orden de merge: **T3.1 → T3.15 → T3.10 → T3.3 → T3.12 → T3.3F → T3.14 → T3.2 → T3.10F → T3.12F → T3.14F → T3.6 → T3.9 → T3.5 → T3.11 → T3.5F → T3.11F → T3.9F → T3.18 → T3.7 → T3.8 → T3.4 → T3.17 → T3.19 → T3.18F → T3.8F → T3.4F → T3.7F → T3.17F → T3.19F → T3.16 → T3.13.**

## Traspasos: quién entrega qué y desde dónde arranca el siguiente

Esta sección manda cuando una HU arranca sobre el trabajo de otra persona (regla general en `AGENTS.md §3.7`).

1. **T3.1 (Daniel) → HU-42 (Habith), HU-43 (Daniel), HU-76 (Jorge).** Daniel mergea las tablas de campañas el **lunes 28 en la mañana**. Nadie crea tablas de campañas por su cuenta.
2. **S2 (Daniel y Oscar) → HU-34, HU-35 y HU-32 endpoint (Oscar).** Oscar arranca desde el módulo `students` como lo deja Daniel en S2 (HU-27, 28 y 29 mergeadas) y desde su propio `StudentHistoryService.recordChanges` (T2.4). Agrega `POST /students/graduate`, `PUT /me/student/occupation` y `GET /students/:id/history` como métodos nuevos, sin cambiar los existentes. Cada cambio de estudiante y su `recordChanges` van en la misma transacción. Daniel revisa los PR. HU-35 va después de HU-34, que es la que crea los egresados (`ALUMNI`).
3. **HU-35 (Oscar) → HU-53 (Jorge).** Las columnas de ocupación ya existen desde S1 con los nombres de `contratos.md §3.3`, y Oscar no las renombra. Jorge las lee para `alumni_occupation` sin esperar el PR de HU-35. Oscar le avisa cuando entra el endpoint (sábado 2) para validar el indicador con datos reales.
4. **HU-24 (Oscar, S2) → HU-25 (Oscar).** Sigue en el módulo `tenants`. Para revocar sesiones usa el mismo método que al desactivar un admin.
5. **HU-44 (Habith) → HU-45 (Daniel).** Daniel expone `CampaignNotifier.onEnrollmentCompleted`. Como HU-44 entró antes (17 dic), Daniel hace la llamada en el `// TODO(T3.6)` de `my-campaigns.service.ts`, después de la transacción de `updateData`, sin cambiar lo demás.
6. **HU-53 (Jorge, S3) → tableros y CSV de S4.** Jorge publica `SchoolIndicators` y `DistrictIndicators` el **lunes 28**. José pinta los dos tableros en S4 (y puede adelantarlos con datos simulados) y Oscar construye los CSV de HU-57 sobre el mismo servicio.
7. **Contratos → pantallas de José.** Cada dueño de back publica su contrato el lunes 28: Daniel (HU-43, 46), Habith (HU-44, 47), Jorge (HU-16, 53) y Oscar (HU-25, 34, 35, 50, 32). José arranca contra eso con datos simulados y `// TODO(T3.x)`. Cuando entra el back, el dueño le avisa.

## Prueba de punta a punta del sprint (domingo 3)

1. Con datos demo cargados en pruebas: el superadmin crea una campaña distrital para una localidad; solo los estudiantes elegibles de esa localidad la ven y reciben la notificación.
2. Un estudiante de grado 11 "por graduarse" ve Graduados, se inscribe, actualiza su teléfono, recibe el correo; su semáforo pasa a verde y el historial muestra `STUDENT_CAMPAIGN`.
3. El admin ve en Graduados quién falta, envía el recordatorio, gradúa a los que actualizaron; un egresado registra su ocupación.
4. Una carga de 2.000 filas muestra la barra de progreso y termina.
5. `metrics:run` llena las tablas; `GET /indicators/school` y `/district` coinciden con la hoja de Habith.
6. Tres logins fallidos seguidos por encima del umbral de pruebas generan un correo de alerta; `/superadmin/audit` los muestra.

## Entregables que consume el Sprint 4 (criterio de salida)

- [ ] Campañas institucionales y distritales completas, Graduados por colegio, inscripción y actualización de datos.
- [ ] `EligibilityService` medido con datos demo.
- [ ] `GET /indicators/school` y `/indicators/district` validados contra cálculo manual; `metrics:run` corrido en pruebas (a mano o con el endpoint).
- [ ] Datos demo reproducibles (`db:seed:demo`).
- [ ] Auditoría inmutable y consultable; alertas por correo.
- [ ] Notificaciones, recuperación de contraseña, ocupación de egresados, graduar, editar/desactivar colegio.
- [ ] Carga masiva en cola con progreso.

## Riesgos

| Riesgo | Acción |
|---|---|
| La consulta de elegibilidad es lenta | Índices en `students(grade_code, status, locality_id)`; medir con demo; si pasa de 200 ms, materializar por colegio. |
| Fin de año: menos horas disponibles | Las historias Should (HU-15, HU-34, HU-35, HU-39, HU-76) se cortan primero si al miércoles 30 hay atraso; HU-42/43/44/46/53 no se cortan. |
| Notificar a muchos elegibles bloquea la petición | `notifyMany` inserta en lotes de 1.000 con `createMany`, sin cola (con ~2.000 elegibles son 2 consultas; decidido por Habith el 15 dic). |
| Render dormido no corre el cron | En pruebas las métricas se recalculan a mano (`POST /indicators/recalculate` o `metrics:run`) antes de revisar tableros o de la demo. |
| Las tablas de campañas (T3.1) se atrasan el lunes 28. | Bloquean HU-42 (Habith), HU-43 (Daniel) y HU-76 (Jorge). Daniel las hace primero y las mergea esa mañana. |
| José tiene todo el frontend: 17 puntos y 13 pantallas (Habith lo aceptó el 14 dic). | Arranca el lunes 28 con datos simulados contra los contratos. Orden si va tarde: lo del estudiante (HU-44F, HU-15F), luego campañas del admin (HU-43F, HU-46F, HU-47F) y al final el resto; HU-39F y HU-76F se mueven con sus HU de back. Avisa el miércoles 30. |
