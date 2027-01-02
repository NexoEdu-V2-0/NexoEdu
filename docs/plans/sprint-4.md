# Sprint 4 — Tableros + release (lunes 4 a sábado 9 de enero de 2027)

**Objetivo del sprint:** cerrar el producto para la sustentación (desde el 10 de enero) y el pitch: tableros del admin y del superadmin con mapa y exportación, refuerzos de seguridad (MFA, acceso contextual, logs, revisión OWASP), backups probados, todo listo para instalarse en los servidores de la Alcaldía y una demo ensayada con video de respaldo.

**Code freeze: miércoles 6 de enero a las 11:59 p. m. (hora de Bogotá).** Después del freeze solo entran correcciones de errores, hallazgos de seguridad y documentación. Ninguna funcionalidad nueva.

**Viene de S3:** `GET /indicators/school` y `/indicators/district` validados, `metrics:run` (cron en la Alcaldía; a mano en pruebas), datos demo reproducibles, auditoría consultable, alertas, notificaciones, campañas completas.

**Deja (entrega final):** `main` con el release `v2.0.0`, entorno de pruebas estable para la demo, `deploy/alcaldia/` listo para instalar, runbook, revisión OWASP documentada, backup y restauración probados, demo y pitch.

## Reparto (una HU, un dueño; aprobado por Habith el 12 dic)

Cada historia y todas sus subtareas son de una sola persona. Las HU mixtas se parten: la HU de back conserva su clave de Jira y la pantalla pasa a una HU hermana con sufijo F (HU-17 y HU-17F). La primera subtarea de cada HU de back es publicar el contrato (tipos en `@nexoedu/shared` y fila en `contratos.md`), mergeado el primer día del sprint; la HU F arranca contra ese contrato con datos simulados.

| Persona | Trabajo | Historias |
|---|---|---|
| Daniel | Runbook y hardening para la Alcaldía | HU-66, HU-75 |
| Jorge | Acceso contextual (back), MFA del superadmin (back, desde el 14 dic), logs estructurados | HU-21, HU-17, HU-67 |
| Habith | Backups, credenciales v1, demo y pitch, release `v2.0.0`, logo del colegio | HU-65, HU-69, HU-68, HU-26, release |
| Oscar | Endpoints CSV de exportación y recordatorios (desde el 14 dic); validación de las cifras de los tableros con los datos demo; revisión de seguridad (desde el 30 dic, era de Jorge) | HU-57, HU-51, HU-64 |
| José | **Todo el frontend del sprint** (desde el 14 dic): tablero del colegio y tablero distrital (cada uno con su botón de exportar), mapa, banner del modo soporte, pantallas de MFA (QR y código), responsive y accesibilidad | HU-54, HU-55, HU-56, HU-21F, HU-17F, HU-61 |

> **Reparto S2-S4 del 14 dic (Habith):** todo el frontend es de José, incluidos HU-55, HU-56 (mapa) y HU-17F, que eran de Oscar. Habith aceptó la carga de José (21 puntos). HU-17 (back del MFA) pasa de Daniel a Jorge, que lleva la seguridad, y para no cargar a Jorge, HU-57 (solo endpoints CSV) y HU-51 (recordatorios) pasan a Oscar. Daniel se queda con la cadena HU-75 → HU-66 (despliegue en la Alcaldía). Los botones de exportar van dentro de HU-54 y HU-55. **Lunes 4:** Jorge publica `LoginResponse` con `mfaRequired` y José consigue el GeoJSON. Los puntos de entrega están en [Traspasos](#traspasos-quién-entrega-qué-y-desde-dónde-arranca-el-siguiente).

## Tareas

### T4.1 — HU-54 Tablero del admin del colegio (José) · NEXOEDU-66 · 5 pts

- **Depende de:** `GET /indicators/school` (S3). **Cómo:** `/admin/dashboard` (pasa a ser la página de inicio del admin). Tarjetas (estudiantes, egresados, % datos al día, campañas activas), gráficas con **Recharts**: participación por campaña (barras), avance de Graduados (barra de progreso), semáforo (dona con los tres colores **y** etiquetas de texto), ocupación de egresados (barras). Filtro de periodo (30, 90, 365 días) que cambia la consulta. Botón "Exportar CSV" que llama a los endpoints de T4.6 (no hay subtarea aparte de endpoint: `GET /indicators/school` ya existe desde S3). Estados de carga con `Skeleton` y vacío con `EmptyState`. La prueba de aislamiento del endpoint ya existe desde S3; verificar que sigue verde.

### T4.2 — HU-55 Tablero distrital del superadmin (José; era de Oscar) · NEXOEDU-67 · 5 pts

- **Depende de:** `GET /indicators/district` (S3). **Cómo:** `/superadmin/dashboard` (página de inicio del superadmin). Totales del distrito, comparación por colegio (tabla ordenable), por localidad y por barrio (barras), filtros de campaña y periodo, botón "Exportar CSV" que llama a los endpoints de T4.6 (no hay subtarea aparte de endpoint: `GET /indicators/district` ya existe desde S3). Espacio reservado para el mapa (T4.3, también de Oscar).

### T4.3 — HU-56 Mapa por localidad y barrio (José; era de Oscar) · NEXOEDU-68 · 5 pts · Could

- **Cómo:** conseguir el GeoJSON de barrios de Barranquilla de una fuente abierta (datos abiertos de la Alcaldía o IDE); simplificarlo (mapshaper) a menos de 1 MB; guardarlo en `apps/web/public/geo/barranquilla-barrios.geojson` con su fuente y licencia en un `README` al lado; relacionar cada polígono con el `id` de `neighborhoods` (tabla de correspondencia si los nombres no coinciden). Componente `NeighborhoodMap` con **react-leaflet** (cargado aparte con `React.lazy` para no pesar en el resto de la app), colores por el indicador elegido desde `GET /indicators/district`, leyenda y tooltip. Teselas de OpenStreetMap (ya permitidas en la CSP de S1) con la atribución visible abajo a la derecha, como exige su [política de uso](https://operations.osmfoundation.org/policies/tiles/); anotar en `docs/context/DEBT.md` que antes de producción se revisa con la Alcaldía si usa sus propias teselas. **Si el lunes 4 no hay GeoJSON utilizable, se reemplaza por un mapa de calor en tabla por localidad y barrio** (decisión de Oscar ese día).

### T4.4 — HU-17 MFA para el superadmin (back) (Jorge; era de Daniel) · NEXOEDU-29 · 3 pts · Should

- **Primera subtarea, publicar el contrato (lun 4):** `LoginResponse` con `mfaRequired` (y `mfaToken`) en `@nexoedu/shared/auth.ts`, con su fila en `contratos.md §6.2`. Mergeado el lunes; HU-17F arranca contra eso.
- **Arranca desde** el módulo auth de Daniel (S1-S3), sin cambiar el login de los demás roles ni el refresh; si toca `AuthService.login`, Daniel revisa el PR.
- **Cómo (Jorge):** `otplib` (TOTP). `POST /auth/mfa/setup` (SA, devuelve `otpauth://` para mostrar el QR en el front, guarda el secreto cifrado con una clave de `MFA_ENCRYPTION_KEY`), `POST /auth/mfa/verify` (activa). Login de un superadmin con MFA: `POST /auth/login` responde `{ mfaRequired: true, mfaToken }` (JWT de 5 min con `aud` propio) y `POST /auth/login/mfa { mfaToken, code }` emite la sesión. Código errado → 401 y cuenta para el throttling y las alertas. Documentar la recuperación (otro superadmin o script de soporte que desactiva MFA, auditado). **Va primero del sprint; si el martes 5 no está, se corta y queda documentada como deuda.**

### T4.4F — HU-17F Pantallas de MFA: QR y código (José; era de Oscar) · NEXOEDU-360 · 2 pts

- **Depende de:** el contrato de T4.4 (lun 4); antes de que entre el back (martes 5), datos simulados con `// TODO(T4.4)`.
- **Front (José):** pantalla de configuración con el QR (paquete `qrcode`) y paso extra en el login para el código.

### T4.5 — HU-21 Acceso contextual del superadmin (back) (Jorge) · NEXOEDU-33 · 2 pts · Should

- **Primera subtarea, publicar el contrato (lun 4):** tipos de la sesión de acceso contextual en `@nexoedu/shared/tenants.ts`, con las filas de `POST /tenants/:id/contextual-access` y `DELETE /contextual-access` en `contratos.md §6.2`. Mergeado el lunes; HU-21F arranca contra eso.
- **Back (Jorge):** migración Core `tenant_access_sessions` (`id`, `super_admin_id`, `tenant_id`, `reason`, `expires_at`, `closed_at`, `created_at`). `POST /tenants/:id/contextual-access { reason }` (motivo de 10 a 300 caracteres, duración 30 min) y `DELETE /contextual-access`. El `TenantGuard` acepta `X-Tenant-Id` **solo** si el usuario es SA y tiene una sesión vigente para ese colegio; pone `accessMode=CONTEXTUAL_ACCESS`; cada acción queda auditada con el SA como actor. Solo lectura (el guard rechaza métodos distintos de GET en modo contextual). Pruebas de aislamiento: sin sesión → 403; sesión vencida → 403; admin de colegio mandando `X-Tenant-Id` → ignorado.

### T4.5F — HU-21F Banner de modo soporte (José) · NEXOEDU-361 · 1 pt

- **Depende de:** T4.5 (Jorge, martes 5); antes, datos simulados con `// TODO(T4.5)`.
- **Front (José):** botón "Ver como colegio" en el detalle del colegio con `Dialog` para el motivo; banner fijo arriba "Estás viendo <colegio> en modo soporte · vence en mm:ss · Salir"; `apiFetch` agrega `X-Tenant-Id` mientras dure.

### T4.6 — HU-57 Exportar indicadores (solo endpoints CSV) (Oscar; era de Jorge) · NEXOEDU-69 · 2 pts

- **Cómo:** `GET /indicators/school.csv` y `/indicators/district.csv` con los mismos filtros que la vista, usando `csvEscape` y BOM UTF-8 para que Excel muestre bien las tildes. `@SensitiveThrottle`. **PR el martes 5**, para que los tableros lo usen. Esta HU no incluye los botones: el de "Exportar CSV" va dentro de HU-54 (José) y de HU-55 (Oscar).

### T4.7 — HU-67 Logs con correlationId (Jorge) · NEXOEDU-79 · 2 pts

- **Cómo:** `nestjs-pino` con salida JSON en producción y legible en local (`LOG_LEVEL`). Cada línea incluye `correlationId`, `tenantId` y `userId` desde `RequestContext`. Redacción de datos personales: `req.headers.authorization`, `cookie`, `password`, `token`, `email`, `documentNumber`, `guardian*` → `[REDACTED]`. Cambiar los `console.log` que queden por el logger. Prueba: un login con contraseña no deja la contraseña ni el correo en el log.

### T4.8 — HU-51 Recordatorios automáticos (Oscar; era de Jorge) · NEXOEDU-63 · 3 pts · Could

- **Cómo:** `scripts/run-reminders.ts` + cron en la API (`REMINDERS_CRON`). En pruebas se corre a mano con el script, igual que las métricas. Por colegio: estudiantes con campañas pendientes o semáforo rojo → un solo correo `CAMPAIGN_REMINDER` por estudiante a la semana, respetando el límite diario de correo. **Se corta primero si hay atraso.**

### T4.9 — HU-61 Responsive y accesibilidad básica (José) · NEXOEDU-73 · 3 pts

- **Cómo:** recorrer **todas** las pantallas en 360 px, 768 px y escritorio; arreglar desbordes (tablas con scroll horizontal, menú móvil). Contraste AA con la herramienta del navegador; foco visible; navegación con teclado en formularios, `Dialog` y menú; `aria-label` en botones de solo ícono; `lang="es"`. Lista de pantallas revisadas en `docs/accessibility.md`. Se hace martes y miércoles para que las correcciones entren antes del freeze. Lo menor lo corrige José; lo que cambie una pantalla de Oscar va como bug a nombre de Oscar.

### T4.10 — Descartada (era HU-62 Landing pública · NEXOEDU-74)

- **No se construye.** Habith descartó la landing pública el 10 dic; la historia y su subtarea se eliminaron de Jira. La ruta `/` solo redirige (sin sesión a `/login`, con sesión al inicio del rol) y eso ya lo deja T1.11 en S1 (`contratos.md §5`). No crees `LandingPage.tsx`. El número T4.10 queda libre para no mover los demás.

### T4.11 — HU-64 Revisión de seguridad OWASP (Oscar, con Habith; era de Jorge) · NEXOEDU-76 · 3 pts

- **Jueves 7 y viernes 8 (después del freeze).** `docs/security/owasp-review.md`: tabla A01–A10 de OWASP Top 10:2025 con cada criterio de seguridad cargado en las historias (HU-02, 10, 11, 12, 13, 15, 16, 22, 25, 37, 48, 49, 53, 57, 64, 65, 66, 71–75), cómo se verificó en pruebas (comando, captura o prueba automática) y resultado. `pnpm audit --audit-level high` limpio, CodeQL sin altos, búsqueda de secretos en el historial (`gitleaks` o el escaneo de GitHub), revisión de que no haya `dangerouslySetInnerHTML` ni `innerHTML` (el XSS de la v1). Checklist de HU-75 marcado como hecho o "pendiente de la Alcaldía". Los hallazgos se corrigen como `fix/` antes del sábado.

### T4.12 — HU-65 Backup y restauración probados (Habith) · NEXOEDU-77 · 2 pts

- **Cómo:** `deploy/scripts/backup.sh`: `pg_dump --format=custom` de toda la base (todos los schemas) con el rol `nexoedu_backup`, cifrado con `age` (clave pública en variable de entorno), nombre con fecha, copia fuera del servidor (carpeta configurable). `deploy/scripts/restore.sh`: descifra y `pg_restore` en una base limpia. Prueba real: respaldar pruebas (Supabase), restaurar en un Postgres de Docker local, levantar la API contra esa base y entrar con un usuario demo. Documentar en `docs/backup.md`.

### T4.13 — HU-66 Runbook de despliegue para la Alcaldía (Daniel) · NEXOEDU-78 · 3 pts

- **Cómo:** `docs/runbook-alcaldia.md` paso a paso para un servidor Linux limpio con Docker: requisitos, crear usuario de servicio, clonar el repositorio completo y entrar en `deploy/alcaldia/`, crear `.env` desde `.env.example` (permisos 600, secretos nuevos, distintos de pruebas), `docker compose --profile deploy build`, `docker compose run --rm migrate` (core → seed → tenants), `docker compose run --rm roles` (`roles.sql`), `docker compose up -d`, verificación (`/health`, login, crear colegio), backups (cron con `backup.sh`), actualización a una nueva versión, reversa, rotación de secretos, logs y alertas. **Ensayo en una máquina limpia** (VM local o un servidor de prueba) el viernes 8; anotar tiempos y problemas.

### T4.14 — HU-75 Hardening para los servidores de la Alcaldía (Daniel) · NEXOEDU-314 · 5 pts

- **Cómo:** `deploy/alcaldia/`:
  - `docker-compose.prod.yml`: `proxy` (Nginx), `web`, `api`, `migrate` (perfil de una sola vez), `roles` (después de migrar), `db` (Postgres 17, sin puerto publicado), `redis` (sin puerto publicado, con contraseña). Imágenes con versión fija, `read_only: true` donde se pueda (el contenedor `web` usa nginx oficial sin root, que escribe la configuración con `envsubst` al arrancar: darle `tmpfs` en `/tmp`, `/var/cache/nginx` y `/etc/nginx/conf.d`), `no-new-privileges`, `cap_drop: [ALL]`, usuario no root, límites de memoria, `restart: unless-stopped`, red interna para `db` y `redis`.
  - `nginx/nexoedu.conf`: solo HTTPS (TLS 1.2+), redirección 80 → 443, HSTS, cabeceras de seguridad, `client_max_body_size` de 6 MB para archivos de 5 MB (`IMPORT_MAX_FILE_MB`) más el formulario (ADR 0010), `/` → `web:3000`, `/api/` → `web:3000` (el nginx de la imagen web lo manda a la API, igual que `vercel.json` en pruebas; así la cookie y la CSP no cambian). Certificados de la Alcaldía o Let's Encrypt (documentar ambos).
  - `.env.example` de producción con todas las variables de `contratos.md §9`, `SWAGGER_ENABLED=false`, y la API se niega a arrancar con secretos de ejemplo o de pruebas (validación en `env.ts`).
  - Postgres: `scram-sha-256`, roles de HU-73, TLS si la BD queda en otro servidor.
  - CI: job con **Trivy** que escanea las imágenes de `api` y `web` y falla con vulnerabilidades críticas.
  - Firewall y SSH (solo 443/80 abiertos, SSH por llave desde IPs de administración), parches mensuales y retención de logs: documentados en el runbook como pasos para el equipo de la Alcaldía.
  - ADR 0010 con las decisiones y las preguntas abiertas (Docker aceptado, quién administra, retención, correo de alertas).

### T4.15 — HU-69 Revocar credenciales expuestas de la v1 (Habith) · NEXOEDU-81 · 1 pt

- Cambiar las contraseñas de las cuentas que aparecen en el repo público de la v1, confirmar que las viejas ya no entran, y anotar qué archivos de la v1 aún las contienen (para decidir si se archiva el repo).

### T4.16 — HU-68 Demo y pitch (Habith, con todo el equipo) · NEXOEDU-80 · 5 pts

- **Cómo:** guion de demo (`docs/demo-script.md`) de 10 minutos que recorre los tres roles y los dos colegios: superadmin crea colegio → admin carga estudiantes con la plantilla → estudiante activa, consiente, actualiza en Graduados → admin ve tablero → superadmin ve tablero distrital y mapa. `db:seed:demo` la noche anterior; despertar Render antes de empezar. Dos ensayos completos (jueves 7 y viernes 8) cronometrados. Video de respaldo grabado el viernes 8. Presentación comercial (problema, solución, diferenciadores: aislamiento por colegio, Ley 1581, indicadores distritales, despliegue en servidores propios; hoja de ruta: Excel "enredados" con mapeo de columnas, más roles).

### T4.17 — Release `v2.0.0` (Habith)

- Sábado 9: PR `chore(release): v2.0.0` de `develop` a `main`, etiqueta `v2.0.0`, notas del release con lo entregado por sprint, `CHANGELOG.md`. Verificar que el despliegue de pruebas apunta a la versión final para la demo.

### T4.18 — HU-26 Logo del colegio (Habith; era de Oscar) · NEXOEDU-38 · 3 pts · Could

- **Pedida por Habith el 22 dic:** sale del backlog y entra al sprint, completa (back y pantalla) con un solo dueño.
- **Cómo:** columna `tenants.logo_key`; `GET /school/logo` y `PUT /school/logo` (contratos §6.2) sobre el `StorageService` de HU-76; el admin lo sube en `/admin/school-logo` y se ve en el menú del colegio. Sin logo, el menú queda con el ícono genérico. No incluye quitar el logo, solo cambiarlo.

### T4.19 — Mis trámites: traslado y retiro (Habith; revisa José) · sin historia en Jira todavía

- **Pedida por Habith el 27 dic.** Excepción al reparto: el front no lo hace José, pero sigue su estilo y **José lo revisa y lo audita**. **Cómo:** ADR 0017, `contratos.md §3.2.1` y §6.2, y `guia-frontend.md` 5.8.
- **Qué revisa José:** `/student/requests`, `/admin/exit-requests` y el botón "Retirar" de la ficha, en 360 px y en escritorio: estilo, textos, estados de carga, vacío y error, y uso con teclado. También que `/consent` siga igual, porque sus campos del acudiente pasaron a un componente compartido (`GuardianFields`).

## Calendario

Cada back entra antes o el mismo día que su pantalla. El botón de exportar va dentro de los tableros, así que los CSV de HU-57 suben al martes 5.

| Día | Habith | Jorge | Oscar | José | Daniel |
|---|---|---|---|---|---|
| Lun 4 | HU-69 · HU-65 | HU-21 back · HU-17 back · contratos de HU-21 y de HU-17 (`LoginResponse` con `mfaRequired`) (PR) · HU-67 | Fila de los CSV en contratos (PR) · HU-57 · HU-51 | GeoJSON (decide mapa o tabla) · HU-54 · HU-55 | HU-75 |
| Mar 5 | HU-65 · guion de HU-68 | HU-21 back (PR) · HU-17 back (PR) | HU-57 CSV (PR) · HU-51 | HU-54 (PR) · HU-55 · HU-21F · HU-17F | HU-75 |
| Mié 6 **freeze** | HU-65 | HU-67 (PR) | HU-51 (PR) | HU-55, HU-21F y HU-17F (PR) · HU-61 (PR) · HU-56 (PR si llega) | HU-75 |
| Jue 7 | Ensayo 1 · HU-65 (PR) | HU-64 | Valida las cifras de los tableros con los datos demo | Correcciones | HU-75 (PR) · HU-66 |
| Vie 8 | Ensayo 2 · video | HU-64 (PR) · fixes | Correcciones | Correcciones | Ensayo del runbook (PR) |
| Sáb 9 | Release `v2.0.0` · pitch | Verificación final | Verificación final | Verificación final | Verificación final |

Si el lunes 4 el GeoJSON no está listo, HU-56 queda como tabla (primer corte del plan). José llega al freeze con seis PR: puede adelantar HU-54 y HU-55 desde el lunes 28 (S3) con datos simulados contra `SchoolIndicators` y `DistrictIndicators`, si ya cerró lo de S3.

Orden de merge: **T4.15 → T4.6 → T4.5 → T4.4 → T4.1 → T4.7 → T4.8 → T4.5F → T4.9 → T4.4F → T4.2 → T4.3 → T4.14 → T4.12 → T4.13 → T4.11 → T4.17.**

## HU que tocan código de otros

Cada HU tiene un solo dueño, pero estas tocan código o pantallas de otros. Se maneja así:

| HU | Dueño | Por qué no es de una sola persona | Cómo se maneja |
|---|---|---|---|
| HU-64 Revisión de seguridad | Oscar (era de Jorge) | Los hallazgos caen en código de todos | Oscar revisa y abre un bug por hallazgo a nombre del dueño de la HU afectada. |
| HU-61 Responsive y accesibilidad | José | Recorre pantallas que hicieron Oscar en S1 y otros antes del 14 dic | Desde el 14 dic todo el frontend es de José: corrige él; lo que no alcance antes del freeze queda como bug para después. |
| HU-17 MFA | Jorge | El módulo auth es de Daniel | Jorge agrega el paso de MFA sin cambiar el login de los demás roles; Daniel revisa el PR. |
| HU-57 y HU-51 | Oscar | Leen indicadores (Jorge), elegibilidad y seguimiento (Habith) y correo (Jorge) | Solo llaman a los servicios exportados (`contratos.md §7`); no copian consultas. |
| HU-68 Demo y pitch | Habith | Participa todo el equipo | Las subtareas son todas de Habith; los ensayos son reuniones, no subtareas. |
| HU-75 Hardening Alcaldía | Daniel | El proxy y la CSP también tocan la plantilla de nginx de la web | Daniel la hace completa; es configuración, no pantallas. |

## Traspasos: quién entrega qué y desde dónde arranca el siguiente

Esta sección manda cuando una HU arranca sobre el trabajo de otra persona (regla general en `AGENTS.md §3.7`).

1. **HU-53 (Jorge, S3) → HU-54 y HU-55 (José) y HU-57 (Oscar).** Jorge deja `GET /indicators/school` y `/indicators/district` validados y los tipos `SchoolIndicators` y `DistrictIndicators` en shared. José solo pinta esos endpoints. Oscar construye los CSV llamando al mismo servicio de indicadores (no copia consultas ni lee las tablas de métricas por su cuenta) y los mergea el **martes 5**. Desde ese día José conecta el botón "Exportar CSV" de los dos tableros.
2. **Módulo auth (Daniel, S1-S3) → HU-17 (Jorge) → HU-17F (José).** Jorge publica `LoginResponse` con `mfaRequired` y `mfaToken` el **lunes 4**, y el back el **martes 5**. Solo agrega el paso del superadmin: el login de los demás roles y el refresh no cambian. Daniel revisa el PR. José arranca el lunes 4 con datos simulados y `// TODO(T4.4)`. Si el martes 5 HU-17 no está mergeada, se cortan las dos.
3. **HU-42 y HU-47 (Habith, S3), HU-49 (Jorge, S2) → HU-51 (Oscar).** Oscar usa `listEligibleStudentIds`, el seguimiento con `state=missing`, `getFreshnessLight` y `MailService` con `CAMPAIGN_REMINDER` y su límite diario. No toca su código. El cron va con `@nestjs/schedule`, igual que `metrics:run`. `REMINDERS_CRON` se documenta en `.env.example`, `render.yaml` y `contratos.md §9` en el mismo PR.
4. **HU-21 (Jorge) → HU-21F (José).** Es el mismo traspaso de siempre: contrato el lunes 4 y back el martes 5.
5. **HU-75 → HU-66 (Daniel).** La cadena de despliegue sigue completa con Daniel, sin traspasos.

## Orden de corte si hay atraso (de primero a último)

HU-51 → HU-56 (queda la tabla) → HU-17 (queda como deuda documentada) → HU-21. **Nunca se cortan:** HU-54, HU-55, HU-64, HU-65, HU-66, HU-68, HU-75 (al menos su documentación y `deploy/alcaldia/`).

## Criterio de salida (entrega final)

- [ ] `main` con `v2.0.0`; CI y e2e en verde; Trivy sin críticas; `pnpm audit` limpio en `high`.
- [ ] Tableros del admin y del superadmin con datos demo, exportación CSV y (mapa o tabla por barrio).
- [ ] `docs/security/owasp-review.md`, `docs/runbook-alcaldia.md`, `docs/backup.md`, `docs/demo-script.md`, ADR 0010.
- [ ] `deploy/alcaldia/` probado en una máquina limpia.
- [ ] Backup restaurado con éxito.
- [ ] Demo ensayada dos veces y video de respaldo.
- [ ] Credenciales de la v1 revocadas.

## Riesgos

| Riesgo | Acción |
|---|---|
| José llega al freeze con seis PR (HU-54, HU-55, HU-56, HU-21F, HU-17F y HU-61; Habith aceptó la carga el 14 dic). | Adelanta HU-54 y HU-55 con datos simulados desde S3 si puede. Orden: HU-54 y HU-55 (nunca se cortan), HU-21F, HU-17F, HU-61, HU-56. Si el lunes 4 el GeoJSON no está listo, HU-56 queda como tabla. Si Jorge corta HU-17, HU-17F se corta con ella. |
| Oscar suma back desde S2 (HU-24, HU-25, HU-34, HU-35, HU-57 y HU-51). | Son endpoints sobre servicios que ya existen; HU-51 es Could y es la primera que se corta. Jorge revisa el PR de HU-57 y Habith el de HU-51. |
| Los botones de exportar dependen de HU-57 (martes 5). | Oscar mergea los CSV el martes 5; los tableros de José llaman a esos endpoints. |
