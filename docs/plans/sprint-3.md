# Sprint 3 — Campañas + graduados (lunes 28 de diciembre de 2026 a domingo 3 de enero de 2027)

**Objetivo del sprint:** el corazón del producto. El superadmin publica campañas distritales y el colegio las institucionales; cada estudiante ve solo las campañas para las que es elegible, se inscribe, actualiza sus datos y recibe la confirmación por correo. Cada colegio tiene su campaña Graduados obligatoria para grado 11 "por graduarse". El admin sigue el avance, gradúa estudiantes y los egresados registran su ocupación. Por debajo: auditoría completa, colas, notificaciones, alertas, métricas precalculadas con sus endpoints de lectura y datos demo realistas.

**Viene de S2:** estudiantes completos, `StudentIdentityService`, `StudentHistoryService`, `getFreshnessLight`, activación, consentimiento con `ConsentGuard`, correo real con cola, Redis/BullMQ, carga masiva síncrona, `csvEscape`, ADR 0007 (campañas), ADR 0008 (transacción), roles de BD.

**Deja para S4:** endpoints de indicadores listos y validados (S4 solo pinta), datos demo, auditoría consultable, notificaciones, alertas, recuperación de contraseña. **S4 no agrega tablas nuevas salvo `tenant_access_sessions` (HU-21).**

Nota de calendario: el 1 de enero es festivo. Ninguna entrega obligatoria el jueves 1.

## Reparto (aprobado por Habith: equilibrado y respetando el rol de cada uno)

| Persona | Trabajo | Historias |
|---|---|---|
| Daniel | Campañas (CRUD), Graduados, correo de confirmación, graduar, editar/desactivar colegio, recuperación de contraseña (back) | HU-43, HU-46, HU-45, HU-34, HU-25 (back), HU-15 (back) |
| Jorge | Auditoría completa, colas para la carga masiva, métricas + endpoints de lectura, notificaciones (back), alertas, ocupación (back), endpoint de historial | HU-16, HU-39, HU-53, HU-50 (back), HU-74, HU-35 (back), HU-32 (endpoint), HU-76 (back) |
| Habith | Elegibilidad, back de "Mis campañas" e inscripción, conteos de seguimiento (back) | HU-42, HU-44 (back), HU-47 (back) |
| Oscar | Datos demo; pantallas de recuperación de contraseña, ocupación, seguimiento de campañas y campana de notificaciones | HU-09, HU-15 (front), HU-35 (front), HU-47 (front), HU-50 (front) |
| José | Pantallas: campañas (admin y superadmin), Mis campañas, Graduados, historial, auditoría, editar colegio, graduar, barra de progreso | HU-43/44/46/32/16/25/34/39/76 (front) |

> Oscar queda en datos (HU-09, como en Jira) y frontend; el backend lo hacen Daniel y Jorge, y Habith toma las consultas de datos (elegibilidad, inscripción, conteos de seguimiento).

## Tareas

### T3.1 — Tablas de campañas (Daniel) · primera parte de HU-43 · NEXOEDU-55

- **Lunes 28 por la mañana. Bloquea todo el sprint.**
- **Cómo (según ADR 0007):** migración Core `district_campaigns` (con `scope` y criterios, `contratos.md §3.4`). Migración tenant `campaigns` + `campaign_enrollments` con `UNIQUE(system_key)` parcial y `UNIQUE(student_id, campaign_origin, campaign_id)`. **En la misma migración tenant**, un `INSERT … ON CONFLICT DO NOTHING` de la campaña Graduados (`is_system_campaign=true`, `system_key='GRADUATES'`, `criteria_grades={'11'}`, `criteria_ready_to_graduate=true`, `criteria_statuses={'ACTIVE'}`, sin fecha de cierre, campos a actualizar: correo, teléfono, dirección, localidad, barrio). Así los colegios existentes la reciben con el runner y los nuevos con el provisioning. Quitar el paso vacío `createGraduatesCampaign` del provisioning y dejar un comentario que explique por qué ya no hace falta. Tipos `Campaign*`, `EligibilityCriteria`, `CampaignOrigin` en `@nexoedu/shared/campaigns.ts`.

### T3.2 — HU-42 Elegibilidad de campañas (Habith) · NEXOEDU-54 · 8 pts

- **Depende de:** T3.1. **Bloquea:** T3.4, T3.8, T3.10, notificaciones.
- **Cómo:**
  1. Función pura `isEligible(student, criteria, today)` en `src/modules/campaigns/eligibility.rules.ts` (edad en fecha de Bogotá; arreglos vacíos no filtran). Pruebas con una tabla de casos (sí y no por cada criterio).
  2. Portar el CTE de elegibilidad de la v1 a `EligibilityRepository.listEligibleCampaigns(studentId)`: **una sola consulta** que une las institucionales del schema del colegio y las distritales de `public` cuyo alcance incluye al colegio (`ALL`, localidad del colegio, o su id en `scope_tenant_ids`), activas por fechas, que cumplen los criterios, con el estado de inscripción del estudiante. `$queryRaw` con plantilla etiquetada; el nombre del schema entra solo por el helper `tenantSql(schemaName)` de `src/tenant-platform/` (valida la regex y lo cita con `Prisma.raw`; nunca `$queryRawUnsafe`).
  3. `countEligible(campaign)` y `listEligibleStudentIds(campaign)` para un colegio (los usan seguimiento y notificaciones).
  4. Pruebas e2e con datos fijos: estudiantes que cumplen y que no, por cada criterio, en dos colegios, con una distrital por localidad.
  5. Medir el tiempo con los datos demo (T3.15): objetivo < 200 ms por estudiante. Anotarlo en el PR.

### T3.3 — HU-43 Crear y editar campaña (Daniel back, José front) · NEXOEDU-55 · 5 pts

- **Back:** `CampaignsModule`. Institucionales: `POST/GET/PATCH /campaigns` (IA, `@TenantScoped`). Distritales: `POST/GET/PATCH /district-campaigns` (SA). DTO con título, descripción (texto plano, máx. 2.000), fechas (`endsAt > startsAt`, inicio no en el pasado al crear), criterios, `fieldsToUpdate` (subconjunto de los campos editables por el estudiante: `email`, `phone`, `address`, `localityId`, `neighborhoodId`, `occupation*`), `emailMessage` (texto plano, máx. 1.000). Si la campaña ya empezó, criterios y alcance no se pueden cambiar (409 `CAMPAIGN_ALREADY_STARTED`). Las campañas del sistema no se pueden eliminar. Son inmutables `is_system_campaign`, `system_key`, `criteria_*`, `fields_to_update`, `starts_at`, `ends_at` y `status`; solo se pueden editar `title`, `description` y `email_message`. Un intento de modificar un campo protegido responde 409 `SYSTEM_CAMPAIGN_LOCKED` y se registra en auditoría. La migración incluye `COMMENT ON COLUMN campaigns.is_system_campaign` con la descripción contractual. Cada respuesta trae `origin` para el chip. Auditoría `CAMPAIGN_CREATED`/`CAMPAIGN_UPDATED`. Al pasar a activa, avisar a los elegibles (T3.12).
- **Front (José):** `/admin/campaigns` y `/superadmin/campaigns` (lista con chip "Distrital · Alcaldía" o "Institucional"), formulario con vista previa de la tarjeta, selector de criterios (grados, estados, localidad → barrio, edades, "por graduarse") y de campos a actualizar; para distritales, el selector de alcance. Agregar entradas en `nav-items.ts`.

### T3.4 — HU-44 Mis campañas e inscripción (Habith back, José front) · NEXOEDU-56 · 5 pts

- **Depende de:** T3.2. **Back (Habith):** `GET /me/campaigns` (ST) usa `listEligibleCampaigns`. `POST /me/campaigns/:origin/:id/enroll` (vuelve a verificar elegibilidad; idempotente; `@SensitiveThrottle`). `PUT /me/campaigns/:origin/:id/data`: acepta **solo** los campos de `fieldsToUpdate` (documento, fecha de nacimiento y colegio nunca, aunque los manden); en una transacción actualiza el estudiante, `recordChanges(…, 'STUDENT_CAMPAIGN')`, marca `data_updated_at = now()` aunque no cambie nada (confirmar también cuenta como actualizar) y pasa la inscripción a `UPDATED`. Después dispara el correo de T3.6. Pruebas de aislamiento: un estudiante no puede inscribirse en la campaña institucional de otro colegio ni en una distrital fuera de su alcance (404).
- **Front (José):** `/student/campaigns`: tarjetas con origen, fechas, estado (Nueva, Inscrito, Actualizado); al inscribirse abre el formulario solo con los campos pedidos, precargado con sus datos actuales; al guardar, la tarjeta pasa a "Actualizado".

### T3.5 — HU-46 Campaña Graduados (Daniel back, José front) · NEXOEDU-58 · 5 pts

- **Depende de:** T3.1, T3.2, T3.9. **Back:** verificar con prueba que la campaña existe al provisionar y que no se puede borrar; visibilidad por criterios (grado 11 + por graduarse + activo). `GET /campaigns/INSTITUTIONAL/:id/follow-up` sirve también para Graduados (lo hace Oscar en T3.9; Daniel agrega el filtro "faltan"). `POST /campaigns/:origin/:id/remind` (IA; SA para distritales): correo `CAMPAIGN_REMINDER` + notificación a los que faltan, como máximo una vez cada 24 h por campaña (409 si se repite). **Front:** en `/admin/campaigns` la campaña Graduados aparece fija arriba, con su avance y el botón "Enviar recordatorio".

### T3.6 — HU-45 Correo de confirmación de campaña (Daniel) · NEXOEDU-57 · 3 pts

- **Cómo:** al pasar una inscripción a `UPDATED`, encolar `CAMPAIGN_CONFIRMATION` con el título y el `emailMessage` de la campaña (escapados). Si el envío falla, la inscripción ya está guardada; el reintento es de la cola. Prueba con Mailpit en local (captura del correo en el PR).

### T3.7 — HU-34 Graduar estudiantes (Daniel back, José front) · NEXOEDU-46 · 3 pts

- **Back:** `POST /students/graduate { studentIds }` (IA): solo pasan los de grado 11 con `ready_to_graduate`; los demás se devuelven en `skipped` con el motivo. Cambia `status=ALUMNI`, `graduated_at`, historial `ADMIN_EDIT`, auditoría `STUDENTS_GRADUATED`. La cuenta y los datos se conservan. **Front:** selección múltiple en `/admin/students` con la acción "Graduar seleccionados" y confirmación.

### T3.8 — HU-35 Ocupación de egresados (Jorge back, Oscar front) · NEXOEDU-47 · 3 pts

- **Back (Jorge):** las columnas ya existen desde S1. `PUT /me/student/occupation` (solo `ALUMNI`; si no, 403) con `OccupationRequest { status, place?, since? }` (si `NEITHER`, sin lugar). Historial `STUDENT_PROFILE`. **Front (Oscar):** formulario en `/student/profile` visible solo para egresados. El indicador `alumni_occupation` lo calcula T3.13.

### T3.9 — HU-47 Seguimiento de campañas (Habith back, Oscar front) · NEXOEDU-59 · 3 pts

- **Back (Habith):** `GET /campaigns/:origin/:id/follow-up` → `{ eligible, enrolled, updated, missing, percentUpdated, students: PageResult<…> }` con filtro `state=missing|enrolled|updated`. Institucional: del colegio del admin. Distrital (SA): recorre los colegios del alcance con `forSchema` y suma (aceptable para una campaña; los tableros usan métricas). `GET …/follow-up.csv` con `csvEscape` y `@SensitiveThrottle`. **Front:** vista de detalle de campaña con tarjetas de conteo, barra de avance y tabla con filtro y "Exportar CSV".

### T3.10 — HU-16 Auditoría de acciones sensibles (Jorge) · NEXOEDU-28 · 3 pts

- **Cómo:** migración Core con trigger `plpgsql` que lanza excepción ante `UPDATE` o `DELETE` en `audit_logs` (además de los permisos de HU-73). Revisar que todas las acciones de `AuditAction` se llaman desde sus servicios (login, alta y cambios de colegio, cambios de estudiante, importación, consentimiento, acceso denegado entre colegios, accesos contextuales en S4) y completar las que falten. `GET /audit-logs` (SA) paginado con filtros. Pantalla `/superadmin/audit` (José): tabla con fecha (hora de Bogotá), actor, rol, colegio, acción, IP, correlationId. Pruebas: `UPDATE` directo falla; un login fallido queda con IP y correlationId.

### T3.11 — HU-39 Carga masiva en cola con BullMQ (Jorge) · NEXOEDU-51 · 5 pts

- **Cómo:** columna `progress` (0–100) y `file_data bytea` (se borra al terminar la validación) en `import_batches`. `POST /imports` guarda el archivo y encola `imports:validate` → responde 202 con el lote en `VALIDATING`. `POST /imports/:id/confirm` encola `imports:confirm`. El worker reusa exactamente las funciones de S2 y actualiza `progress`. Si el worker cae, el lote queda `FAILED` y `POST /imports/:id/retry` lo reencola. Sin Redis, se procesa en línea como en S2 (mismo código). Al terminar, notificación al admin (T3.12). **Front (José):** barra de progreso con consulta cada 2 s a `GET /imports/:id` mientras esté en proceso.

### T3.12 — HU-50 Notificaciones in-app (Jorge back, Oscar front) · NEXOEDU-62 · 3 pts

- **Back (Jorge):** migración Core `notifications` (`id`, `user_id`, `tenant_id`, `type`, `title`, `body`, `link`, `read_at`, `created_at`, índice `(user_id, read_at)`). `NotificationsService.notify` y `notifyMany` (inserción en bloque). Endpoints de `contratos.md §6.2`; cada usuario solo ve las suyas. Eventos: campaña nueva para elegibles (T3.3, usa `listEligibleStudentIds`), recordatorio de Graduados (T3.5), importación terminada (T3.11). **Front (Oscar):** `NotificationBell` en la cabecera, contador con consulta cada 60 s, lista desplegable, marcar como leída.

### T3.13 — HU-53 Agregación de métricas + endpoints de lectura (Jorge) · NEXOEDU-65 · 8 pts

- **Depende de:** fichas de HU-52 (S1), T3.2, T3.15 para validar.
- **Cómo:**
  1. Migración Core `school_metrics_daily` y `district_metrics_daily` (`contratos.md §3.5`).
  2. `src/modules/indicators/metrics/`: una función por `metric_key` que, para un colegio, corre su SQL (`$queryRaw` etiquetado + `tenantSql`) y devuelve filas `{ dimensionKey, dimensionValue, value }`. `MetricsRunner.runForDate(date)`: recorre los colegios `ACTIVE`, hace `upsert` en `school_metrics_daily`, y luego calcula `district_metrics_daily` sumando las de colegio con las mismas llaves (localidad y barrio son los de **residencia** del estudiante; la localidad del colegio solo se une al comparar colegios, ver `docs/indicators/README.md`). El endpoint distrital muestra los conteos de 1 a 4 como "menos de 5" (regla de conteos pequeños de las fichas). Un colegio que falla no detiene a los demás (se reporta). Por el ADR 0014, las filas de cada colegio se publican en **una sola transacción** (los tableros nunca ven un colegio a medio calcular) y cada colegio guarda una **marca de agua** con la fecha de su último cálculo exitoso, para volver a correr solo los atrasados. La marca no sirve para contar solo los estudiantes que cambiaron: el semáforo depende de la fecha de hoy. Dónde se guarda la marca (tabla o columna) se define aquí y se agrega a `contratos.md §3`.
  3. Tres formas de correrlo (las tres llaman `runForDate`): script `pnpm --filter api metrics:run` (CLI), cron dentro de la API con `@nestjs/schedule` si `METRICS_CRON` tiene valor, y `POST /indicators/recalculate` (SA). En pruebas, Render Free se duerme y el cron solo corre si la API está despierta: cuando haga falta, el superadmin llama a `POST /indicators/recalculate` o alguien corre `metrics:run` a mano contra Supabase. En la Alcaldía, el cron de la API (el servidor no se duerme).
  4. Endpoints de lectura que S4 solo pinta: `GET /indicators/school` (IA, su colegio) y `GET /indicators/district` (SA, con filtros de localidad y campaña), ambos leyendo **solo** las tablas de métricas. Tipos `SchoolIndicators`, `DistrictIndicators` en shared, con la forma que necesitan las gráficas (series por fecha y desgloses).
  5. Validación: con los datos demo, una hoja de cálculo manual (Habith) contra el resultado; adjuntar la comparación al PR. Prueba de aislamiento: `GET /indicators/school` del admin A no incluye nada de B.

### T3.14 — HU-15 Recuperación y cambio de contraseña (Daniel back, Oscar front) · NEXOEDU-27 · 3 pts

- **Back (Daniel):** `POST /auth/forgot-password` (respuesta 202 idéntica exista o no el correo; `@SensitiveThrottle`), token `PASSWORD_RESET` de 1 h, `POST /auth/reset-password`, `POST /auth/change-password` (pide la actual). Tras cambiar, revoca todas las demás sesiones. Validador de contraseña común en `src/core/auth/password-policy.ts`: mínimo 10 y no estar en `assets/common-passwords.txt` (lista pública de 10.000, con su licencia en el encabezado); aplicarlo también a la activación (S2). **Front (Oscar):** `/forgot-password`, `/reset-password/:token`, "Cambiar contraseña" en el menú de usuario.

### T3.15 — HU-09 Datos demo (Oscar) · NEXOEDU-21 · 3 pts

- **Lunes 28 a martes 29 (lo usan T3.2, T3.13 y S4).** `prisma/seed/demo/` con `@faker-js/faker` (locale `es`) y semilla fija (`faker.seed(2027)`): 2 colegios (`demo-colegio-a`, `demo-colegio-b`) en localidades distintas, ~200 estudiantes cada uno repartidos por grados, ~20% egresados con ocupación, fechas de actualización variadas para que haya verdes, amarillos y rojos, consentimientos, campañas activas y cerradas (institucionales y una distrital) con inscripciones. Documentos en un rango claramente falso (empiezan por `999`), correos `@demo.nexoedu.test`. `pnpm --filter api db:seed:demo` borra y recrea solo los colegios `demo-*`. Se niega a correr si `NODE_ENV=production` salvo `ALLOW_DEMO_SEED=true`. Al final corre `metrics:run`.

### T3.16 — HU-74 Alertas de eventos de seguridad (Jorge) · NEXOEDU-313 · 2 pts

- **Cómo:** `AlertService.recordSecurityEvent(type)` con ventana deslizante (Redis; en memoria si no hay Redis) para `LOGIN_FAILED`, `CROSS_TENANT_DENIED`, `SERVER_ERROR` (el filtro de errores lo llama en 5xx). Al pasar `ALERT_*_THRESHOLD` en `ALERT_WINDOW_MINUTES`, envía `SECURITY_ALERT` a `ALERT_EMAIL_TO` (como máximo una por tipo cada 30 min). Documentar todo en `.env.example` y `render.yaml`. Para la caída de la API no hay monitor externo: se verifica que el health check de Render y el `healthcheck` de Docker sobre `/health` reinician la API cuando falla (criterio 2 de HU-74).

### T3.17 — HU-32 Historial de cambios (Jorge endpoint, José pantalla) · NEXOEDU-44

- `GET /students/:id/history` (IA) paginado, más reciente primero, con nombre del autor (desde `public.users`). Pestaña "Historial" en `/admin/students/:id`.

### T3.18 — HU-25 Editar y desactivar colegio (Daniel back, José front) · NEXOEDU-37 · 2 pts

- **Back:** `PATCH /tenants/:id` (nombre y barrio; la localidad sale del barrio; el DANE no cambia), `POST /tenants/:id/deactivate` y `/activate`. Al desactivar: `status=INACTIVE`, revoca todas las sesiones de sus usuarios; los datos se conservan. Auditoría. **Front:** formulario de edición y botón "Desactivar" con `Dialog` que pide escribir el nombre del colegio para confirmar.

### T3.19 — HU-76 Imagen de la tarjeta de campaña (Jorge back, José front) · NEXOEDU-343 · 5 pts

- **Depende de:** T3.3 (back de campañas). **Decisión:** ADR 0012 (Azure Blob Storage en pruebas, disco local en Docker y en la Alcaldía).
- **Back (Jorge):** `StorageService` en `src/infrastructure/storage/` con adaptadores `local` y `azure` según `STORAGE_PROVIDER`; solo el adaptador `azure` importa `@azure/storage-blob`. Migración que agrega `image_key` a `campaigns` (tenant) y a `public.district_campaigns`. `PUT /campaigns/:id/image` (IA) y `PUT /district-campaigns/:id/image` (SA) con `multipart` `image`: límite de tamaño en el interceptor, tipo detectado con `sharp` por el contenido (JPG, PNG o WebP), se vuelve a codificar a WebP sin EXIF y se guarda como `campaigns/<tenantId|district>/<uuid>.webp`. Las respuestas de campañas traen `imageUrl` firmada (SAS de solo lectura, `STORAGE_SIGNED_URL_TTL_MINUTES`). Con `local`, `GET /files/:key?exp&sig` (HMAC). Auditoría `CAMPAIGN_IMAGE_UPDATED` sin datos personales. Errores `FILE_TOO_LARGE` y `FILE_TYPE_NOT_ALLOWED`. Variables en `.env.example`, `render.yaml` y `contratos.md §9`; volumen en `docker-compose.yml`. Caso de aislamiento: un admin no puede cambiar la imagen de una campaña de otro colegio (404).
- **Front (José):** campo de imagen en el formulario de campaña (vista previa, aviso "No subas fotos de estudiantes ni datos personales") y la imagen en la tarjeta de la lista y de "Mis campañas", con un fondo por defecto si no hay imagen. Agregar el dominio de Azure en `img-src` de la CSP (`vercel.json` y plantilla de nginx).
- **Configurar Azure (Jorge):** cuenta de almacenamiento, contenedor privado `campaign-images` (sin acceso anónimo) y la cadena de conexión en Render. Explicar los pasos en el PR.

## Calendario y orden de merge

| Día | Habith | Jorge | Oscar | José | Daniel |
|---|---|---|---|---|---|
| Lun 28 | HU-42 | HU-16 · HU-50 back | HU-09 | Formulario de campañas (con datos falsos) | **T3.1 (PR mañana)** · HU-43 back |
| Mar 29 | HU-42 | HU-16 (PR) · HU-50 back (PR) | HU-09 (PR) · HU-15 front | Campañas admin/SA | HU-43 back (PR) · HU-15 back |
| Mié 30 | HU-42 (PR) | HU-39 · HU-35 back | HU-15 front (PR) · campana | HU-43 front (PR) | HU-15 back (PR) · HU-46 · HU-45 |
| Jue 31 | HU-44 back | HU-39 (PR) · HU-35 back (PR) · HU-53 | Ocupación · campana (PR) | Mis campañas | HU-46 (PR) · HU-45 (PR) |
| Vie 1 | — | — | — | — | — |
| Sáb 2 | HU-44 back (PR) · HU-47 back | HU-53 · HU-74 · historial · HU-76 back (PR) | Ocupación (PR) · seguimiento | HU-44 front (PR) · historial, auditoría · imagen de campaña | HU-34 (PR) · HU-25 back |
| Dom 3 | HU-47 back (PR) · valida métricas · review + release | HU-53 (PR) · HU-74 (PR) | Seguimiento (PR) | HU-76 front (PR) · graduar, editar colegio, progreso | HU-25 (PR) · correcciones |

Orden de merge: **T3.1 → T3.15 → T3.10 → T3.14 → T3.3 → T3.12 → T3.2 → T3.6 → T3.5 → T3.8 → T3.11 → T3.4 → T3.19 → T3.9 → T3.17 → T3.7 → T3.18 → T3.16 → T3.13.**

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
| Notificar a muchos elegibles bloquea la petición | `notifyMany` va en la cola si hay Redis. |
| Render dormido no corre el cron | En pruebas las métricas se recalculan a mano (`POST /indicators/recalculate` o `metrics:run`) antes de revisar tableros o de la demo. |
