# Sprint 2 — Estudiantes + carga masiva (lunes 21 a domingo 27 de diciembre de 2026)

**Objetivo del sprint:** un colegio puede cargar a sus estudiantes (uno por uno o con la plantilla, todo o nada), cada estudiante recibe su invitación por correo, activa su cuenta, da el consentimiento (él o su acudiente) y ve su perfil con el semáforo de vigencia. El admin busca, filtra y edita estudiantes, y cada cambio queda en el historial.

**Viene de S1:** auth y guards, `RequestContext`, `TenantPrismaFactory`, runner, provisioning, `MailService` (consola), `OneTimeTokenService`, `AuditService`, módulo `students` mínimo, base e2e de dos colegios, `apiFetch`, sesión, layout con `nav-items.ts`, pantallas de colegios, fichas de indicadores.

**Deja para S3:** estudiantes completos con historial y semáforo, correo real con cola y límite diario, Redis y BullMQ, consentimiento con `ConsentGuard`, carga masiva síncrona (S3 la pasa a cola), `StudentIdentityService`, `StudentHistoryService`, `csvEscape`, ADR 0007 (campañas), ADR 0008 (transacción public + tenant), roles de BD con mínimo privilegio.

Nota de calendario: el 24 y 25 son festivos; el equipo acordó trabajar los días necesarios. El jueves 24 y el viernes 25 no hay PR planeados: lo que se entregaba esos días pasó al miércoles 23 (si su back ya está) o al sábado 26. Quien trabaje esos días adelanta lo del sábado, sin compromiso.

## Reparto (una HU, un dueño; aprobado por Habith el 12 dic)

Cada historia y todas sus subtareas son de una sola persona. Las HU mixtas se parten: la HU de back conserva su clave de Jira y la pantalla pasa a una HU hermana con sufijo F (HU-14 y HU-14F). La primera subtarea de cada HU de back es publicar el contrato (tipos en `@nexoedu/shared` y fila en `contratos.md`), mergeado el primer día del sprint; la HU F arranca contra ese contrato con datos simulados.

| Persona | Trabajo | Historias |
|---|---|---|
| Jorge | ADR 0015 en código, correo, validación y confirmación de la carga (HU-38 desde el 16 dic) | HU-77, HU-49, HU-37, HU-38 |
| Daniel | ADR 0008, Redis/BullMQ (HU-04, desde el 14 dic) y el back de activación, consentimiento, estudiantes (crear, listar, editar) y perfil | HU-04, HU-14, HU-31, HU-27, HU-28, HU-29, HU-30 (y el ADR 0008, parte de HU-38) |
| Habith | Semáforo, plantilla, ADR de campañas y roles de BD (HU-32 y HU-38 pasaron a Oscar la noche del 14 dic) | HU-33, HU-36, HU-41, HU-73 |
| Oscar | Back de admins del colegio (HU-24), base del historial (toda la HU-32 es suya: base en S2, endpoint en S3), desde el 14 dic; prueba de punta a punta. HU-38 pasó a Jorge el 16 dic | HU-24, HU-32 |
| José | **Todo el frontend del sprint** (desde el 14 dic): layout institucional, pantallas del admin del colegio (formulario, lista, detalle y edición de estudiantes, carga masiva), del estudiante (activación, consentimiento, perfil), de la política de datos del admin y de admins del colegio | HU-78, HU-27F, HU-28F, HU-29F, HU-40, HU-14F, HU-31F, HU-30F, HU-24F |

> **Reparto S2-S4 del 14 dic (Habith):** todo el frontend pasa a José, incluidas las HU F que tenía Oscar. Para descargar a Daniel sin cortar sus cadenas, HU-24 (back) pasa a Oscar y HU-38 a Habith. Esa misma noche Habith pasa a Oscar HU-38 y la HU-32 completa (base y endpoint) para tener tiempo de Scrum Master. Daniel se queda con la cadena de estudiantes (HU-27 → HU-28 → HU-29, mismo módulo) y con el consentimiento (HU-31, que sigue a HU-14). Dónde termina cada uno y desde dónde arranca el siguiente está en la sección [Traspasos](#traspasos-quién-entrega-qué-y-desde-dónde-arranca-el-siguiente).

## Tareas

### T2.0 — HU-77 ADR 0015 en código (Jorge) · NEXOEDU-357 · 3 pts · bloqueante

- **Lunes 21 a primera hora, antes de la primera migración tenant del sprint.** Comprobar si `prisma migrate deploy` envuelve cada migración en una transacción: una migración de prueba de dos sentencias donde la segunda falla. Si la primera quedó aplicada, no la envuelve, y desde ahí cada SQL de migración tenant lleva `BEGIN;` al inicio y `COMMIT;` al final (se revisa en el PR igual que la regla de no poner el nombre del schema).
- **Hecho cuando:** el resultado y la regla final están en `contratos.md §4.2`. Hasta entonces no se mergea ninguna migración tenant nueva.
- **Resultado (12 dic):** Prisma no envuelve las migraciones. En lugar de `BEGIN;`/`COMMIT;` se usa un bloque `DO`, más una prueba previa en todos los colegios y `resolve` automático ([ADR 0015](../decisions/0015-transaccion-en-migraciones-tenant.md), `contratos.md §4.2`). Queda para Jorge en S2: el script `db:migrate:tenant:new`, el chequeo del `DO` en el CI y en el runner, la prueba previa y el `resolve` automático. Hasta que esté el chequeo, sigue sin mergearse ninguna migración tenant nueva (HU-31, HU-32, HU-37 esperan por esto).

### T2.1 — ADR 0008: transacción entre `public` y el colegio (Daniel) · parte de HU-38 · NEXOEDU-50

- **Estado (14 dic): hecha.** ADR 0008 en el #105, aceptado por Habith el 14 dic. `PublicIdentityWriter` ya está en `develop`, con la prueba e2e que confirma que si falla el insert del colegio no queda nada en `public`.

- **Lunes 21 por la mañana, antes de escribir HU-27.** Decide cómo crear a la vez `public.users`, `tenant_memberships`, `student_profiles` y `tenant.students` sin quedar a medias.
- **Recomendación:** una sola transacción con el cliente del colegio (`forCurrentTenant().$transaction`), escribiendo las tres tablas de `public` con `$executeRaw` y plantilla etiquetada (`INSERT INTO public.users …`). Es la misma conexión, así que es atómica de verdad. Encapsularlo en `src/modules/students/public-identity.writer.ts` con JSDoc que explique por qué hay SQL a mano. Alternativa descartada: compensación (puede dejar basura si el proceso muere a mitad).
- **ADR 0014:** la carga masiva usa staging (`import_rows`), validación completa y **upsert por documento**. El ADR 0008 diseña la transacción sobre esa base.
- **Contrato:** `PublicIdentityWriter.createStudentIdentity(tx, input): Promise<{ userId: string }>` y `createManyStudentIdentities(tx, inputs[])` que usan HU-27 y HU-38.

### T2.2 — HU-04 Redis para trabajos en segundo plano (Daniel) · NEXOEDU-16 · 2 pts

- **Estado (14 dic): hecha.** Mergeada en el #108 (`QueueModule`, `QueueService.isEnabled()`, Redis en Compose y `REDIS_URL` en `render.yaml`). El 15 dic Habith creó la instancia Key Value en Render (`nexoedu-redis`, Free, Virginia) y puso `REDIS_URL` (URL interna) en `nexoedu-api`.

- **Cambio de dueño (14 dic, Habith):** la hizo Daniel en el PR #108, así que la historia y sus subtareas (NEXOEDU-94, 95 y 96) pasan a su nombre. Jorge sigue con HU-49, que se monta sobre este `QueueModule`.

- **Lunes 21.** Bloquea T2.3 (cola de correo).
- **Cómo:** servicio `redis:7-alpine` en `docker-compose.yml`. `src/infrastructure/queue/`: `QueueModule` con `@nestjs/bullmq`, conexión desde `REDIS_URL`; si no hay `REDIS_URL` o no conecta en el arranque, el módulo queda en modo "sin cola" y escribe un aviso claro en el log (la API arranca igual). Helper `QueueService.isEnabled()`. Nombres de colas como constantes (`QUEUES.MAIL`, `QUEUES.IMPORTS`, `QUEUES.METRICS`, `QUEUES.REMINDERS`). En Render: crear una instancia **Key Value** (gratis) en Virginia y poner `REDIS_URL` (Habith). Documentar en `render.yaml` y `.env.example`.

### T2.3 — HU-49 Servicio de correo con proveedor intercambiable (Jorge) · NEXOEDU-61 · 5 pts

- **Lunes 21 a martes 22.** Bloquea T2.5 (activación), T2.7 (alta de estudiante), T2.13 (invitaciones de la carga).
- **Cómo:**
  1. Adaptadores en `src/infrastructure/mail/adapters/`: `ConsoleMailAdapter` (ya existe en `mail/console-mail.adapter.ts`; se mueve a `adapters/` en este mismo PR), `SmtpMailAdapter` (`nodemailer`, para Mailpit) y `BrevoMailAdapter` (`fetch` a `https://api.brevo.com/v3/smtp/email` con cabecera `api-key`, `AbortSignal.timeout(10_000)`, sin SDK). Se elige con `MAIL_PROVIDER`. Mailpit en `docker-compose.yml` (UI en `localhost:8025`).
  2. Plantillas en `src/infrastructure/mail/templates/` como funciones TypeScript que devuelven `{ subject, html, text }`, con un `escapeHtml()` aplicado a **todo** dato del usuario. Plantillas: `ADMIN_INVITATION`, `STUDENT_INVITATION`, `PASSWORD_RESET`, `CAMPAIGN_CONFIRMATION`, `CAMPAIGN_REMINDER`, `SECURITY_ALERT`. HTML simple con el color de marca, sin imágenes externas.
  3. `MailService.send()` encola en `QUEUES.MAIL` si hay Redis (worker en el mismo proceso, 3 reintentos con espera exponencial); sin Redis envía directo.
  4. Límite diario (`MAIL_DAILY_LIMIT`): contador en Redis `mail:sent:<fecha Bogotá>`; si se pasa, el trabajo se reprograma para el día siguiente a las 00:05 de Bogotá. `MailService.getPendingCount()` devuelve cuántos esperan.
  5. Pruebas: cada plantilla escapa `<script>`; Brevo con `fetch` simulado (OK, 500 con reintento, timeout); límite diario reprograma.
  6. Habith crea la cuenta de Brevo, verifica el remitente y carga `BREVO_API_KEY`, `MAIL_FROM`, `MAIL_PROVIDER=brevo` en Render.
  7. Cuando entre Brevo, quitar de los logs de Render el enlace de activación con token (hoy sale por el adaptador de consola).
- **Hecho cuando:** los 5 criterios de HU-49 se cumplen, un correo real llega desde Render y los logs de Render ya no muestran enlaces de activación con token.

### T2.4 — Historial de cambios (base) (Oscar; era de Habith) · subtareas de HU-32 adelantadas · NEXOEDU-44

- **Lunes 21 a martes 22.** Bloquea T2.9 (edición).
- **Cómo:** migración tenant `data_change_history` creada con `pnpm --filter api db:migrate:tenant:new data_change_history` (HU-77 le pone la fecha al nombre y el bloque `DO`; `contratos.md §3.3`). Función pura `diffStudent(before, after, fields)` en `src/modules/students/student-history.rules.ts` que devuelve `[{ field, oldValue, newValue }]` solo para campos que cambiaron (normaliza fechas a `YYYY-MM-DD` y `null` vs vacío). `StudentHistoryService.recordChanges(tx, { studentId, before, after, fields, source, changedByUserId })` inserta las filas y actualiza `students.data_updated_at`. Pruebas unitarias de `diffStudent` (sin cambios, un cambio, fechas, nulos).
- **Contrato:** cualquier código que modifique un estudiante (edición, campañas, perfil) llama `recordChanges` dentro de la misma transacción. Decidido por Habith (15 dic): `recordChanges` recibe un objeto y solo actualiza `data_updated_at` si hubo cambios reales; quien necesite marcar la vigencia sin cambios (HU-44) lo hace aparte. La pantalla del historial y su endpoint quedan para S3.

### T2.5 — HU-14 Activación de cuenta por correo (back) (Daniel) · NEXOEDU-26 · 3 pts

- **Estado (14 dic): back hecho.** Contrato en el #106 y back en el #107. El reenvío a una cuenta que ya activó responde 410 `TOKEN_EXPIRED_OR_USED` sin mandar correo (lo hace `OneTimeTokenService.issue`, que solo emite enlaces para cuentas `PENDING_ACTIVATION`); la suite de aislamiento lo prueba desde el 15 dic.

- **Depende de:** T2.3 (correo; la interfaz `MailService` ya existe), `OneTimeTokenService` (S1). **Bloquea:** el flujo completo del estudiante y del admin.
- **Primera subtarea, publicar el contrato (lun 21):** tipos de la respuesta de `GET /auth/activation/:token` (`{ email, requiresGuardianConsent }`) y de `POST /auth/activate` en `@nexoedu/shared/auth.ts`, con su fila en `contratos.md §6.2`. Mergeado el lunes; HU-14F arranca contra eso.
- **Back (Daniel):** `GET /auth/activation/:token` (`@Public`, `@SensitiveThrottle`) → `{ email, requiresGuardianConsent }` (menor de 18 según `birth_date` y la fecha de Bogotá; para admins `false`) o 410 `TOKEN_EXPIRED_OR_USED`. `POST /auth/activate { token, password }`: valida contraseña (mínimo 10, la lista común llega en S3), guarda hash, `status=ACTIVE`, consume el token y responde como un login (cookie incluida). `POST /students/:id/resend-invitation` (IA) y el de admins (HU-24) emiten un token nuevo; el anterior deja de servir.

### T2.5F — HU-14F Pantalla de activación (José; era de Oscar) · NEXOEDU-350 · 2 pts

- **Depende de:** el contrato de T2.5 (lun 21); antes de que entre el back, datos simulados con `// TODO(T2.5)`.
- **Front (José):** `src/pages/public/ActivatePage.tsx` (ruta `/activate/:token`, el token sale de `useParams`): muestra el correo, pide contraseña dos veces con indicador de fuerza, al terminar entra a la app; si `mustConsent`, va a `/consent`. Mensaje claro si el enlace venció ("Pide a tu colegio que te reenvíe la invitación").

### T2.6 — HU-31 Consentimiento digital (back) (Daniel) · NEXOEDU-43 · 3 pts

- **Depende de:** T2.5 y del chequeo de T2.0 (lleva migraciones). **Bloquea:** todo lo que hace el estudiante (S3: campañas).
- **Primera subtarea, publicar el contrato (lun 21):** `ConsentRequest`, `ConsentStatus` y el tipo de la política vigente en `@nexoedu/shared/consents.ts`, con su fila en `contratos.md §6.2`. Mergeado el lunes; HU-31F arranca contra eso.
- **Política por colegio (decidido por Habith, 15 dic):** cada colegio publica su propia política, porque la responsabilidad del tratamiento de datos es de la institución. El acudiente sigue escribiendo sus datos al aceptar si el estudiante es menor (no se precargan).
- **Back (Daniel):** migración tenant `consent_policies` con la versión base `base-2026-12` y el texto base de `contratos.md §3.3.1` (lo escribió el equipo; la política real la publica cada colegio), y migración tenant `consent_records` (`contratos.md §3.3`). `PUT /consents/policy` para el admin del colegio (`UpdateConsentPolicyRequest` en `consents.ts`): cada guardado crea una versión nueva y obliga a los estudiantes a aceptar otra vez; audita `CONSENT_POLICY_UPDATED`. `GET /consents/current-policy` (estudiante y admin), `POST /consents` (`ConsentRequest`: si el estudiante es menor, exige `givenBy=GUARDIAN` y nombre, tipo y número de documento y parentesco del acudiente; si es mayor, `givenBy=STUDENT` sin datos del acudiente), `GET /consents/me`. Guarda versión, fecha, IP y user agent. `ConsentGuard` global para `STUDENT` con `@AllowWithoutConsent()` en `/auth/*`, `/me`, `/consents/*`. `SessionUser.mustConsent` real. La tabla solo admite INSERT (el repositorio no tiene métodos de editar ni borrar; HU-73 lo refuerza con permisos). Auditoría `CONSENT_GIVEN` sin datos del acudiente en `metadata`.
- **Prueba de aislamiento:** un estudiante no puede ver el consentimiento de otro, y el admin de un colegio no cambia ni ve la política de otro.

### T2.6F — HU-31F Pantalla de consentimiento y de la política del admin (José; era de Oscar) · NEXOEDU-356 · 2 pts

- **Depende de:** el contrato de T2.6 (lun 21); antes de que entre el back, datos simulados con `// TODO(T2.6)`.
- **Front (José):** `src/pages/student/ConsentPage.tsx` (ruta `/consent`): muestra la política (texto plano con saltos de línea, **sin** HTML), formulario del acudiente si es menor, casilla "He leído y acepto", al enviar va a `/student/profile`. `RequireAuth` redirige aquí a todo estudiante con `mustConsent`. Para el admin, `src/pages/admin/ConsentPolicyPage.tsx` (ruta `/admin/consent-policy`, en el menú del admin): muestra la política vigente y un `Textarea` para publicar una versión nueva, con un aviso de que los estudiantes tendrán que aceptarla otra vez.

### T2.7 — HU-27 Crear estudiante con formulario individual (back) (Daniel) · NEXOEDU-39 · 3 pts

- **Depende de:** T2.1, T2.3, catálogos. **Bloquea:** T2.13 (reusa `StudentIdentityService`) y T2.7F.
- **Primera subtarea, publicar el contrato (lun 21):** `CreateStudentRequest` y `StudentDetail` en `@nexoedu/shared/students.ts`, con sus filas en `contratos.md §6.2`. Mergeado el lunes; HU-27F arranca contra eso.
- **Back (Daniel):**
  1. `StudentIdentityService` (`contratos.md §7`) en `src/modules/students/`: `isDocumentTaken`, `findTakenDocuments`, `isEmailTaken`, `findTakenEmails` (consultan `public.student_profiles` y `public.users`).
  2. `CreateStudentDto implements CreateStudentRequest` con `class-validator`: tipo y número de documento (normalizado: sin puntos ni espacios, mayúsculas), nombres, apellidos, fecha de nacimiento (no futura, edad entre 4 y 25), género, correo (obligatorio, se usa para activar), teléfono, dirección, localidad, barrio, grado, grupo opcional, `readyToGraduate` (solo permitido si el grado es 11).
  3. `StudentsService.create()`: `CatalogService.assertValid`, verifica documento y correo libres (409 `STUDENT_DOCUMENT_TAKEN` / `EMAIL_TAKEN`), transacción ADR 0008: identidad en `public` + `tenant.students` con `data_updated_at = now()`; después de confirmar, emite token de activación y envía `STUDENT_INVITATION`. Si el `UNIQUE` falla por carrera, igual responde 409.
  4. Auditoría `STUDENT_CREATED`. Caso en la suite de aislamiento (el estudiante queda solo en el schema de su colegio).

### T2.7F — HU-27F Formulario de estudiante (José) · NEXOEDU-352 · 2 pts

- **Depende de:** el contrato de T2.7 (lun 21); antes de que entre el back, datos simulados con `// TODO(T2.7)`.
- **Front (José):** `/admin/students/new` con `react-hook-form` + `zod` tipado con `CreateStudentRequest`, selector localidad → barrio, la casilla "por graduarse" solo aparece en grado 11. Al guardar: toast "Estudiante creado. Se envió la invitación a <correo>" y va al detalle.

### T2.8 — HU-28 Lista de estudiantes con filtros (back) (Daniel) · NEXOEDU-40 · 1 pt

- **Primera subtarea, publicar el contrato (lun 21):** `StudentListItem` (con `freshness`) y la query de filtros de `GET /students` en `@nexoedu/shared/students.ts`, con su fila en `contratos.md §6.2`. Mergeado el lunes; HU-28F arranca contra eso.
- **Back (Daniel):** ampliar `GET /students` del S1: `search` (nombre, apellido o documento, `ILIKE` sin distinguir mayúsculas; no ignora tildes), `grade`, `status`, `freshness` (`GREEN|YELLOW|RED`, traducido a rangos de `data_updated_at` en SQL). Sin `status` trae `ACTIVE` y `ALUMNI`. Una sola consulta Prisma ordenada por `status` (el enum ya pone a los egresados después de los activos), apellidos, nombres e `id`; sin `sort`. Cada ítem trae `freshness` calculado con `getFreshnessLight` (T2.11) y `pendingActivation` (una consulta a `public.users` por página con `StudentIdentityService`). `GET /students/:id` pasa a `StudentDetail` y audita `STUDENT_VIEWED`. Campos exactos en `contratos.md §6.2`.
- **Decisiones del 15 dic (Habith, dudas de Daniel):** sin `pg_trgm` ni `unaccent` (búsqueda sin tildes queda en `DEBT.md`), sin migración de índices (pocos miles de filas por colegio; HU-28 ya no espera el chequeo de T2.0) y las pruebas de orden usan apellidos sin tildes ni ñ, porque el orden de esos caracteres depende del collation de cada base.
- **Tipo local de S1:** `StudentSummary` de `src/modules/students/students.types.ts` se reemplaza por `StudentListItem` de `@nexoedu/shared` (sin quitar campos) y se borra.

### T2.8F — HU-28F Lista de estudiantes (José) · NEXOEDU-353 · 2 pts

- **Depende de:** el contrato de T2.8 (lun 21) y T2.11 (`FreshnessChip`); antes de que entre el back, datos simulados con `// TODO(T2.8)`.
- **Front (José):** `/admin/students`: tabla con búsqueda (300 ms), filtros, paginación del servidor, `FreshnessChip`, sección "Egresados" al final, acciones "Ver", "Editar", "Reenviar invitación" (solo si `pendingActivation`). Sin filtro de estado no aparecen los inactivos.
- **Tipo local de S1:** cuando entre `FreshnessLight` en shared (HU-33), `FreshnessChip` lo importa de ahí y se borra `apps/web/src/types/freshness.ts`.

### T2.9 — HU-29 Editar datos académicos (back) (Daniel) · NEXOEDU-41 · 1 pt

- **Depende de:** T2.4 (Oscar, martes 22). **Primera subtarea, publicar el contrato (lun 21):** `UpdateStudentAcademicRequest` en `@nexoedu/shared/students.ts`, con su fila en `contratos.md §6.2`. Mergeado el lunes; HU-29F arranca contra eso.
- **Back (Daniel):** `PATCH /students/:id` con `UpdateStudentAcademicDto` (`gradeCode`, `status`, `groupName`, `readyToGraduate`). El DTO **no** tiene campo de colegio; si alguien lo manda, `forbidNonWhitelisted` responde 400. En una transacción: actualiza y llama `recordChanges(tx, { …, source: 'ADMIN_EDIT' })`. Auditoría `STUDENT_UPDATED`.
- **Reglas del PATCH (Habith, 15 dic, dudas de Daniel):** `status` solo `ACTIVE` ↔ `INACTIVE` (a `ALUMNI` o desde `ALUMNI` → 400, eso es HU-34); `readyToGraduate: true` solo con grado 11, así que cambiar de 11 a otro grado con la marca en `true` → 400, salvo que venga `readyToGraduate: false` en la misma petición; `{}` → 400 `VALIDATION_FAILED`; sin cambios reales → 200 con el detalle, sin historial ni auditoría. Detalle en `contratos.md §6.2`. Las reglas van como funciones puras en un `*.rules.ts` con sus pruebas.

### T2.9F — HU-29F Detalle y edición de estudiante (José) · NEXOEDU-354 · 1 pt

- **Depende de:** el contrato de T2.9 (lun 21); antes de que entre el back, datos simulados con `// TODO(T2.9)`.
- **Front (José):** `/admin/students/:id` (detalle con datos y botón "Editar datos académicos" en un `Dialog`).

### T2.10 — HU-30 Perfil del estudiante (back) (Daniel) · NEXOEDU-42 · 1 pt

- **Estado (15 dic): back hecho.** Contrato en el #111 y `GET /me/student` en el #112, con auditoría `STUDENT_PROFILE_VIEWED` y su caso en la suite de aislamiento (egresado entra; admin 403; no se puede pedir el perfil de otro). La pantalla es HU-30F (José desde el 14 dic).

- **Depende de:** T2.11 (semáforo, Habith, lunes 21). **Primera subtarea, publicar el contrato (lun 21):** confirmar `StudentDetail` con `freshness` en `@nexoedu/shared/students.ts` (lo publica HU-27) y la fila de `GET /me/student` en `contratos.md §6.2`. HU-30F arranca contra eso.
- **Back (Daniel):** `GET /me/student` (ST, `@TenantScoped`): busca por `user_id` del contexto; si no existe → 404. Egresados también entran (el login de S1 permite `ALUMNI`; verificarlo con prueba).

### T2.10F — HU-30F Perfil del estudiante (José; era de Oscar) · NEXOEDU-355 · 2 pts

- **Depende de:** el contrato de T2.10 (lun 21); antes de que entre el back, datos simulados con `// TODO(T2.10)`.
- **Front (José):** `/student/profile` con datos personales, de contacto y académicos, y el semáforo con explicación ("Tus datos se actualizaron hace 120 días"). La edición de datos por el estudiante llega con las campañas (S3).

### T2.11 — HU-33 Semáforo de vigencia (Habith) · NEXOEDU-45 · 2 pts

- **Estado (16 dic): hecha.** La función pura `getFreshnessLight` y sus constantes entraron en el #98, `StudentDetail` trae `freshness` desde el #111 y `StudentListItem` con el filtro `freshness` de `GET /students` llegaron con HU-28 (#144 a #148). Su uso en los indicadores es parte de HU-53 (S3, Jorge).

- **Lunes 21 (lo usan T2.8 y T2.10).** `packages/shared/src/freshness.ts`: `getFreshnessLight(lastUpdate, today)` con días calculados en fechas de Bogotá; constantes `FRESHNESS_GREEN_MAX_DAYS = 90`, `FRESHNESS_YELLOW_MAX_DAYS = 180`. Pruebas en los bordes (90, 91, 180, 181, `null`). Exponer `freshness` en `StudentListItem` y `StudentDetail`. El `FreshnessChip` de S0 recibe el valor.

### T2.12 — HU-36 Plantilla oficial Excel/CSV (Habith) · NEXOEDU-48 · 2 pts

- **Estado (14 dic): hecha.** Contrato de columnas en el #99 y `GET /imports/template` en el #100.

- **Lunes 21 a martes 22.** Bloquea T2.13 y T2.15.
- **Cómo:** contrato de columnas en `packages/shared/src/imports.ts`: `IMPORT_COLUMNS = [{ key: 'documentType', header: 'tipo_documento', required: true, example: 'TI' }, …]` con: `tipo_documento`, `numero_documento`, `nombres`, `apellidos`, `fecha_nacimiento` (`AAAA-MM-DD`), `genero`, `correo`, `telefono`, `direccion`, `localidad`, `barrio`, `grado`, `grupo`, `por_graduarse` (`SI`/`NO`). Generador con `exceljs` en `src/modules/imports/template.builder.ts`: hoja "Estudiantes" con encabezados fijos y validación de datos (listas desplegables desde los catálogos, que viven en una hoja oculta "Listas"), hoja "Instrucciones" con la descripción de cada columna. `GET /imports/template?format=xlsx|csv`. Documentar columnas en `docs/imports.md`.

### T2.13 — HU-37 Carga y validación previa (Jorge) · NEXOEDU-49 · 8 pts

- **Depende de:** T2.12, T2.7 (`StudentIdentityService`, miércoles 23), catálogos. **Bloquea:** T2.14, T2.15.
- **Cómo:**
  0. **Primera subtarea, publicar el contrato (lun 21):** `ImportBatchSummary` e `ImportRowError` en `@nexoedu/shared/imports.ts`, con sus filas en `contratos.md §6.2`. Mergeado el lunes; HU-40 (José) arranca contra eso.
  1. Migración tenant `import_batches, `import_errors`, `import_rows` (`contratos.md §3.3`).
  2. `POST /imports` (IA, `@SensitiveThrottle`) con `FileInterceptor` de Nest, `limits.fileSize = IMPORT_MAX_FILE_MB`, solo `.xlsx` y `.csv` (por extensión **y** firma del archivo). El archivo nunca se guarda en disco.
  3. Lector en `src/modules/imports/readers/`: `xlsx.reader.ts` con `exceljs` (prohibido el paquete npm `xlsx`), `csv.reader.ts` (`csv-parse`). Si hay más de `IMPORT_MAX_ROWS` filas → 400 `IMPORT_TOO_MANY_ROWS` antes de validar. Encabezados distintos a la plantilla → 400 `IMPORT_INVALID_TEMPLATE`.
  4. Reglas como funciones puras en `import.rules.ts`: `normalizeRow`, `validateRow(row, catalogs)` (obligatorios, formatos, catálogos, barrio de la localidad, edad, `por_graduarse` solo en grado 11), `findDuplicatesInFile(rows)` (documento y correo). Luego una sola consulta a la BD por documentos y correos ya usados (`findTakenDocuments`, `findTakenEmails`). Por el ADR 0014, un documento que ya existe **en este mismo colegio** no es error: la fila queda marcada como actualización. Si existe en otro colegio, es error de la fila (los traslados son otro flujo).
  5. Resultado: si hay errores → lote `INVALID` con `import_errors` (fila, columna, código, mensaje en español) y **no** se guarda ninguna fila; si no → lote `VALID` y filas normalizadas en `import_rows`. Respuesta `ImportBatchSummary`.
  6. `GET /imports` (historial), `GET /imports/:id`, `GET /imports/:id/errors.csv` usando `csvEscape` (`src/common/utils/csv-escape.ts`: antepone `'` a celdas que empiezan con `=`, `+`, `-`, `@`, tabulador o retorno; pruebas).
  7. Pruebas unitarias de cada regla y e2e con archivos de ejemplo en `test/fixtures/imports/` (válido, con errores, duplicados internos, documento existente, demasiadas filas, archivo falso con extensión `.xlsx`).
- **Hecho cuando:** los 5 criterios de HU-37 se cumplen.

### T2.14 — HU-38 Inserción todo o nada (Jorge desde el 16 dic; era de Daniel, Habith y Oscar) · NEXOEDU-50 · 5 pts

- **Arranca desde** el lote `VALID` que deja Jorge en HU-37 (ver [Traspasos](#traspasos-quién-entrega-qué-y-desde-dónde-arranca-el-siguiente), punto 2). **Depende de:** T2.1, T2.13, T2.3. **Cómo:** `POST /imports/:id/confirm` (IA): exige lote `VALID` del mismo colegio; pasa a `IMPORTING`; en **una** transacción (ADR 0008) vuelve a verificar documentos y correos y hace **upsert por documento** (ADR 0014): las filas nuevas crean identidad con `createManyStudentIdentities` y estudiante con `createMany`; las de documentos que ya están en el colegio actualizan al estudiante y dejan cada campo cambiado en `data_change_history` con `source = IMPORT` y el valor anterior. Los estudiantes que no vienen en el archivo no se tocan. Decidido por Habith (15 dic): una fila `UPDATE` cuyos datos son iguales a los del estudiante (según `diffStudent`, o `IS DISTINCT FROM` si se hace en SQL) **no se toca**: no se hace `UPDATE` de `students` (ni cambia `updated_at`), no se escribe historial y no se mueve `data_updated_at`. Solo se actualizan y registran las filas con cambios reales, así la trazabilidad dice cuándo cambió de verdad un dato.; si algo falla, todo se revierte y el lote queda `FAILED` con un mensaje claro. Si sale bien: `IMPORTED`, `imported_count`, borra `import_rows`, emite tokens y encola las invitaciones (respetan el límite diario), audita `IMPORT_CONFIRMED`. `ImportBatchSummary.invitationsPending` dice cuántas salen otro día. e2e: confirmar dos veces no duplica; un documento que aparece entre validar y confirmar revierte todo.

### T2.15 — HU-40 Pantalla de carga masiva (José) · NEXOEDU-52 · 3 pts

- **Depende de:** T2.13 y T2.14 (las dos de Jorge); antes, datos simulados con `ImportBatchSummary`.
- **Cómo:** `/admin/imports`: pasos "1. Descarga la plantilla · 2. Sube tu archivo · 3. Revisa · 4. Confirma". Zona para soltar el archivo (valida tamaño en el navegador también), tabla de errores (fila, columna, mensaje) con paginación en cliente, botón "Descargar errores" (`errors.csv`), botón "Confirmar importación" solo si `VALID` con un `Dialog` de confirmación que muestra una advertencia fija (ADR 0014): la carga sobrescribe los datos de los estudiantes que ya existen, incluso los que ellos actualizaron en campañas, aviso de invitaciones pendientes, historial de cargas debajo.

### T2.16 — HU-24 Gestión de admins del colegio (back) (Oscar; era de Daniel) · NEXOEDU-36 · 2 pts

- **Primera subtarea, publicar el contrato (lun 21):** tipos de alta de admin y cambio de estado (`TenantDetail.admins` ya existe desde S1) en `@nexoedu/shared/tenants.ts`, con sus filas en `contratos.md §6.2`. Mergeado el lunes; HU-24F arranca contra eso.
- **Back (Oscar, en el módulo `tenants`):** `POST /tenants/:id/admins` (crea usuario + membresía + invitación), `PATCH /tenants/:id/admins/:userId { status }` (al desactivar revoca todos sus refresh tokens), `POST …/resend-invitation`. Pruebas: admin desactivado no puede entrar ni refrescar.

### T2.16F — HU-24F Pantalla de admins del colegio (José; era de Oscar) · NEXOEDU-351 · 1 pt

- **Depende de:** el contrato de T2.16 (lun 21); antes de que entre el back, datos simulados con `// TODO(T2.16)`.
- **Front (José):** sección "Administradores" en `/superadmin/schools/:id` con tabla, alta en `Dialog`, activar/desactivar con confirmación y reenviar invitación.

### T2.17 — HU-41 Modelo de campañas distritales e institucionales (Habith) · NEXOEDU-53 · 3 pts

- **Estado (13 dic): hecha.** ADR 0007 aceptado (#101 y #102).

- **Lunes 21 a miércoles 23.** Bloquea S3 completo.
- **Cómo:** ADR `0007-campanas.md` partiendo de `contratos.md §3.4`: institucionales en el schema del colegio, distritales en `public.district_campaigns` con alcance, inscripciones siempre en el colegio del estudiante (`campaign_enrollments` con `campaign_origin`), criterios estructurados, campaña Graduados como `is_system_campaign` con `system_key='GRADUATES'`, cómo se consolidan las distritales (por métricas, S3). Revisar con Daniel y Jorge el martes 22. Actualizar `contratos.md` si algo cambia.

### T2.18 — HU-73 Roles de base de datos con mínimo privilegio (Habith) · NEXOEDU-312 · 3 pts

- **Estado (14 dic): hecha.** `roles.sql`, `grantRuntimeAccess` y las e2e en el #103; ADR 0009, `deploy.md` y el paso del workflow en el #104. Habith confirmó el 14 dic que el secreto `RUNTIME_DB_PASSWORD` está en GitHub y que `DATABASE_URL` de Render ya usa `nexoedu_runtime`.

- **Cómo:** `apps/api/prisma/sql/roles.sql` parametrizado con variables de `psql` (`:runtime_password`, `:migrator_role`), solo SQL estándar: `nexoedu_runtime` (CONNECT, USAGE y CRUD en `public` y en cada `tenant_*`, sin DDL; solo `INSERT, SELECT` en `audit_logs` y `consent_records`), `nexoedu_backup` (solo lectura para `pg_dump`). El migrador es `postgres` en Supabase y `nexoedu_migrator` (dueño de los schemas) en la Alcaldía. `ALTER DEFAULT PRIVILEGES FOR ROLE <migrador>` para tablas nuevas. El provisioning (código de Jorge; Habith lo hace y Jorge revisa el PR) agrega el paso `grantRuntimeAccess` (`GRANT USAGE ON SCHEMA "<schema>" TO nexoedu_runtime`), y el script tiene un bloque que lo aplica a los colegios existentes. Pruebas e2e conectando como runtime: `CREATE TABLE`, `DROP SCHEMA` y `UPDATE audit_logs` fallan. ADR 0009. Cambiar `DATABASE_URL` de Render al rol runtime (usuario con el formato de Supavisor `nexoedu_runtime.<ref>`) y verificar `/health`.

### T2.19 — HU-78 Rediseño institucional del layout (José) · NEXOEDU-412 · 2 pts

- **Estado (15 dic): hecha.** Layout en el #110 y vitrina, logos y contraste AA del botón accent en el #114. Pruebas de `AppLayout` y `DesignSystemPage` en verde; revisado a 360, 768 y 1280 px sin desborde horizontal.

- **Historia nueva (14 dic, Habith):** José volvió y rediseñó el layout con la identidad de la Alcaldía (PR #110). HU-59 (NEXOEDU-71) sigue cerrada a nombre de Oscar en S1; esto es una mejora aparte, con historia y subtareas (NEXOEDU-413 y 414) de José.
- **Antes del lunes 21**, para que las pantallas de S2 se monten ya sobre el layout nuevo. Mientras no entre, nadie más toca `src/layouts/` ni `src/components/layout/`.
- **Cómo:** `components/layout/`: `AppShell`, `AppSidebar` (escritorio), `MobileSidebar` (drawer en 360 px), `AppHeader` (nombre del colegio y logos de la Alcaldía) y `SidebarContent`. El menú sigue saliendo de `nav-items.ts` (`navItemsByRole`); rutas, sesión y `RequireAuth` no cambian. El **menú de usuario** (nombre, rol y "Cerrar sesión") pasa del header al pie de la barra lateral; ahí mismo va "Cambiar contraseña" en S3 (T3.14F). El botón `accent` pasa a verde 600 por contraste AA.
- **Antes de mergear:** rama al día con `develop`; SVG de los logos optimizados (hoy pesan ~86 KB cada uno); si el código pasa de ~400 líneas, se divide (primero el shell, luego logos y vitrina del design system). El PR no edita `sprint-1.md` ni `contratos.md`: eso ya lo hace este cambio de plan.
- **Hecho cuando:** pruebas de `AppLayout` y `DesignSystemPage` en verde y el layout funciona en 360 px, 768 px y escritorio para los tres roles.

## Calendario y orden de merge

Cada back entra antes o el mismo día que su pantalla. El lunes 21 se mergean los PR pequeños de contrato (tipos en `@nexoedu/shared` y fila en `contratos.md`) de cada HU de back.

| Día | Habith | Jorge | Oscar | José | Daniel |
|---|---|---|---|---|---|
| Lun 21 | HU-33 · HU-36 | **HU-77 (PR temprano, bloquea toda migración tenant)** · contrato de HU-37 · HU-49 | Contrato de HU-24 (PR) · base HU-32 · HU-24 back | HU-14F y HU-31F (con datos simulados) · HU-27F | **ADR 0008 (PR mañana)** · contratos de HU-31, 27, 28 y 29 (PR) |
| Mar 22 | HU-36 (PR) · revisión ADR 0007 | HU-49 (PR) · HU-37 | Base HU-32 (PR) · HU-24 back | HU-14F · HU-31F · HU-27F | HU-31 back · HU-27 back |
| Mié 23 | HU-41 (PR) · HU-73 | HU-37 | HU-24 back | HU-14F (PR) · HU-31F (PR) · HU-27F (PR) | HU-31 back (PR) · HU-27 back (PR) |
| Jue 24 (festivo, sin PR) | HU-73 | HU-37 | HU-24 back · HU-38 (contra un lote `VALID` armado a mano) | HU-28F · HU-29F · HU-30F | HU-28 y HU-29 back |
| Vie 25 (festivo, sin PR) | HU-73 | HU-37 | HU-24 back · HU-38 | HU-28F · HU-29F · HU-24F | HU-28 y HU-29 back |
| Sáb 26 | HU-73 (PR) | HU-37 (PR) | HU-24 back (PR, en la mañana) · HU-38 | HU-28F, HU-29F, HU-30F y HU-24F (PR) · HU-40 | HU-28 y HU-29 back (PR, en la mañana) |
| Dom 27 | Review + retro + release | Correcciones | HU-38 (PR) · prueba de punta a punta | HU-40 (PR) | Correcciones |

Orden de merge: **T2.19 (antes del lunes 21) → T2.0 → T2.1 → T2.2 → T2.11 → T2.12 → T2.3 → T2.4 → T2.5 → T2.10 → T2.5F → T2.6 → T2.17 → T2.6F → T2.7 → T2.7F → T2.8 → T2.9 → T2.16 → T2.10F → T2.16F → T2.8F → T2.9F → T2.13 → T2.18 → T2.14 → T2.15.**

## HU que tocan código de otros

Cada HU tiene un solo dueño, pero estas usan o modifican código de otra persona. Se maneja así:

| HU | Dueño | Toca código de | Cómo se maneja |
|---|---|---|---|
| HU-73 Roles de BD | Habith | El provisioning de Jorge (`grantRuntimeAccess`) | Habith lo hace y Jorge revisa el PR. |
| HU-38 Todo o nada | Jorge (16 dic) | Las reglas y el staging de HU-37 (Jorge) y la escritura de identidad de Daniel (`PublicIdentityWriter`, `StudentIdentityService`) | Solo usa sus servicios exportados. Se respeta el orden de merge; si HU-37 se atrasa, HU-38 se prueba con un lote `VALID` armado a mano. |
| HU-32 base (T2.4) | Oscar | El módulo `students` de Daniel | Agrega `student-history.rules.ts` y `StudentHistoryService` sin cambiar lo de Daniel y lo exporta; Daniel revisa el PR. |
| HU-24 Admins del colegio | Oscar | El módulo `tenants` (Jorge y Daniel, S1) y `OneTimeTokenService` (Daniel) | Agrega endpoints sin cambiar los existentes; Daniel revisa el PR. |
| HU-78 Layout institucional | José | El layout de HU-59 (Oscar, S1) | Oscar revisa el PR. Desde que entre, el layout es de José; las demás pantallas solo agregan entradas en `nav-items.ts`. |

## Traspasos: quién entrega qué y desde dónde arranca el siguiente

Esta sección manda cuando una HU arranca sobre el trabajo de otra persona. Cada punto dice **qué entrega quién**, **cuándo** y **desde dónde arranca el siguiente, con qué reglas**. La regla general está en `AGENTS.md §3.7`.

1. **HU-27 (Daniel) → HU-37 y HU-38 (Jorge).** Daniel entrega `StudentIdentityService` (`isDocumentTaken`, `findTakenDocuments`, `isEmailTaken`, `findTakenEmails`) exportado por el módulo `students`, mergeado el **miércoles 23**. Jorge y Oscar lo llaman sin modificarlo; si necesitan otro método, se lo piden a Daniel.
2. **HU-37 → HU-38 (las dos de Jorge desde el 16 dic).** Jorge entrega, el **sábado 26**, un lote en `import_batches` con estado `VALID` y sus filas normalizadas en `import_rows`. Las de documentos que ya existen en el colegio vienen marcadas como actualización (ADR 0014). Oscar arranca en `POST /imports/:id/confirm` y no vuelve a leer el archivo ni a correr `validateRow`. Escribe con `PublicIdentityWriter.createManyStudentIdentities` (Daniel, ya en `develop`) y `recordChanges` (su T2.4) dentro de **una** transacción (ADR 0008). No cambia `readers/` ni `import.rules.ts`. Si HU-37 se atrasa, prueba con un lote `VALID` armado a mano en la e2e.
3. **HU-37 y HU-38 → HU-40 (José).** José arranca el lunes 21 contra `ImportBatchSummary` e `ImportRowError` (contrato de Jorge) con datos simulados. Cambia a las llamadas reales cuando entran `GET /imports*` (Jorge, sábado 26) y `POST /imports/:id/confirm` (Oscar, domingo 27).
4. **HU-38 (Jorge, S2) → HU-39 (Jorge, S3).** Jorge deja la confirmación en un método del servicio de imports que recibe el id del lote, sin lógica en el controller. Jorge lo mueve a un worker de BullMQ en S3 sin reescribirlo.
5. **HU-14 (Daniel, hecha) → HU-24 (Oscar).** Oscar usa `OneTimeTokenService.issue` y el envío de invitación tal como quedaron en el #107 para invitar y reenviar a los admins. Trabaja solo en el módulo `tenants` y Daniel revisa su PR.
6. **Contratos → pantallas de José.** Cada dueño de back publica su contrato el lunes 21: Daniel (HU-31, 27, 28, 29), Oscar (HU-24) y Jorge (HU-37). José arranca contra eso con datos simulados y `// TODO(T2.x)`. Cuando entra el back, el dueño le avisa y José cambia a la llamada real. Si el back necesita cambiar el contrato, el dueño del back actualiza el tipo en `@nexoedu/shared` y la fila de `contratos.md` en el mismo PR.
7. **HU-31 (Daniel) → HU-31F (José).** José hace también la pantalla del admin para la política (`/admin/consent-policy`, `PUT /consents/policy`). Si el back cambia el texto base o el tipo de la política, Daniel avisa a José.
8. **HU-32 base (Oscar, era de Habith) → HU-29 (Daniel), HU-38 (Jorge) y HU-44 (Habith, S3).** Oscar entrega `StudentHistoryService.recordChanges` exportado y mergeado el **martes 22**, con `diffStudent` en `student-history.rules.ts`. Quien lo usa lo llama dentro de su propia transacción y no lo modifica; si necesita otra fuente (`source`), se la pide a Oscar.

## Prueba de punta a punta del sprint (domingo 27, en Vercel + Render + Brevo)

1. El admin del Colegio Demo A (activado por correo real) crea un estudiante menor de edad con un correo de prueba del equipo.
2. Llega la invitación; el "acudiente" activa la cuenta, da el consentimiento con sus datos y ve el perfil con semáforo verde.
3. El admin sube una plantilla con 20 filas y 2 errores: ve los errores, descarga el CSV, corrige, vuelve a subir, confirma; se crean 20 estudiantes y salen 20 invitaciones.
4. Edita el grado de un estudiante; el historial (en BD) tiene la fila con `ADMIN_EDIT`.
5. El admin del Colegio Demo B no ve a ninguno (suite de aislamiento verde con los nuevos endpoints).

## Entregables que consume el Sprint 3 (criterio de salida)

- [ ] Estudiantes: crear, listar con filtros, detalle, editar académico, perfil propio, reenviar invitación.
- [ ] `StudentIdentityService`, `PublicIdentityWriter`, `StudentHistoryService` + `diffStudent`, `getFreshnessLight` en shared.
- [ ] Activación y consentimiento con `ConsentGuard`; `mustConsent` en la sesión.
- [ ] Correo real (Brevo) con cola, reintentos y límite diario; Mailpit en local.
- [ ] Redis/BullMQ disponibles (`QueueService.isEnabled()`).
- [ ] Carga masiva síncrona de punta a punta; `csvEscape`.
- [ ] ADR 0007 (campañas), ADR 0008 (transacción), ADR 0009 (roles BD) y la API corriendo con el rol runtime.

## Riesgos

| Riesgo | Acción |
|---|---|
| Brevo exige dominio propio para remitente | Usar un remitente verificado de Gmail del equipo para pruebas; anotar en DEBT que la Alcaldía debe dar su dominio. |
| Supavisor no acepta el rol nuevo | Verificar el formato `rol.<project-ref>`; si falla, dejar el rol runtime solo para la Alcaldía y documentarlo como riesgo aceptado en pruebas. |
| Archivos de Excel grandes congelan la API | El límite de filas y tamaño lo evita; S3 (HU-39) mueve el proceso a la cola. |
| Transacción grande en Supabase (5.000 filas) | `createMany` en bloques de 500 dentro de la misma transacción; medir con 5.000 filas el sábado. |
| José queda con todo el frontend: 15 puntos en el sprint (Habith lo aceptó el 14 dic). | Orden si se atrasa: primero HU-14F y HU-31F (bloquean al estudiante), luego HU-27F, HU-28F, HU-29F y HU-40, y al final HU-30F y HU-24F. José avisa el miércoles 23 si no llega. |
| Daniel sigue con la cadena de estudiantes (HU-27, 28 y 29 sobre el mismo módulo) y HU-31. | Ya se le quitaron HU-24 y HU-38 (las dos con Oscar). Si aun así se atrasa, se avisa a Habith el miércoles 23. |
| HU-77 (ADR 0015 en código) es el cuello de botella del sprint. | Si el lunes 21 no está el chequeo del `DO`, se retrasan tres HU de tres personas (HU-31, HU-32 y HU-37). Jorge la hace primero y nadie mergea migraciones tenant antes. |
| La cadena más larga es la de la carga masiva: HU-27 (Daniel) → HU-37 (Jorge) → HU-38 (Jorge) → HU-40 (José). | Respetar el orden de merge y los puntos de entrega de la sección Traspasos. |
