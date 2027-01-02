# Guía del frontend: cómo conectar cada pantalla con la API

Resumen corto, para José y su IA, de las decisiones de backend que afectan al front. Cada decisión dice **qué es**, **qué hace el front** y **por qué**. El detalle completo (campos, códigos, fechas) está en [`contratos.md`](contratos.md); si esta guía y `contratos.md` no dicen lo mismo, **manda `contratos.md`** y se avisa a Habith.

> Regla de siempre: si una pantalla necesita un endpoint, un campo o un código de error que no está en `contratos.md §6.2` ni en `@nexoedu/shared`, **no se inventa**. Se trabaja con datos simulados y `// TODO(Tn.x)` y se le pregunta al dueño del back (sección "Traspasos" del `sprint-N.md`).

## 1. Cómo se llama a la API

**1.1 Todo pasa por `/api` en el mismo dominio del front.**
- **Front:** solo `apiFetch('/students')` de `src/lib/api/client.ts`. La ruta va **sin** `/api` (lo pone `apiFetch`). Nunca `fetch` directo ni la URL de Render.
- **Por qué:** el proxy (Vite en local, `vercel.json` en pruebas, nginx en Docker y la Alcaldía) reenvía `/api` a la API. Así la cookie de sesión queda en el dominio del front, no hay CORS y el mismo build sirve en los tres entornos (ADR 0002 y 0011).

**1.2 Enviar datos.**
- **Front:** JSON con `apiFetch(path, { method: 'POST', json: datos })`. Archivos (carga masiva, imagen de campaña) con `body: formData` y **sin** `json`; no pongas `Content-Type` a mano, el navegador arma el `multipart` con su separador.
- **Por qué:** la API rechaza campos que el DTO no declara (`forbidNonWhitelisted`), así que se manda exactamente el tipo de `@nexoedu/shared`, nada más.

**1.3 Descargar archivos (plantilla, `errors.xlsx`, Excel de seguimiento e indicadores).**
- **Front:** un enlace `<a href="/api/...">` **no sirve**: esas rutas piden el access token en la cabecera y un enlace no lo manda. Se usa `apiDownload(path)` de `client.ts` (lo crea HU-40, ver `contratos.md §8`): pide el archivo con el token, lo convierte en `Blob` y dispara la descarga con el nombre que manda la API.
- **Por qué:** el token vive solo en memoria (punto 2.1) y la cookie solo sirve para renovar la sesión, no para autorizar descargas.

## 2. Sesión

**2.1 El access token vive solo en memoria; la sesión se recupera con la cookie `nx_refresh`.**
- **Front:** ya está hecho en `lib/api/token-store.ts` y `lib/auth/session.tsx`. Al abrir la app se llama `POST /auth/refresh`; mientras responde, `RequireAuth` muestra un cargando. Nunca guardes el token en `localStorage` ni en `sessionStorage`. El front no puede leer la cookie: solo sabe si hay sesión por la respuesta del refresh.
- **Por qué:** si una página tuviera un XSS, desde ahí no se podría robar el token. La cookie es `HttpOnly`, `Secure` y `SameSite=Strict`, y la API la rota en cada refresh (OWASP, HU-10).

**2.2 Un 401 se renueva una sola vez.**
- **Front:** `apiFetch` lo hace solo: ante un 401 pide un refresh (uno compartido aunque fallen varias peticiones a la vez), repite la petición y, si no hay sesión, manda a `/login`. Las rutas `/auth/*` no se reintentan.
- **Por qué:** cada refresh rota la cookie; dos refresh en paralelo harían que el segundo llegue con una cookie ya revocada, y la API lo trata como robo y cierra **todas** las sesiones del usuario.

**2.3 Pantallas que reciben una sesión sin pasar por el login (activación, consentimiento).**
- **Front:** `POST /auth/activate` responde un `LoginResponse` igual al del login: se pasa a `startSession(response)` de `useSession()` (HU-14F lo expone, `contratos.md §8`). Después de `POST /consents`, el `user.mustConsent` en memoria quedó viejo: se llama `renewSession()` y se pasa la respuesta a `startSession` para traer el usuario al día.
- **Por qué:** el `SessionProvider` es el único dueño de la sesión; si cada pantalla guardara el token por su lado, el temporizador de renovación quedaría desfasado.

**2.4 Página de inicio por rol y rutas protegidas.**
- **Front:** `SUPER_ADMIN` → `/superadmin/schools`, `INSTITUTION_ADMIN` → `/admin/students`, `STUDENT` → `/student/profile`, o `/consent` si `mustConsent` (en S4 los admin aterrizan en su tablero). `/` solo redirige. `RequireAuth` y `RequireRole` esconden pantallas.
- **Por qué:** es solo experiencia de usuario. La seguridad real la pone la API con sus guards (rol, colegio y consentimiento), así que un usuario que fuerce una URL igual recibe 403 o 404.

**2.5 El colegio nunca lo manda el front.**
- **Front:** no hay selector de colegio ni se envía `tenantId` ni `schemaName`. El nombre del colegio para la cabecera sale de `user.tenantName`. Única excepción: en S4 (HU-21F) el superadmin en acceso contextual manda `X-Tenant-Id`, y lo agrega `apiFetch`.
- **Por qué:** el colegio sale de la única membresía activa del usuario (ADR 0005, `contratos.md §3.2.1`). Si el cliente pudiera elegirlo, podría pedir datos de otro colegio.

## 3. Errores

**3.1 Todos los errores tienen la misma forma.**
- **Front:** `apiFetch` lanza `ApiError { status, code, message, details, correlationId }`. Para mostrarlo: `toastApiError(error)`. Para decidir qué hacer se mira `code` (estable, en inglés), **nunca** el texto de `message`.
- **Por qué:** `message` ya viene en español y sin detalles internos, listo para la persona, pero puede cambiar de redacción; `code` es el contrato (`ErrorCode` en `@nexoedu/shared/errors.ts`).

**3.2 Errores por campo.**
- **Front:** en un 400 `VALIDATION_FAILED` o un 409 de duplicado, `details` es `[{ field, message }]` con el nombre del campo del DTO (`documentNumber`, `email`…). Con `setError(field, { message })` de react-hook-form se pinta debajo del campo.
- **Por qué:** así el admin ve exactamente qué corregir sin leer un toast genérico.

**3.3 Códigos que el front trata distinto.**

| Código (HTTP) | Qué hace el front | Por qué |
|---|---|---|
| `UNAUTHORIZED` (401) | Nada: `apiFetch` renueva o manda al login. | Punto 2.2. |
| `INVALID_CREDENTIALS` (401) | Mensaje en el login: "Correo o contraseña incorrectos". | Es el mismo exista o no el correo, para no revelar cuentas. |
| `ACCOUNT_WITHDRAWN` (401) | Mostrar en el login el mensaje de la API: "Tu colegio registró tu retiro…". | Solo llega si la contraseña es correcta (ADR 0017), así el estudiante retirado sabe por qué no entra. |
| `CONSENT_REQUIRED` (403) | Navegar a `/consent`. | El estudiante perdió el consentimiento (por ejemplo, el colegio publicó otra política) con la app abierta. |
| `FORBIDDEN` (403) | Toast; no reintentar. | No tiene el rol o su colegio no está activo. |
| `NOT_FOUND` (404) | `EmptyState` "No encontramos…". | Un estudiante que pide algo ajeno recibe 404 y no 403, para que no pueda adivinar qué ids existen. |
| `TOKEN_EXPIRED_OR_USED` (410) | Mensaje "Este enlace ya no es válido. Pide a tu colegio que te reenvíe la invitación." | El enlace venció o lo reemplazó un reenvío. |
| `STUDENT_DOCUMENT_TAKEN`, `EMAIL_TAKEN` (409) | Error en el campo de `details`. | El documento es único en **todo** el sistema y el correo es único por cuenta. |
| `CONFLICT` (409) | Toast con `message`. | Choque genérico (por ejemplo, el correo de un admin nuevo ya tiene cuenta). |
| `RATE_LIMITED` (429) | Toast con `message`. | Límite de peticiones (login 5 por minuto; activación, importación y otras con su propio límite). |
| `IMPORT_*`, `FILE_TYPE_NOT_ALLOWED` (400/413) | Mensaje en la zona de carga. | El archivo no se pudo ni leer (punto 6). |
| `CAMPAIGN_LIMIT_REACHED` (409, S3) | `toastApiError`. | Tope de 20 campañas abiertas por colegio (punto 7.1). |
| `CAMPAIGN_ALREADY_STARTED` (409, S3) | Toast; en una campaña que ya empezó, el formulario bloquea criterios y alcance. | Así nadie que ya se inscribió deja de ser elegible a mitad de camino (ADR 0007). |
| `SYSTEM_CAMPAIGN_LOCKED` (409, S3) | No debería pasar: el formulario de Graduados solo deja editar título, descripción y mensaje del correo. | Graduados es la campaña del sistema (punto 7.2). |

**3.4 Reintentos.** TanStack Query no reintenta los 4xx y sí los 5xx y fallos de red (`lib/api/query-retry.ts`), porque Render gratis tarda en despertar y repetir un 4xx no arregla nada.

## 4. Datos y formatos

**4.1 Tipos de `@nexoedu/shared`, nunca tipos locales.**
- **Front:** las respuestas se tipan con el tipo compartido (`StudentDetail`, `PageResult<T>`…) y el zod del formulario con `z.ZodType<CreateStudentRequest>`. Si el tipo aún no existe, se crea uno local con `// TODO(Tn.x)` y se borra cuando llega.
- **Por qué:** si el contrato cambia, el front deja de compilar y nos enteramos antes del PR, no en la demo.

**4.2 Listas paginadas en el servidor.**
- **Front:** se manda `page` (desde 1) y `pageSize` (máximo 100, por defecto 20) y llega `PageResult<T> = { items, page, pageSize, total }`. La búsqueda espera 300 ms antes de pedir. Llave de TanStack Query con los filtros (`['students', params]`) y `placeholderData: keepPreviousData` para que la tabla no parpadee (ya se usa en `features/tenants/api.ts`).
- **Por qué:** un colegio puede tener miles de estudiantes; traerlos todos al navegador es lento y expone datos de menores que nadie está mirando. `sort` solo se manda donde el endpoint lo acepta (la lista de estudiantes **no**, punto 5.2).

**4.2.1 Paginador común.**
- **Front:** las listas usan `DataTablePagination` (`components/ui/data-table.tsx`): total, cantidad por página (20, 50 o 100) y salto directo a una página. `page` y `pageSize` viven en la URL; se leen con `parsePageSize` y se cambian con `updateListPage` y `updateListPageSize` (`features/tenants/tenants.rules.ts`). Cambiar la cantidad vuelve a la página 1.
- **Por qué:** la lista se puede compartir y el botón atrás funciona. 100 es el máximo que acepta la API. Las listas de campañas filtran en el navegador porque la API no filtra por estado; hay pocas (tope de 20 abiertas por colegio).

**4.3 Catálogos.**
- **Front:** `useCatalogs()` (`GET /catalogs`, una vez por hora). Selector localidad → barrio filtrando `neighborhoods` por `localityId`. El front muestra el `name` y manda el `code` o el `id`.
- **Por qué:** son datos fijos (tipos de documento, géneros, grados, 5 localidades, 187 barrios); pedirlos en cada pantalla gasta red. La API los valida igual al guardar.

**4.4 Fechas.**
- **Front:** las fechas con hora llegan en ISO 8601 UTC y se muestran en hora de Bogotá (`timeZone: 'America/Bogota'`). Las fechas sin hora (nacimiento) van y vienen como `YYYY-MM-DD` y se muestran tal cual, sin convertirlas a `Date` (un `new Date('2010-05-03')` en Bogotá se corre al día anterior).
- **Por qué:** se guarda todo en UTC y la edad y los días se cuentan con la fecha de Bogotá.

**4.5 Texto de usuarios siempre como texto.**
- **Front:** la política de datos, los mensajes de campaña y cualquier texto que escriba una persona se pintan como texto (con `whitespace-pre-line` para respetar los saltos de línea). Prohibido `dangerouslySetInnerHTML` e `innerHTML`.
- **Por qué:** evita XSS. La API guarda texto plano, no HTML.

## 5. Estudiantes y sesión del estudiante (S2)

**5.1 Activación (HU-14F, `/activate/:token`).** `GET /auth/activation/:token` devuelve `{ email, requiresGuardianConsent }` sin gastar el enlace; `POST /auth/activate { token, password }` crea la contraseña (mínimo 10 caracteres) y entra (punto 2.3). Si `user.mustConsent`, va a `/consent`. **Por qué:** el colegio precarga al estudiante y el estudiante solo activa su cuenta por correo (ADR 0004); consultar sin consumir permite mostrar el correo antes de pedir la contraseña.

**5.2 Lista (HU-28F, `/admin/students`).** Decidido por Habith el 15 dic:
- `StudentListItem` trae `id`, `documentTypeCode`, `documentNumber`, `firstNames`, `lastNames`, `gradeCode`, `groupName`, `status`, `dataUpdatedAt`, `freshness` y `pendingActivation`. **No** trae correo, teléfono ni nacimiento: eso está solo en el detalle, porque son datos de menores.
- Filtros: `search`, `grade`, `status`, `freshness`. Sin `status` llegan activos y egresados; los inactivos solo con `status=INACTIVE`.
- Orden fijo (activos, luego egresados; por apellidos). No se manda `sort`: la API responde 400. La sección "Egresados" se arma con el orden que ya llega.
- La búsqueda no ignora tildes ("Jose" no encuentra "José"); es deuda conocida (`docs/context/DEBT.md`). Se puede poner una ayuda en el buscador.
- "Reenviar invitación" (`POST /students/:id/resend-invitation`) solo si `pendingActivation` es `true`.

**5.3 Crear, ver y editar.** `POST /students` responde 201 `StudentDetail` y manda la invitación después de guardar: si el correo falla, el estudiante igual queda creado y el admin usa "Reenviar invitación". `GET /students/:id` queda en la auditoría (`STUDENT_VIEWED`), por eso no se precarga el detalle al pasar el mouse por la lista. `PATCH /students/:id` solo cambia grado, estado, grupo y "por graduarse"; el colegio no se cambia desde ahí (los traslados son otro flujo, punto 5.8). La casilla "por graduarse" solo se muestra en grado 11, igual que la valida la API.

**5.4 Semáforo de vigencia.** Cada estudiante trae `freshness` (`GREEN`, `YELLOW`, `RED`) ya calculado; el front **no** lo recalcula, solo lo pinta con `FreshnessChip` (color **y** texto, por accesibilidad). Verde hasta 90 días, amarillo de 91 a 180, rojo más de 180 o nunca. Para "hace N días" se usa `dataUpdatedAt`. Un estudiante recién creado empieza en verde. **Por qué:** la regla vive en una sola función (`getFreshnessLight` en shared) y los días se cuentan con la fecha de Bogotá; si el front la recalculara con la hora del navegador, podría mostrar otro color que la API.

**5.5 Perfil del estudiante (HU-30F).** `GET /me/student` devuelve su `StudentDetail` (egresados incluidos). Responde 403 `CONSENT_REQUIRED` mientras no haya consentimiento, por eso el estudiante pasa primero por `/consent`. La edición por el propio estudiante llega con las campañas en S3.

**5.6 Consentimiento (HU-31F).** Decidido por Habith el 15 dic:
- Cada colegio tiene **su propia** política (no hay una global). El estudiante la ve con `GET /consents/current-policy` y su estado con `GET /consents/me` → `{ mustConsent, requiresGuardianConsent }`.
- Menor de 18 (`requiresGuardianConsent`): `POST /consents { givenBy: 'GUARDIAN', guardian: { fullName, documentTypeCode, documentNumber, relationship } }`. Mayor: `{ givenBy: 'STUDENT' }` sin `guardian`. Los datos del acudiente **no** se precargan.
- El admin publica una versión nueva en `/admin/consent-policy` con `PUT /consents/policy { content }` (texto plano, máximo `CONSENT_POLICY_MAX_LENGTH` en el zod, nunca el número suelto). Al publicar, **todos** sus estudiantes vuelven a `mustConsent=true`: la pantalla lo avisa antes de guardar.
- **Por qué:** la responsabilidad del tratamiento de datos es de cada institución (Ley 1581), y el menor consiente por medio de su acudiente desde la cuenta del estudiante, porque no hay usuarios de padres (ADR 0004). Un colegio nuevo arranca con un texto base para no dejar bloqueados a sus estudiantes.

**5.7 Admins del colegio (HU-24F).** `POST /tenants/:id/admins { email }` crea un admin `PENDING_ACTIVATION`; `PATCH /tenants/:id/admins/:userId { status }` activa o desactiva (desactivar cierra sus sesiones al instante); `.../resend-invitation` da un enlace nuevo. `TenantDetail.admins` incluye los desactivados para poder reactivarlos. **Por qué:** un usuario solo tiene una membresía activa, así que el admin de un colegio siempre es una cuenta nueva (409 si el correo ya existe).

**5.8 Mis trámites: traslado o retiro (S4, ADR 0017).**
- **Estudiante, `/student/requests`:** `GET /me/exit-requests` trae `canRequest`, `requiresGuardian` e `items`. El botón sale solo con `canRequest`. Si `requiresGuardian`, el formulario suma `GuardianFields` (el mismo de `/consent`) y manda `guardian`; si es mayor, no se manda. Con una pendiente, solo se ofrece cancelarla.
- **Admin, `/admin/exit-requests`:** lista con las pendientes primero y filtro de estado. "Revisar" abre el detalle; aceptar y rechazar piden un paso más, y rechazar exige una respuesta que el estudiante lee tal cual.
- **Ficha del estudiante:** "Retirar" usa `POST /students/:id/withdraw`. No sale para egresados ni retirados. Con `withdrawnAt`, la ficha muestra "Retirado", queda de solo consulta y no pinta la vigencia.
- **Modo soporte:** la entrada del menú no sale (`hideInSupport` en `nav-items.ts`), porque la API responde 403.
- **Colegio nuevo:** no hay pantalla aparte. Se matricula con "Nuevo estudiante" o la carga masiva; si sigue activo en otro colegio, llega el 409 con el mensaje listo para mostrar.
- **Por qué:** el trámite es entre la familia y los colegios; el superadmin no interviene (Habith, 27 dic).

**5.9 Mi institución del estudiante (HU-89F, `/student/school`).** `GET /school` devuelve `SchoolInfo` del colegio de la sesión, con el logo. Es de solo lectura; los datos vacíos no se muestran.

## 6. Carga masiva (HU-40, S2; barra de progreso HU-39F en S3)

- **Todo o nada:** si **una** fila tiene error no se guarda ninguna. **Por qué:** evita colegios con la mitad de los estudiantes cargados y es lo que pidió Habith (ADR 0004).
- **Plantilla:** `GET /imports/template?format=xlsx|csv` con `apiDownload` (punto 1.3). Las columnas salen de `IMPORT_COLUMNS` en shared; si se muestran en pantalla, se leen de ahí.
- **Subir:** `POST /imports` con `FormData` y el archivo en el campo **`file`**. En el navegador se revisa extensión (`.xlsx`, `.csv`) y tamaño solo para avisar rápido; la API valida igual (extensión, firma del archivo, 5 MB y 5000 filas por defecto, configurables en la API).
- **Respuesta:** un archivo con errores **no** es un error HTTP. Llega 201 con `ImportBatchDetail` en `VALID` o `INVALID`; el front mira `status`. Los 400/413 son solo para archivos que ni se pueden leer (`IMPORT_INVALID_TEMPLATE`, `IMPORT_TOO_MANY_ROWS`, `IMPORT_FILE_TOO_LARGE`, `FILE_TYPE_NOT_ALLOWED`).
- **Errores por fila:** `errors` trae `{ rowNumber, column, code, message }`, ordenado por fila (la fila 2 es la primera de datos, como en Excel). El `message` **no** repite el documento ni el correo de la fila: con fila y columna el admin lo encuentra en su archivo. **Por qué:** esos errores se guardan para siempre y son datos de menores (Habith, 15 dic). "Descargar errores" baja `GET /imports/:id/errors.xlsx`.
- **Confirmar:** botón solo con `VALID`, `POST /imports/:id/confirm` (HU-38). El `Dialog` muestra `newCount` y `updateCount` y la advertencia fija: la carga **sobrescribe** los datos de los estudiantes que ya existen, incluso los que ellos actualizaron en campañas. **Por qué:** un documento que ya está en el colegio se actualiza, no es error (ADR 0014); las filas sin cambios no se tocan. Si `invitationsPending > 0`, se avisa que esas invitaciones salen otro día (límite diario de correos).
- **Historial:** `GET /imports` (paginado, la más reciente primero). El buscador, el filtro de estado y el orden (`search`, `status`, `sort`) ya los acepta la API; se mandan solo cuando la persona los usa. El detalle trae los datos de la línea de tiempo y, con el lote `VALID`, el pronóstico de invitaciones. Solo `progress` y "Intentar de nuevo" (`retry`) llegan en S3 · HU-39.
- **Pantallas:** `/admin/imports` (historial), `/admin/imports/new` (plantilla y archivo) y `/admin/imports/:id` (revisión, confirmación y resultado).
- **Desde S3 (HU-39):** subir y confirmar responden 202 con el lote en `VALIDATING` o `IMPORTING`; el front consulta `GET /imports/:id` cada 2 s mientras siga en esos estados y muestra `progress`. Un lote `FAILED` se reintenta con `POST /imports/:id/retry`. Si el detalle trae `stalled: true`, el trabajo se perdió de la cola y el lote no va a avanzar solo: se ofrece el mismo "Intentar de nuevo" aunque siga en `VALIDATING` o `IMPORTING`.

## 7. Campañas, notificaciones y tableros (S3 y S4)

Los tipos de S3 y S4 los publica cada dueño del back el primer día del sprint; hasta entonces, datos simulados.

**7.1 Tope de campañas.** Máximo 20 campañas institucionales abiertas por colegio (borradores, programadas y activas; Graduados y las distritales no cuentan). Al crear o reabrir puede llegar 409 `CAMPAIGN_LIMIT_REACHED`: se muestra con `toastApiError`. No hay botón "Eliminar": una campaña se cierra, y se puede reabrir o extender con `PATCH` y una nueva fecha de cierre. **Por qué:** es un límite de protección (Habith, 12 dic): evita que un colegio llene la base de datos con miles de campañas. La API lo garantiza con un candado por colegio, así dos altas al mismo tiempo no pasan el tope. No se borra porque los datos se conservan siempre.

**7.2 Graduados.** Cada colegio la tiene sola desde que nace; va fija arriba en `/admin/campaigns`. El formulario solo deja editar título, descripción y mensaje del correo; no se reabre ni se extiende. **Por qué:** sus criterios (grado 11 "por graduarse") y fechas son del sistema.

**7.3 Origen en las rutas.** Las rutas del estudiante y del seguimiento llevan el origen: `/me/campaigns/:origin/:id/...` con `DISTRICT` o `INSTITUTIONAL`. **Por qué:** las distritales viven en `public` y las institucionales en el schema del colegio (ADR 0007), y un id solo no dice dónde buscar.

**7.3.1 Mis inscripciones y etapas (HU-113F).** `/student/campaigns` tiene dos pestañas: "Disponibles" (las de `GET /me/campaigns` en las que aún no se inscribe) y "Mis inscripciones" (`GET /me/campaigns/enrollments`, también las cerradas). El detalle vive en `/student/campaigns/enrollments/:origin/:id`, la misma ruta que llega en los avisos. Las etapas se pintan igual para los tres roles con `StageTimeline`; solo quien lanzó la campaña ve `StagesPanel`. **Por qué:** así todos leen lo mismo, y la institución no puede mover una distrital.

**7.3.2 Documento de la campaña (HU-114F).** La institución lo pone en el formulario (`DocumentSection`, se guarda aparte con `PUT /campaigns/:id/document`) y revisa los envíos en el detalle (`DocumentPanel`). El estudiante lo ve en el detalle de su inscripción (`DocumentCard`). Los archivos se piden con `apiDownload` y las fotos con `apiBlob`; un PDF siempre se descarga, no se abre en la página. En modo soporte no se pide nada: la API responde 403. **Por qué:** pueden ser documentos de menores y no salen por una URL que se pueda reenviar (ADR 0019).

**7.4 Imágenes de campañas.** Se suben con `PUT /campaigns/:id/image` (multipart, campo `image`, JPG, PNG o WebP hasta 2 MB). La campaña trae `imageUrl` firmada que **vence** (60 min): no se guarda, se usa la que llega con la campaña. Si es `null`, fondo por defecto. **Por qué:** el bucket de las imágenes es privado (ADR 0012 y 0016); la URL firmada solo abre esa imagen y por un rato.

**7.5 Notificaciones.** `GET /notifications/unread-count` cada 60 s para la campana. **Por qué:** sin websockets en el stack, una consulta cada minuto basta y no carga la API.

**7.6 Tableros (S4).** El front solo **lee** `GET /indicators/school` y `/indicators/district`; no calcula porcentajes ni suma colegios. En el distrital, la API ya cambia los conteos de 1 a 4 por "menos de 5" antes de responder: el front muestra lo que llega. **Por qué:** las tablas guardan solo conteos y el endpoint calcula; el número real pequeño nunca debe llegar al navegador (Ley 1581, `docs/indicators/README.md`).

**7.7 MFA y acceso contextual (S4).** Si el login del superadmin responde `mfaRequired`, se pide el código y se manda con `mfaToken` a `POST /auth/login/mfa`. En acceso contextual, `apiFetch` agrega `X-Tenant-Id` solo mientras dure, con el banner visible. Los contratos exactos los publica Jorge el lunes 4.

## 8. Lo que todavía no está definido

Si una pantalla llega a uno de estos puntos, se pregunta a Habith en lugar de decidir en el código:

- La forma exacta de `CampaignDetail`, el seguimiento, las notificaciones e indicadores (llegan con su contrato en S3).
- El grado 0 (Transición) en el catálogo de grados: por ahora no existe.
