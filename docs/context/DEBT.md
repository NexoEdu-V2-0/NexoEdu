# Deuda técnica, riesgos y decisiones abiertas

## Decisiones abiertas (cada una se cierra con un ADR)
1. ~~Estrategia Prisma para schemas dinámicos~~ → ADR 0006 (S0).
2. ~~Qué tablas van en Core y cuáles en tenant~~ → ADR 0005 (S0).
3. ~~Campañas distritales: cómo llegan a varios colegios y cómo se consolidan las respuestas~~ → ADR 0007 (HU-41, S2).
4. Traslado de un estudiante entre colegios, ahora que el documento es único en todo el sistema (ADR 0004).
5. ~~Carga masiva todo o nada: escribe en `public` (registro de documentos, usuarios) y en el schema del colegio, y dos clientes Prisma no comparten transacción~~ → ADR 0008 (T2.1, aceptado el 14 dic), sobre el ADR 0014: una sola transacción con el cliente del colegio y `PublicIdentityWriter`.
6. ~~Credenciales de base de datos: el provisioning crea schemas desde la API y el PDF pide que el usuario de la API no tenga `CREATE SCHEMA`~~ → ADR 0009 (HU-73, S2). Queda el riesgo aceptado de que el proceso de la API conserve `DIRECT_URL` para el provisioning.
7. Migrar datos de la v1 o arrancar con semillas.
8. ~~MFA del superadmin~~ → HU-17 pasó a Should Have en S4 (Jira, 8 dic).
9. ~~Entorno de pruebas~~ → ADR 0002. ~~Gestor de paquetes~~ → pnpm (workspaces, sin Turborepo). ~~Proveedor de correo~~ → Brevo. ~~Roles, consentimiento e identidad~~ → ADR 0004.

## Lecciones de la v1 que no deben repetirse
- Secretos y datos personales versionados en el repositorio.
- XSS por `innerHTML` sin escape.
- Refresh token en `localStorage`, sin rotación ni revocación; sin rate limit ni helmet.
- Reglas de negocio aplicadas solo en el frontend (p. ej. no transferir estudiantes de institución).
- Listas sin paginación filtradas en el navegador; métricas pedidas una por tarjeta (N peticiones).
- Sin pruebas versionadas, sin linter, sin CI en GitHub; migraciones a mano.
- Historial académico y auditoría inexistentes (se sobrescribía la misma fila).

## Deuda de la v2
- `student_contacts` (contactos del estudiante, 1:N): estaba en el ERD (#37) para HU-31, pero ninguna tarea de S2 a S4 la crea y los datos del acudiente van en `consent_records`. Queda fuera de alcance; el diseño sigue reservado en `contratos.md §3.3` por si un colegio pide más contactos.
- `apps/api/package.json`: en HU-22 `prisma` (el CLI) pasó de devDependency a `dependencies` para que llegue a la imagen `runtime`, porque `TenantMigrator.migrateSchema` corre dentro de la API al provisionar un colegio. La imagen pesa un poco más (el CLI y sus motores). Si se prefiere una imagen más liviana, la alternativa es que el provisioning deje la migración al runner `db:migrate:tenants`. Pendiente de confirmar con Habith en el PR de HU-22.
- Provisioning sin cola: `POST /tenants` lanza `ProvisioningService.provision` en el mismo proceso, sin esperarlo. Si la API se reinicia a mitad, el colegio queda en PROVISIONING y el superadmin lo retoma con "Reintentar". Decidido (Habith, 13 dic): se queda así, sin cola; ninguna tarea de S3 ni S4 lo mueve a BullMQ porque "Reintentar" ya cubre el caso.
- Límite diario de correo sin Redis (HU-49): el contador vive en Redis, así que sin `REDIS_URL` los correos salen directo y sin tope. En Render siempre hay Key Value; en la Alcaldía, el contenedor `redis`.
- Remitente de Brevo con Gmail (HU-49): en pruebas el remitente es un Gmail del equipo y algunos correos pueden llegar a spam. Para producción la Alcaldía debe dar un dominio propio y verificarlo en Brevo (o usar su SMTP).
- Búsqueda de estudiantes sin ignorar tildes (HU-28): `GET /students` usa `ILIKE`, así que "Jose" no encuentra "José". Ignorarlas pide la extensión `unaccent` (viene en el contrib de Postgres) o una columna normalizada que se mantenga al día en cada escritura (alta, carga, edición, perfil y campañas). Decidido (Habith, 15 dic): se queda así en S2, sin extensiones nuevas.
- **Clientes Prisma por colegio con 300+ colegios (bloqueante antes de producción).** `TenantPrismaFactory` (ADR 0006) guarda un cliente por colegio en una caché LRU de `TENANT_CLIENT_CACHE_SIZE` (20) clientes, cada uno con hasta `TENANT_DB_POOL_MAX` (2) conexiones y unos 5 MB. Para pruebas y la demo alcanza, pero la meta es que entren todos los colegios de la ciudad (más de 300) y así no escala:
  - **Memoria:** tener los 300 en caché serían unos 1,5 GB solo en clientes. Render Free tiene 512 MB, y el servidor de la Alcaldía todavía no lo conocemos.
  - **Conexiones:** en el peor caso son 300 × 2 = 600 más las del Core. El pool de `pg` suelta las conexiones que llevan un rato sin uso, así que en la práctica se cuentan las consultas al mismo tiempo y no los clientes guardados, pero un pico de muchos colegios a la vez puede pasar el `max_connections` de Postgres (100 por defecto) o el límite del pooler de Supabase.
  - **Caché que no alcanza:** con más colegios activos que la caché, los clientes entran y salen todo el tiempo (más lento). Además, `evictIfFull` hace `$disconnect` sin esperar, así que si una petición todavía usa el cliente expulsado puede fallar.
  - **Qué hacer antes de producción:** medir con la carga real (colegios activos a la vez, memoria y conexiones); dimensionar `TENANT_CLIENT_CACHE_SIZE` y `TENANT_DB_POOL_MAX` según el servidor de la Alcaldía (posiblemente `max=1` y una caché más grande); cerrar el cliente expulsado solo cuando termine lo que tiene en curso; y poner un pooler (PgBouncer) delante de Postgres. Si con eso no alcanza, cambiar de estrategia es un ADR nuevo que reemplaza al 0006.
- **Pendiente back de HU-40 (pantalla de carga masiva).** La pantalla sigue el diseño "NexoEdu web: vistas actuales" y pide datos que la API de HU-37/38 no entrega. Los campos ya están en `@nexoedu/shared/imports.ts` como opcionales (para que la API compile) y en `contratos.md §6.2` como "Pendiente back (HU-40)". Mientras no lleguen, el front no muestra el bloque que depende de ellos. Qué falta y de dónde sale cada dato:
  - **`GET /imports` con `search`, `status` y `sort`** (`ListImportsQuery`). Hoy `ListImportsQueryDto` solo acepta `page` y `pageSize`, y con `forbidNonWhitelisted` responde 400 si llega otro campo: el buscador, el filtro y el orden del historial fallan hasta que se agreguen. `search` filtra `file_name` con `ILIKE`; `sort` admite `fileName`, `createdAt`, `totalRows`, `errorCount` (con `-` descendente; por defecto `-createdAt`). El front ya los manda solo cuando la persona los usa.
  - **`uploadedByEmail`**: correo de `uploaded_by_user_id`. Está en `public.users`, así que se pide al servicio de usuarios por id (sin FK entre schemas).
  - **`validatedAt`**: columna nueva `validated_at` en `import_batches`, que se llena al pasar a `VALID` o `INVALID`.
  - **`invitationsSent` e `invitationsSentAt`**: cuántas invitaciones `STUDENT_INVITATION` del lote ya salieron y cuándo fue el último envío. Pide guardar el id del lote en el trabajo de correo (o un contador en `import_batches` que actualice el procesador de la cola `mail`).
  - **`invitationsForecast { today, later }`** (solo con el lote `VALID`): con `newCount` invitaciones por enviar, `today = min(newCount, cupo que queda hoy)` y `later = newCount - today`. El cupo sale del límite diario de correo (`MAIL_DAILY_LIMIT`) menos lo ya enviado hoy y lo que está en cola (`MailService.getPendingCount()`). Sin Redis no hay tope: `today = newCount`, `later = 0`.
  - **`progress`** y **`POST /imports/:id/retry`**: ya estaban planeados en S3 · HU-39. "Intentar de nuevo" llama a `retry` desde ya.
  - **Dueño:** Jorge (módulo `imports`, HU-37/38/39). Está en su XML de S2 como `<pending-back>`.
- **Pendiente back de las pantallas de estudiantes (HU-27F a HU-30F).** Revisé las vistas `Est*` y `Perfil*` del diseño contra `@nexoedu/shared/students.ts`. El formulario, la lista (sin orden por columna, con filtros de grado, estado y vigencia), el detalle, el diálogo de edición y el perfil caben en el contrato que ya está en `develop`. Lo único que falta:
  - **`SessionUser.displayName`**: la tarjeta de la cuenta del diseño muestra nombre y correo ("Valentina Rojas · valentina.rojas@…"), pero `public.users` no guarda nombre. El campo ya está en `@nexoedu/shared/auth.ts` como opcional y en `contratos.md §6.2` (fila de `GET /me`).
    - **Estudiante:** al armar la sesión (`AuthService`, en login, refresh, activate y `GET /me`), leer `first_names` y `last_names` de `tenant.students` con el `student_id` de `public.student_profiles`, usando el cliente del schema del colegio (`TenantPrismaFactory`). Sin join entre schemas. Se muestra el primer nombre y el primer apellido.
    - **Admin y superadmin:** `null` por ahora. Para mostrar su nombre hace falta una columna `full_name` en `public.users` (migración Core) y pedirlo al crear el admin (HU-22/HU-24). Queda para cuando Habith lo priorice.
    - **Mientras no llegue:** la web muestra el correo en la primera línea, como hoy.
    - **Dueño:** Daniel, por confirmar con Habith (los nombres viven en el módulo `students`). Está en su XML de S2 como `<pending-back>`.

## Overrides de dependencias (`pnpm-workspace.yaml`)

Forzamos versiones de algunas dependencias indirectas para cerrar vulnerabilidades conocidas cuando el paquete que las trae no publica su propia corrección. Cada override es deuda: hay que quitarlo cuando el paquete padre se actualice, porque si no puede chocar con la versión que ese paquete espere. Antes de quitar uno, corre `pnpm audit` y `pnpm why -r <paquete>`.

| Override | Lo trae | Alerta | Por qué así | Quitar cuando |
|---|---|---|---|---|
| `effect: ^3.22.1` | `prisma` 7.10.1 | GHSA-7589-6fvf-x4pw (alta, ReDoS) | Prisma todavía trae `effect` 3.20.0. | Prisma traiga `effect` >= 3.22.1. |
| `unzipper: ^0.12.5` | `exceljs` 4.4.0 | GHSA-2756-j7rr-9464 (alta, Zip Slip) | `exceljs` lee los .xlsx de la carga masiva con `unzipper`. | `exceljs` traiga `unzipper` >= 0.12.5. |
| `'exceljs>uuid': ^11.1.1` | `exceljs` 4.4.0 | GHSA-w5hq-g745-h8pq (media) | El fallo está en `v3()`/`v5()`/`v6()` con buffer propio; `exceljs` solo usa `v4()`, así que no era explotable, pero la v11 mantiene `require('uuid').v4` y cierra la alerta. | `exceljs` traiga `uuid` >= 11.1.1. |
| `'@nestjs/cli>minimatch': ^11.0.10` | `@nestjs/cli` 12 | GHSA-3924-r96c-gp9w (baja) | `@nestjs/cli` fija `minimatch` 11.0.9 exacta, así que no basta con actualizar el lockfile. Solo se usa al desarrollar y compilar. | `@nestjs/cli` traiga `minimatch` >= 11.0.10. |
| `'archiver-utils>glob': ^14.0.6` | `exceljs` → `archiver` 5 → `archiver-utils` | GHSA-c6wh-w8c3-cv3g (media) | No hay parche para `glob` 7. `archiver-utils` solo llama a `glob.sync()`, que la 14 sigue exportando para `require`; probado con `archiver.glob()` y el writer por streaming de `exceljs`. Se descartó subir `archiver`: la 7 trae `glob` 10 y `minimatch` vulnerables (4 alertas) y la 8 cambió su API a clases y rompe `exceljs` (`Archiver('zip')` da `TypeError`). | `exceljs` publique una versión con `archiver` actualizado. |

`exceljs` 4.4.0 (dic. 2024) es la última versión publicada; si en algún momento se cambia de librería para la plantilla y la carga masiva, se pueden quitar los cuatro overrides que vienen de ella.
