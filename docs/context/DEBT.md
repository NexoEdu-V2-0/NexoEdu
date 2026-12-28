# Deuda técnica, riesgos y decisiones abiertas

## Decisiones abiertas (cada una se cierra con un ADR)
1. ~~Estrategia Prisma para schemas dinámicos~~ → ADR 0006 (S0).
2. ~~Qué tablas van en Core y cuáles en tenant~~ → ADR 0005 (S0).
3. ~~Campañas distritales: cómo llegan a varios colegios y cómo se consolidan las respuestas~~ → ADR 0007 (HU-41, S2).
4. ~~Traslado de un estudiante entre colegios, ahora que el documento es único en todo el sistema (ADR 0004)~~ → ADR 0017 (S4).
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
- **Pendiente back de HU-40 (pantalla de carga masiva).** Resuelto el 16 dic, salvo lo de HU-39: el historial ya busca, filtra y ordena, y cada lote trae `uploadedByEmail`, `validatedAt`, `invitationsSent`/`invitationsSentAt` y, con el lote `VALID`, `invitationsForecast` (detalle en `contratos.md §6.2`). `progress` y `POST /imports/:id/retry` llegaron con HU-39.
- **Rebotes de correo (HU-39).** Una invitación `SENT` en `import_invitations` quiere decir que el proveedor (Brevo o el SMTP) la aceptó, no que llegó al buzón. Un correo que rebota (buzón lleno o que no existe) se ve igual que uno entregado. Seguir los rebotes pide un webhook del proveedor (en Brevo, los eventos `hard_bounce`/`soft_bounce`) y guardar el resultado; queda fuera de S3 (decidido por Habith, 21 dic). Mientras tanto, el admin reenvía desde el estudiante si alguien dice que no le llegó.
- **Ritmo de correos por minuto (HU-39).** Solo hay límite diario (`MAIL_DAILY_LIMIT`). Los SMTP institucionales (Microsoft 365, Google Workspace) también limitan por minuto; si en la Alcaldía se pasa de ese límite, la salida es un `MAIL_RATE_PER_MINUTE` con el `limiter` del Worker de BullMQ. Fuera de S3 (Habith, 21 dic).
- **Cargas fallidas que nadie reintenta (HU-39).** Un lote `FAILED` con `failureReason = WORKER_ERROR` conserva el archivo (`file_data`) o sus filas (`import_rows`) para poder reintentarlo. Si el admin no lo reintenta, esos datos de menores quedan guardados sin fecha de borrado (Ley 1581). Falta decidir el plazo; una salida es una tarea programada que los borre pasados unos días y deje el lote sin reintento.
- **Nombre en la tarjeta de la cuenta (HU-30F).** Resuelto el 16 dic: `SessionUser.displayName` llega en login, refresh, activate y `GET /me`. Para el estudiante es su primer nombre y su primer apellido (`toDisplayName`, sin cortar partículas como "De la"), leídos del schema de su colegio con la membresía. **Queda como deuda:** el admin y el superadmin reciben `null` porque `public.users` no guarda nombre. Mostrar el suyo pide una columna `full_name` en `public.users` (migración Core) y pedirlo al crear el admin (HU-22/HU-24); queda para cuando Habith lo priorice.
- Indicadores del distrito (HU-53): los conteos de 1 a 4 salen como `"LT5"`, pero a veces el número se puede deducir restando del total las categorías visibles (por ejemplo, total 120, verde 80, amarillo 37 → rojo 3). Para evitarlo haría falta ocultar también otra celda (supresión complementaria); el contrato no lo pide y Habith decidió dejarlo como deuda (22 dic).
- Aviso de campaña con inicio en otro día (HU-43/HU-50): el aviso `CAMPAIGN_NEW` sale al publicar solo si la campaña empieza ese mismo día o antes (hora de Bogotá). Si se publica para un día posterior, el estudiante no recibe el aviso cuando empieza (la ve en Mis campañas y entra en los recordatorios). Avisarle pide una tarea programada.
- **Fotos del login (HU-15F) · pendiente antes de producción.** El fondo del login usa fotos de `apps/web/public/branding/auth/` en las que aparecen estudiantes menores que se pueden identificar, en un repositorio y una página públicos. Falta la autorización de uso de imagen de sus acudientes, que la Alcaldía debe confirmar (Ley 1581); si no existe, hay que cambiarlas por fotos sin personas identificables y sacar las actuales del repositorio. Se dejan de momento para la presentación (decidido por Habith, 22 dic).
- **Mapa del tablero distrital (HU-56).**
  - Teselas: usa las públicas de OpenStreetMap, que no garantizan el servicio. Antes de producción se revisa con la Alcaldía si las sirve ella o un proveedor.
  - Colegios: el diseño tiene un marcador por colegio y los colegios de cada barrio, pero `SchoolComparisonRow` no trae coordenadas, dirección ni barrio. Falta decidir con Jorge si la API los agrega.
  - Barrios: 20 de los 187 del catálogo no tienen polígono en la fuente o no es claro cuál es (por ejemplo, El Edén y Universal I y II). Salen en la tabla y en el selector, no en el mapa. La correspondencia está en `apps/web/public/geo/README.md`; falta que la Alcaldía confirme los dudosos y que «Altos del Prado» sea «Alto Prado».
- **Campaña distrital en el tablero (HU-55).** El bloque de participación no estaba en el diseño: se hizo siguiendo `docs/indicators/tableros.md`. Falta que Habith lo apruebe.
- **Modo soporte (HU-21F).** El acceso vive solo en memoria: al recargar la página se sale y hay que abrir otro con su motivo. Conservarlo pide un endpoint para consultar el acceso vigente o guardarlo en `sessionStorage`; lo decide Habith. Mientras dura no se muestra la campana, porque sus avisos son del superadmin y no del colegio.

- **Logo del colegio en el alta, la edición y la lista (28 dic, falta el backend).** La web ya tiene el campo en "Registrar colegio" y "Editar datos" y muestra el escudo en la lista, pero se activa solo cuando la API mande `logoUrl`. Qué construir: [`backend-logo-colegio.md`](backend-logo-colegio.md). Mientras tanto, el logo lo sigue subiendo el administrador en `/admin/school-logo`.

## Overrides de dependencias (`pnpm-workspace.yaml`)

Forzamos versiones de algunas dependencias indirectas para cerrar vulnerabilidades conocidas cuando el paquete que las trae no publica su propia corrección. Cada override es deuda: hay que quitarlo cuando el paquete padre se actualice, porque si no puede chocar con la versión que ese paquete espere. Antes de quitar uno, corre `pnpm audit` y `pnpm why -r <paquete>`.

| Override | Lo trae | Alerta | Por qué así | Quitar cuando |
|---|---|---|---|---|
| `effect: ^3.22.1` | `prisma` 7.10.1 | GHSA-7589-6fvf-x4pw (alta, ReDoS) | Prisma todavía trae `effect` 3.20.0. | Prisma traiga `effect` >= 3.22.1. |
| `mysql2: ^3.25.0` | `prisma` 7.10.1 | GHSA-f763-mv98-7rv9 (alta, inyección SQL con `NO_BACKSLASH_ESCAPES`) | Prisma lo trae para su soporte de MySQL; nosotros solo usamos Postgres, así que no era explotable, pero el `pnpm audit` del CI fallaba. | Prisma traiga `mysql2` >= 3.25.0. |
| `unzipper: ^0.12.5` | `exceljs` 4.4.0 | GHSA-2756-j7rr-9464 (alta, Zip Slip) | `exceljs` lee los .xlsx de la carga masiva con `unzipper`. | `exceljs` traiga `unzipper` >= 0.12.5. |
| `'exceljs>uuid': ^11.1.1` | `exceljs` 4.4.0 | GHSA-w5hq-g745-h8pq (media) | El fallo está en `v3()`/`v5()`/`v6()` con buffer propio; `exceljs` solo usa `v4()`, así que no era explotable, pero la v11 mantiene `require('uuid').v4` y cierra la alerta. | `exceljs` traiga `uuid` >= 11.1.1. |
| `'@nestjs/cli>minimatch': ^11.0.10` | `@nestjs/cli` 12 | GHSA-3924-r96c-gp9w (baja) | `@nestjs/cli` fija `minimatch` 11.0.9 exacta, así que no basta con actualizar el lockfile. Solo se usa al desarrollar y compilar. | `@nestjs/cli` traiga `minimatch` >= 11.0.10. |
| `'archiver-utils>glob': ^14.0.6` | `exceljs` → `archiver` 5 → `archiver-utils` | GHSA-c6wh-w8c3-cv3g (media) | No hay parche para `glob` 7. `archiver-utils` solo llama a `glob.sync()`, que la 14 sigue exportando para `require`; probado con `archiver.glob()` y el writer por streaming de `exceljs`. Se descartó subir `archiver`: la 7 trae `glob` 10 y `minimatch` vulnerables (4 alertas) y la 8 cambió su API a clases y rompe `exceljs` (`Archiver('zip')` da `TypeError`). | `exceljs` publique una versión con `archiver` actualizado. |

`exceljs` 4.4.0 (dic. 2024) es la última versión publicada; si en algún momento se cambia de librería para la plantilla y la carga masiva, se pueden quitar los cuatro overrides que vienen de ella.
