# Sprint 4 — Tableros + release (lunes 4 a sábado 9 de enero de 2027)

**Objetivo del sprint:** cerrar el producto para la sustentación (desde el 10 de enero) y el pitch: tableros del admin y del superadmin con mapa y exportación, refuerzos de seguridad (MFA, acceso contextual, logs, revisión OWASP), backups probados, todo listo para instalarse en los servidores de la Alcaldía, landing pública y una demo ensayada con video de respaldo.

**Code freeze: miércoles 6 de enero a las 11:59 p. m. (hora de Bogotá).** Después del freeze solo entran correcciones de errores, hallazgos de seguridad y documentación. Ninguna funcionalidad nueva.

**Viene de S3:** `GET /indicators/school` y `/indicators/district` validados, `metrics:run` (cron en la Alcaldía; a mano en pruebas), datos demo reproducibles, auditoría consultable, alertas, notificaciones, campañas completas.

**Deja (entrega final):** `main` con el release `v2.0.0`, entorno de pruebas estable para la demo, `deploy/alcaldia/` listo para instalar, runbook, revisión OWASP documentada, backup y restauración probados, demo y pitch.

## Reparto (aprobado por Habith: equilibrado y respetando el rol de cada uno)

| Persona | Trabajo | Historias |
|---|---|---|
| Daniel | MFA del superadmin, runbook y hardening para la Alcaldía | HU-17, HU-66, HU-75 |
| Jorge | Acceso contextual, exportar, logs estructurados, recordatorios, revisión de seguridad | HU-21, HU-57, HU-67, HU-51, HU-64 |
| Habith | Mapa, backups, credenciales v1, demo y pitch, release | HU-56, HU-65, HU-69, HU-68 |
| Oscar | Tablero distrital, responsive y accesibilidad | HU-55, HU-61 |
| José | Tablero del colegio, landing, banner del acceso contextual | HU-54, HU-62, HU-21 (front) |

> HU-21 pasa de Daniel a Jorge para equilibrar. HU-75 queda con Daniel (ya estaba pensada para él).

## Tareas

### T4.1 — HU-54 Tablero del admin del colegio (José) · NEXOEDU-66 · 5 pts

- **Depende de:** `GET /indicators/school` (S3). **Cómo:** `/admin/dashboard` (pasa a ser la página de inicio del admin). Tarjetas (estudiantes, egresados, % datos al día, campañas activas), gráficas con **Recharts**: participación por campaña (barras), avance de Graduados (barra de progreso), semáforo (dona con los tres colores **y** etiquetas de texto), ocupación de egresados (barras). Filtro de periodo (30, 90, 365 días) que cambia la consulta. Estados de carga con `Skeleton` y vacío con `EmptyState`. La prueba de aislamiento del endpoint ya existe desde S3; verificar que sigue verde.

### T4.2 — HU-55 Tablero distrital del superadmin (Oscar) · NEXOEDU-67 · 5 pts

- **Depende de:** `GET /indicators/district` (S3). **Cómo:** `/superadmin/dashboard` (página de inicio del superadmin). Totales del distrito, comparación por colegio (tabla ordenable), por localidad y por barrio (barras), filtros de campaña y periodo, botón "Exportar" (T4.6). Espacio reservado para el mapa (T4.3).

### T4.3 — HU-56 Mapa por localidad y barrio (Habith) · NEXOEDU-68 · 5 pts · Could

- **Cómo:** conseguir el GeoJSON de barrios de Barranquilla de una fuente abierta (datos abiertos de la Alcaldía o IDE); simplificarlo (mapshaper) a menos de 1 MB; guardarlo en `apps/web/public/geo/barranquilla-barrios.geojson` con su fuente y licencia en un `README` al lado; relacionar cada polígono con el `id` de `neighborhoods` (tabla de correspondencia si los nombres no coinciden). Componente `NeighborhoodMap` con **react-leaflet** (cargado aparte con `React.lazy` para no pesar en el resto de la app), colores por el indicador elegido desde `GET /indicators/district`, leyenda y tooltip. Teselas de OpenStreetMap (ya permitidas en la CSP de S1) con la atribución visible abajo a la derecha, como exige su [política de uso](https://operations.osmfoundation.org/policies/tiles/); anotar en `docs/context/DEBT.md` que antes de producción se revisa con la Alcaldía si usa sus propias teselas. **Si el lunes 4 no hay GeoJSON utilizable, se reemplaza por un mapa de calor en tabla por localidad y barrio** (decisión de Habith ese día).

### T4.4 — HU-17 MFA para el superadmin (Daniel) · NEXOEDU-29 · 5 pts · Should

- **Cómo:** `otplib` (TOTP). `POST /auth/mfa/setup` (SA, devuelve `otpauth://` para mostrar QR con `qrcode` en el front, guarda el secreto cifrado con una clave de `MFA_ENCRYPTION_KEY`), `POST /auth/mfa/verify` (activa). Login de un superadmin con MFA: `POST /auth/login` responde `{ mfaRequired: true, mfaToken }` (JWT de 5 min con `aud` propio) y `POST /auth/login/mfa { mfaToken, code }` emite la sesión. Código errado → 401 y cuenta para el throttling y las alertas. Front: pantalla de configuración con QR y paso extra en el login. Documentar la recuperación (otro superadmin o script de soporte que desactiva MFA, auditado). **Va primero del sprint; si el martes 5 no está, se corta y queda documentada como deuda.**

### T4.5 — HU-21 Acceso contextual del superadmin (Jorge back, José front) · NEXOEDU-33 · 3 pts · Should

- **Back:** migración Core `tenant_access_sessions` (`id`, `super_admin_id`, `tenant_id`, `reason`, `expires_at`, `closed_at`, `created_at`). `POST /tenants/:id/contextual-access { reason }` (motivo de 10 a 300 caracteres, duración 30 min) y `DELETE /contextual-access`. El `TenantGuard` acepta `X-Tenant-Id` **solo** si el usuario es SA y tiene una sesión vigente para ese colegio; pone `accessMode=CONTEXTUAL_ACCESS`; cada acción queda auditada con el SA como actor. Solo lectura (el guard rechaza métodos distintos de GET en modo contextual). Pruebas de aislamiento: sin sesión → 403; sesión vencida → 403; admin de colegio mandando `X-Tenant-Id` → ignorado.
- **Front (José):** botón "Ver como colegio" en el detalle del colegio con `Dialog` para el motivo; banner fijo arriba "Estás viendo <colegio> en modo soporte · vence en mm:ss · Salir"; `apiFetch` agrega `X-Tenant-Id` mientras dure.

### T4.6 — HU-57 Exportar indicadores (Jorge) · NEXOEDU-69 · 2 pts

- **Cómo:** `GET /indicators/school.csv` y `/indicators/district.csv` con los mismos filtros que la vista, usando `csvEscape` y BOM UTF-8 para que Excel muestre bien las tildes. `@SensitiveThrottle`. Botón "Exportar CSV" en ambos tableros (lo conecta quien hace cada tablero).

### T4.7 — HU-67 Logs con correlationId (Jorge) · NEXOEDU-79 · 2 pts

- **Cómo:** `nestjs-pino` con salida JSON en producción y legible en local (`LOG_LEVEL`). Cada línea incluye `correlationId`, `tenantId` y `userId` desde `RequestContext`. Redacción de datos personales: `req.headers.authorization`, `cookie`, `password`, `token`, `email`, `documentNumber`, `guardian*` → `[REDACTED]`. Cambiar los `console.log` que queden por el logger. Prueba: un login con contraseña no deja la contraseña ni el correo en el log.

### T4.8 — HU-51 Recordatorios automáticos (Jorge) · NEXOEDU-63 · 3 pts · Could

- **Cómo:** `scripts/run-reminders.ts` + cron en la API (`REMINDERS_CRON`). En pruebas se corre a mano con el script, igual que las métricas. Por colegio: estudiantes con campañas pendientes o semáforo rojo → un solo correo `CAMPAIGN_REMINDER` por estudiante a la semana, respetando el límite diario de correo. **Se corta primero si hay atraso.**

### T4.9 — HU-61 Responsive y accesibilidad básica (Oscar) · NEXOEDU-73 · 3 pts

- **Cómo:** recorrer **todas** las pantallas en 360 px, 768 px y escritorio; arreglar desbordes (tablas con scroll horizontal, menú móvil). Contraste AA con la herramienta del navegador; foco visible; navegación con teclado en formularios, `Dialog` y menú; `aria-label` en botones de solo ícono; `lang="es"`. Lista de pantallas revisadas en `docs/accessibility.md`. Se hace martes y miércoles para que las correcciones entren antes del freeze.

### T4.10 — HU-62 Landing pública (José) · NEXOEDU-74 · 2 pts

- **Cómo:** `src/pages/public/LandingPage.tsx` (ruta `/`, reemplaza la página de estado del esqueleto): qué es NexoEdu, para quién (colegios, estudiantes y egresados, Alcaldía), tres beneficios, botón "Ingresar", logos (Alcaldía, Riwi) en el pie con la franja tricolor. Estática, sin datos.

### T4.11 — HU-64 Revisión de seguridad OWASP (Jorge, con Habith) · NEXOEDU-76 · 3 pts

- **Jueves 7 y viernes 8 (después del freeze).** `docs/security/owasp-review.md`: tabla A01–A10 de OWASP Top 10:2025 con cada criterio de seguridad cargado en las historias (HU-02, 10, 11, 12, 13, 15, 16, 22, 25, 37, 48, 49, 53, 57, 64, 65, 66, 71–75), cómo se verificó en pruebas (comando, captura o prueba automática) y resultado. `pnpm audit --audit-level high` limpio, CodeQL sin altos, búsqueda de secretos en el historial (`gitleaks` o el escaneo de GitHub), revisión de que no haya `dangerouslySetInnerHTML` ni `innerHTML` (el XSS de la v1). Checklist de HU-75 marcado como hecho o "pendiente de la Alcaldía". Los hallazgos se corrigen como `fix/` antes del sábado.

### T4.12 — HU-65 Backup y restauración probados (Habith) · NEXOEDU-77 · 2 pts

- **Cómo:** `deploy/scripts/backup.sh`: `pg_dump --format=custom` de toda la base (todos los schemas) con el rol `nexoedu_backup`, cifrado con `age` (clave pública en variable de entorno), nombre con fecha, copia fuera del servidor (carpeta configurable). `deploy/scripts/restore.sh`: descifra y `pg_restore` en una base limpia. Prueba real: respaldar pruebas (Supabase), restaurar en un Postgres de Docker local, levantar la API contra esa base y entrar con un usuario demo. Documentar en `docs/backup.md`.

### T4.13 — HU-66 Runbook de despliegue para la Alcaldía (Daniel) · NEXOEDU-78 · 3 pts

- **Cómo:** `docs/runbook-alcaldia.md` paso a paso para un servidor Linux limpio con Docker: requisitos, crear usuario de servicio, clonar o copiar `deploy/alcaldia/`, crear `.env` desde `.env.example` (permisos 600, secretos nuevos, distintos de pruebas), crear roles de BD (`roles.sql`), `docker compose run --rm migrate` (core → seed → tenants), `docker compose up -d`, verificación (`/health`, login, crear colegio), backups (cron con `backup.sh`), actualización a una nueva versión, reversa, rotación de secretos, logs y alertas. **Ensayo en una máquina limpia** (VM local o un servidor de prueba) el viernes 8; anotar tiempos y problemas.

### T4.14 — HU-75 Hardening para los servidores de la Alcaldía (Daniel) · NEXOEDU-314 · 5 pts

- **Cómo:** `deploy/alcaldia/`:
  - `docker-compose.prod.yml`: `proxy` (Nginx), `web`, `api`, `migrate` (perfil de una sola vez), `db` (Postgres 17, sin puerto publicado), `redis` (sin puerto publicado, con contraseña). Imágenes con versión fija, `read_only: true` donde se pueda (el contenedor `web` usa nginx-unprivileged, que escribe la configuración con `envsubst` al arrancar: darle `tmpfs` en `/tmp` y `/etc/nginx/conf.d`), `no-new-privileges`, `cap_drop: [ALL]`, usuario no root, límites de memoria, `restart: unless-stopped`, red interna para `db` y `redis`.
  - `nginx/nexoedu.conf`: solo HTTPS (TLS 1.2+), redirección 80 → 443, HSTS, cabeceras de seguridad, `client_max_body_size` igual a `IMPORT_MAX_FILE_MB`, `/` → `web:3000`, `/api/` → `web:3000` (el nginx de la imagen web lo manda a la API, igual que `vercel.json` en pruebas; así la cookie y la CSP no cambian). Certificados de la Alcaldía o Let's Encrypt (documentar ambos).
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

## Calendario

| Día | Habith | Jorge | Oscar | José | Daniel |
|---|---|---|---|---|---|
| Lun 4 | GeoJSON (decide mapa o tabla) · HU-69 | HU-21 back · HU-67 | HU-55 | HU-54 | HU-17 |
| Mar 5 | HU-56 | HU-21 (PR) · HU-57 | HU-55 · HU-61 | HU-54 (PR) · banner contextual | HU-17 (PR) · HU-75 |
| Mié 6 **freeze** | HU-56 (PR) · HU-65 | HU-57 (PR) · HU-67 (PR) · HU-51 | HU-55 (PR) · HU-61 (PR) | HU-62 (PR) | HU-75 |
| Jue 7 | Ensayo 1 · HU-65 (PR) | HU-64 | Correcciones de la revisión | Correcciones | HU-75 (PR) · HU-66 |
| Vie 8 | Ensayo 2 · video | HU-64 (PR) · fixes | Correcciones | Correcciones | Ensayo del runbook (PR) |
| Sáb 9 | Release `v2.0.0` · pitch | Verificación final | Verificación final | Verificación final | Verificación final |

## Orden de corte si hay atraso (de primero a último)

HU-51 → HU-56 (queda la tabla) → HU-17 (queda como deuda documentada) → HU-21 → HU-62 (landing mínima). **Nunca se cortan:** HU-54, HU-55, HU-64, HU-65, HU-66, HU-68, HU-75 (al menos su documentación y `deploy/alcaldia/`).

## Criterio de salida (entrega final)

- [ ] `main` con `v2.0.0`; CI y e2e en verde; Trivy sin críticas; `pnpm audit` limpio en `high`.
- [ ] Tableros del admin y del superadmin con datos demo, exportación CSV y (mapa o tabla por barrio).
- [ ] `docs/security/owasp-review.md`, `docs/runbook-alcaldia.md`, `docs/backup.md`, `docs/demo-script.md`, ADR 0010.
- [ ] `deploy/alcaldia/` probado en una máquina limpia.
- [ ] Backup restaurado con éxito.
- [ ] Demo ensayada dos veces y video de respaldo.
- [ ] Credenciales de la v1 revocadas.
