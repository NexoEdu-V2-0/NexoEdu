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
- Correos que agotan sus reintentos (HU-49): con Redis, `MailService.send()` termina al encolar, así que quien llama no se entera si Brevo falla después. El worker deja `MAIL_FAILED` en la auditoría y un error en el log, y `MailService.getFailedCount()` dice cuántos hay; se recuperan con el reenvío de invitación (HU-14 para estudiantes, HU-24 para admins). El aviso automático ya llega con HU-74: al pasar `ALERT_MAIL_FAILED_THRESHOLD` fallos definitivos dentro de la ventana, `AlertService` manda un correo a `ALERT_EMAIL_TO` (los fallos de la propia alerta no cuentan, para no hacer un bucle).
- Contenedor `unhealthy` sin reinicio (HU-74): en la Alcaldía el `HEALTHCHECK` sobre `/health` marca la API como unhealthy y queda en `docker ps` y en los logs, y `restart: unless-stopped` la levanta si el proceso muere, pero Docker solo (sin Swarm) no reinicia un contenedor unhealthy que sigue vivo. Opción futura: una imagen como `autoheal` o pasar a Swarm. En Render sí reinicia el servicio su health check.
- Límite diario de correo sin Redis (HU-49): el contador vive en Redis, así que sin `REDIS_URL` los correos salen directo y sin tope. En Render siempre hay Key Value; en la Alcaldía, el contenedor `redis`.
- Remitente de Brevo con Gmail (HU-49): en pruebas el remitente es un Gmail del equipo y algunos correos pueden llegar a spam. Para producción la Alcaldía debe dar un dominio propio y verificarlo en Brevo (o usar su SMTP).
- **Clientes Prisma por colegio con 300+ colegios (bloqueante antes de producción).** `TenantPrismaFactory` (ADR 0006) guarda un cliente por colegio en una caché LRU de `TENANT_CLIENT_CACHE_SIZE` (20) clientes, cada uno con hasta `TENANT_DB_POOL_MAX` (2) conexiones y unos 5 MB. Para pruebas y la demo alcanza, pero la meta es que entren todos los colegios de la ciudad (más de 300) y así no escala:
  - **Memoria:** tener los 300 en caché serían unos 1,5 GB solo en clientes. Render Free tiene 512 MB, y el servidor de la Alcaldía todavía no lo conocemos.
  - **Conexiones:** en el peor caso son 300 × 2 = 600 más las del Core. El pool de `pg` suelta las conexiones que llevan un rato sin uso, así que en la práctica se cuentan las consultas al mismo tiempo y no los clientes guardados, pero un pico de muchos colegios a la vez puede pasar el `max_connections` de Postgres (100 por defecto) o el límite del pooler de Supabase.
  - **Caché que no alcanza:** con más colegios activos que la caché, los clientes entran y salen todo el tiempo (más lento). Además, `evictIfFull` hace `$disconnect` sin esperar, así que si una petición todavía usa el cliente expulsado puede fallar.
  - **Qué hacer antes de producción:** medir con la carga real (colegios activos a la vez, memoria y conexiones); dimensionar `TENANT_CLIENT_CACHE_SIZE` y `TENANT_DB_POOL_MAX` según el servidor de la Alcaldía (posiblemente `max=1` y una caché más grande); cerrar el cliente expulsado solo cuando termine lo que tiene en curso; y poner un pooler (PgBouncer) delante de Postgres. Si con eso no alcanza, cambiar de estrategia es un ADR nuevo que reemplaza al 0006.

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
