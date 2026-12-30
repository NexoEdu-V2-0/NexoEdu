# Revisión de seguridad OWASP Top 10:2025 (HU-64)

- **Historia:** HU-64 · NEXOEDU-76. Responsable: Oscar (la recibió de Jorge el 30 de diciembre de 2026).
- **Fecha de la revisión:** 30 de diciembre de 2026, sobre `develop` en `58e90c3`.
- **Actualización del 30 de diciembre de 2026:** se confirmaron las alertas de CodeQL y se corrigieron H1, H2 y H3 (PR #325 y #326, que se mergean antes que este documento).
- **Alcance:** los criterios de seguridad de HU-02, 10, 11, 12, 13, 15, 16, 22, 25, 37, 49, 53, 57, 64, 65, 66 y 71 a 75 (HU-48 se cerró en Jira el 12 de diciembre y no tiene criterios). Además se revisaron HU-17 (MFA), HU-21 (acceso contextual) y HU-67 (logs) porque cierran riesgos de A01, A07 y A09.
- **Cómo se verificó:** con las pruebas automáticas que corre el CI en cada PR (unitarias y e2e contra PostgreSQL 17 real), leyendo el código y la configuración, y con escaneos (`pnpm audit`, CodeQL, gitleaks y secret scanning de GitHub). La evidencia de cada criterio dice qué archivo de prueba o qué comando lo demuestra.

Evidencia del CI sobre `58e90c3`, todo en verde:

| Job | Enlace |
|---|---|
| Lint, typecheck, test y build | [run 52831341003](https://github.com/NexoEdu-V2-0/NexoEdu/actions/runs/52831341003/job/163541572393) |
| e2e y aislamiento (PostgreSQL 17) | [run 52831341003](https://github.com/NexoEdu-V2-0/NexoEdu/actions/runs/52831341003/job/163541571778) |
| Trivy de las imágenes `api`, `web` y `migrate` | [run 52831341003](https://github.com/NexoEdu-V2-0/NexoEdu/actions/runs/52831341003) |
| CodeQL (`security-extended`) | [run 52831340838](https://github.com/NexoEdu-V2-0/NexoEdu/actions/runs/52831340838/job/163541571239) |

## 1. Resumen por categoría

| Categoría (2025) | Qué la cubre en NexoEdu | Resultado |
|---|---|---|
| A01 Control de acceso roto | Todo endpoint es privado salvo `@Public()` (10 rutas: login, activación, recuperación, salud, catálogos y archivos firmados). Roles con `RolesGuard`, colegio solo desde la membresía (`TenantGuard`), 404 en vez de 403 entre estudiantes y entre colegios, acceso contextual del superadmin de solo lectura y auditado. Suite `isolation.e2e-spec.ts` con 64 casos. | Cumple |
| A02 Configuración insegura | `helmet`, CORS con orígenes exactos, Swagger apagado o con clave en producción, CSP con `frame-ancestors 'none'`, `base-uri`, `form-action` y `object-src`, la API no arranca con secretos de ejemplo, `COOKIE_SECURE` obligatorio en producción, nginx de la Alcaldía con TLS 1.2+ y HSTS. | Cumple (H3 corregido) |
| A03 Cadena de suministro | `pnpm audit --audit-level high` en CI, dependency review que bloquea `high`, CodeQL, `minimumReleaseAge: 4320` (3 días), imágenes con versión fija, Trivy que falla con `CRITICAL`, Dependabot activo. | Cumple (ver §3) |
| A04 Fallas criptográficas | Argon2id para contraseñas, tokens de 32 bytes con `crypto.randomBytes` y solo su SHA-256 en la base, secreto JWT de 32 caracteres o más, secreto MFA cifrado con AES-256-GCM, URLs de archivos firmadas con HMAC. | Cumple |
| A05 Inyección | Prisma en todo; SQL crudo solo con `$queryRaw` etiquetado. No hay `$queryRawUnsafe` ni `$executeRawUnsafe`. El único `Prisma.raw` es `tenantSql()`, que valida `^tenant_[0-9a-f]{12}$` antes. Correos con `escapeHtml`. Exportaciones con `buildXlsxSheet` (texto como texto, nunca fórmula). | Cumple |
| A06 Diseño inseguro | Modelo de amenazas (`docs/security/threat-model.md`), carga masiva todo o nada, una membresía activa, documento único, límites de filas y tamaño antes de leer el archivo. | Cumple |
| A07 Fallas de autenticación | JWT corto (900 s) con algoritmo, emisor y audiencia fijos; refresh rotatorio con detección de reuso; login con mensaje genérico y límite de 5 por minuto por IP y correo; MFA TOTP del superadmin; contraseña de 10 caracteres o más y fuera de la lista de comunes. | Cumple |
| A08 Integridad de software y datos | Auditoría y consentimientos de solo agregar (la base rechaza `UPDATE`, `DELETE` y `TRUNCATE`), migraciones tenant envueltas en `DO` y probadas antes (ADR 0015), cookie `SameSite=Strict`. | Cumple |
| A09 Fallas de registro y alertas | Logs JSON con `correlationId`, sin contraseñas, correos, tokens ni búsquedas (`logs.e2e-spec.ts`); auditoría de acciones sensibles y de accesos denegados; alertas por correo al pasar umbrales (HU-74). | Cumple (H2 corregido) |
| A10 Manejo indebido de condiciones excepcionales | Filtro global que responde `ApiErrorBody` sin stack ni nombres de tablas; errores de Prisma mapeados a 4xx genéricos; los guards fallan cerrado; `/health` sin detalles de conexión. | Cumple |

## 2. Criterios de seguridad por historia

Leyenda: ✅ verificado · ⚠️ verificado con observación · ⏳ pendiente de la Alcaldía o de otra historia.

### HU-02 Esqueleto y despliegue de pruebas (Daniel)

| Criterio | Cómo se verificó | Resultado |
|---|---|---|
| 2. Con `SWAGGER_ENABLED=false` no se expone Swagger | `src/config/env.ts` y su prueba `env.spec.ts`; `main.ts` solo llama `setupSwagger` si está encendido. | ✅ |
| 3. URLs y secretos solo por variables de entorno, nada exclusivo de Supabase o Vercel | Solo `src/config/env.ts` lee `process.env` en la API. El único uso de Vercel es el rewrite de `vercel.json`, que también existe como nginx en Docker. | ✅ |
| 4. `/docs` sin credenciales no muestra Swagger | `swagger.ts` pone `basicAuth` si hay `SWAGGER_USER` y `SWAGGER_PASSWORD`; en producción, encendido sin clave se apaga solo (`env.ts`). | ✅ |

### HU-10 Login con JWT y refresh rotatorio (Daniel)

| Criterio | Cómo se verificó | Resultado |
|---|---|---|
| 1. Access de 15 min y refresh en cookie httpOnly | `JWT_ACCESS_TTL_SECONDS` por defecto 900; `auth.e2e-spec.ts` "devuelve un JWT, una cookie segura y la identidad". | ✅ |
| 2. El refresh rota y el viejo deja de servir | `auth.e2e-spec.ts` "enlaza el reemplazo y revoca todas las familias al reusar el token viejo". | ✅ |
| 3. Tras logout el refresh viejo se rechaza | `auth.e2e-spec.ts` "cierra solo la familia autenticada y borra su cookie". | ✅ |
| 4. Contraseñas con Argon2id | `src/core/auth/password-hasher.ts` usa `argon2id`. | ✅ |
| 5. Error genérico sin revelar si el correo existe | `auth.e2e-spec.ts` "responde igual cuando falla la contraseña, falta la cuenta o está inactiva". | ✅ |
| 6. Tokens de 32 bytes y solo su SHA-256 | `token.service.ts` y `one-time-token.service.ts` (`randomBytes(32)` + `sha256`); `password.e2e-spec.ts` "guarda solo el hash". | ✅ |
| 7. JWT con algoritmo, emisor o audiencia distintos se rechaza; secreto de 32+ caracteres | `auth.e2e-spec.ts` "rechaza JWT con audiencia, emisor, algoritmo o vencimiento incorrectos"; `env.ts` no arranca con menos de 32. | ✅ |
| 8. Reuso de un refresh revocado cierra todas las sesiones | `auth.e2e-spec.ts` "permite una sola rotación simultánea y revoca la familia por reuso". | ✅ |
| 9. Cookie httpOnly, Secure y SameSite=Strict | `src/config/cookie.ts`; `env.ts` no deja `COOKIE_SECURE=false` en producción. | ✅ |

### HU-11 Roles y guards (Daniel)

| Criterio | Cómo se verificó | Resultado |
|---|---|---|
| 1. Roles SUPER_ADMIN, INSTITUTION_ADMIN y STUDENT; egresado es estado | Enum `Role` en Prisma y `@nexoedu/shared`. | ✅ |
| 2. Ruta sin `@Public()` responde 401 sin sesión | `auth.e2e-spec.ts` "exige sesión por defecto"; `isolation.e2e-spec.ts` "sin sesión no hay datos de ningún colegio (401)". | ✅ |
| 3. Estudiante en ruta de admin recibe 403 | `auth.e2e-spec.ts` "deniega una ruta de superadmin a estudiantes"; casos 403 en `imports`, `students`, `tenants`. | ✅ |
| 4. Estudiante pidiendo otro registro recibe 404 | `isolation.e2e-spec.ts` "pedir un estudiante de B con la sesión de A responde 404, no 403"; `notifications.e2e-spec.ts` "es de otra persona". | ✅ |

### HU-12 Protecciones base de la API (Jorge)

| Criterio | Cómo se verificó | Resultado |
|---|---|---|
| 1. Cabeceras de helmet y CORS por variable | `app.setup.spec.ts` "responde con las cabeceras de seguridad de helmet" y "permite un origen configurado". | ✅ |
| 2. Login fallido repetido responde 429 | `app.setup.spec.ts` "el sexto intento de login en un minuto responde 429". | ✅ |
| 3. Campos inesperados se rechazan | `app.setup.spec.ts` "rechaza un campo que el DTO no declara"; `tenants.e2e-spec.ts` "campos extra → 400". | ✅ |
| 4. Error interno sin stack | `app.setup.spec.ts` "un error interno sale como 500 genérico, sin stack ni detalles". | ✅ |
| 5. CORS exacto y comodín limitado; otro equipo de Vercel se rechaza | `app.setup.spec.ts` "no permite un proyecto de otro equipo de Vercel". | ✅ |
| 6. Recuperación, activación, inscripción, carga y exportación con 429 | `@SensitiveThrottle()` en esas rutas, incluida `GET /imports/:id/errors.xlsx` desde el PR #325 (`imports.controller.spec.ts`); `app.setup.spec.ts` "@SensitiveThrottle responde 429". | ✅ |
| 7. Sin colegio o sesión por error, se deniega | `tenant-context.e2e-spec.ts` "responde 403 ante un fallo de Core"; `app.setup.spec.ts` "deniega el acceso si no se resuelve un colegio". | ✅ |
| 8. Error de Prisma sin nombres de tablas | `app.setup.spec.ts` "Prisma P2002 sale como 409 sin nombres de tablas ni columnas". | ✅ |

### HU-13 Pantalla de login y sesión (Oscar)

| Criterio | Cómo se verificó | Resultado |
|---|---|---|
| 3. Ruta privada sin sesión manda al login | `RequireAuth` en `src/routes/`; `redirect.rules.ts` solo acepta `redirectTo` interno (sin `//` ni `/\`), con pruebas. | ✅ |
| 4. La API se llama por `/api` en el mismo dominio | `apiFetch` en `src/lib/api/client.ts`; proxy en `vite.config.ts`, `vercel.json` y `nginx/default.conf.template`. | ✅ |
| 5. CSP, `frame-ancestors 'none'` y sin scripts inline | `vercel.json` y `nginx/default.conf.template` con `script-src 'self'`, `base-uri 'self'`, `form-action 'self'` y `object-src 'none'` (PR #326, `security-headers.test.ts`); `index.html` solo carga `/src/main.tsx` como módulo. | ✅ |
| Extra: el access token no se guarda en el navegador | `src/lib/api/token-store.ts` lo deja solo en memoria; no hay `localStorage` con datos de sesión. | ✅ |

### HU-15 Recuperación y cambio de contraseña (Daniel)

| Criterio | Cómo se verificó | Resultado |
|---|---|---|
| 1. Enlace de 1 hora y respuesta igual exista o no el correo | `password.e2e-spec.ts` "devuelve el mismo 202 para cualquier correo válido y guarda solo el hash por una hora". | ✅ |
| 2. El cambio pide la contraseña actual | `password.e2e-spec.ts` "verifica la clave actual". | ✅ |
| 3. Al cambiarla se cierran las otras sesiones | `password.e2e-spec.ts` "conserva solo la familia desde la que se hizo el cambio". | ✅ |
| 4. Menos de 10 caracteres o común se rechaza | `@MinLength(10)` en los DTO y `password-policy.ts` con la lista de comunes; `password.e2e-spec.ts` "una clave común deja vigente el enlace". | ✅ |

### HU-16 Auditoría de acciones sensibles (Jorge)

| Criterio | Cómo se verificó | Resultado |
|---|---|---|
| 1. Login, alta de colegio, cambios, cargas y acceso del superadmin quedan en `audit_logs` | `audit.e2e-spec.ts`, `tenants.e2e-spec.ts` (HU-25 "audita"), `students.e2e-spec.ts` (STUDENT_UPDATED), `contextual-access.e2e-spec.ts`. | ✅ |
| 2. Cada registro tiene usuario, acción, colegio, fecha e IP | `audit.e2e-spec.ts` "guarda la cuenta, la IP y el correlationId". | ✅ |
| 3. No se puede editar ni borrar | `audit.e2e-spec.ts` "UPDATE y DELETE directos fallan aunque sea el dueño de la tabla" y "TRUNCATE también falla". | ✅ |
| 4. Login fallido y acceso denegado entre colegios quedan con usuario, IP y correlationId | `audit.e2e-spec.ts` "Login fallido"; `tenant-context.e2e-spec.ts` "audita la denegación por correlationId". | ✅ |

### HU-22 Alta de colegio con provisioning (Jorge)

| Criterio | Cómo se verificó | Resultado |
|---|---|---|
| 4. Reintentar no duplica | `tenants.e2e-spec.ts` "el reintento lo arregla sin duplicar". | ✅ |
| 5. Schema con `^tenant_[0-9a-f]{12}$` o se detiene | `tenants.e2e-spec.ts` "la base rechaza guardar un colegio con un schema que no cumple la regex" y "el provisioning se detiene antes de tocar la base". | ✅ |
| Extra: el cliente no elige schema, estado ni slug | `tenants.e2e-spec.ts` "campos extra → 400". | ✅ |

### HU-25 Editar y desactivar colegio (Oscar)

| Criterio | Cómo se verificó | Resultado |
|---|---|---|
| 1. Cambios guardados y auditados | `tenants.e2e-spec.ts` "audita solo los nombres de campo". | ✅ |
| 2. Colegio desactivado no deja entrar y conserva datos | `tenants.e2e-spec.ts` "al desactivar nadie entra ni refresca y los datos se conservan". | ✅ |
| 3. Se revocan las sesiones al desactivar colegio o membresía | Mismo caso, más `tenant-admins.e2e-spec.ts` "un admin desactivado no puede entrar ni refrescar". | ✅ |

### HU-37 Carga y validación previa (Jorge)

| Criterio | Cómo se verificó | Resultado |
|---|---|---|
| 1. Documento de otro colegio es error de fila | `imports.e2e-spec.ts` "un documento de otro colegio es error DOCUMENT_IN_OTHER_SCHOOL". | ✅ |
| 2. Con errores no se guarda nada | `imports.e2e-spec.ts` "un archivo con errores deja un lote INVALID con sus errores y 0 filas". | ✅ |
| 3. Archivo muy grande se rechaza | `imports.e2e-spec.ts` "IMPORT_TOO_MANY_ROWS" y "413 IMPORT_FILE_TOO_LARGE". | ✅ |
| 4. Usa `exceljs` y corta por tamaño antes de leer | No hay `xlsx` en ningún `package.json`; `imports.e2e-spec.ts` "rechaza un .xlsx falso con 400 FILE_TYPE_NOT_ALLOWED". | ✅ |
| 5. Reporte de errores sin fórmulas | `imports.e2e-spec.ts` "errors.xlsx deja como texto lo que empieza con ="; `buildXlsxSheet` y `csvEscape` con pruebas unitarias. | ✅ |

### HU-49 Servicio de correo (Jorge)

| Criterio | Cómo se verificó | Resultado |
|---|---|---|
| 5. Datos de usuario escapados en HTML; timeout y reintentos limitados | `templates/escape-html.ts` (y `safeHref` solo deja `http`/`https`); `brevo-mail.adapter.ts` con `AbortSignal.timeout` (probado en su spec); cola con `attempts: 3`. | ✅ |
| Extra: el adaptador `console` no deja datos ni enlaces en el log de producción | PR #325; `console-mail.adapter.spec.ts` "en producción solo escribe el nombre de la plantilla". | ✅ |

### HU-53 Métricas (Jorge)

| Criterio | Cómo se verificó | Resultado |
|---|---|---|
| 3. Los tableros leen solo las tablas de métricas | `isolation.e2e-spec.ts` "las métricas de cada colegio cuentan solo lo de su schema"; `indicators.e2e-spec.ts` "el distrito oculta los conteos pequeños". | ✅ |
| 5. SQL crudo solo con `$queryRaw` etiquetado | `grep -rn "queryRawUnsafe\|executeRawUnsafe" apps/api` no encuentra nada. | ✅ |

### HU-57 Exportar indicadores (Oscar)

| Criterio | Cómo se verificó | Resultado |
|---|---|---|
| 1. Exporta con los mismos filtros | `indicators.e2e-spec.ts` "exporta los dos tableros a Excel con los mismos filtros (HU-57)". | ✅ |
| 2. Celdas que empiezan por `=`, `+`, `-` o `@` no se ejecutan | Desde el cambio a `.xlsx` (28 dic) todo pasa por `buildXlsxSheet`, que escribe el texto como celda de texto; `isolation.e2e-spec.ts` "el Excel de indicadores trae solo el colegio de la sesión". | ✅ |

### HU-64 Esta revisión (Oscar)

| Criterio | Cómo se verificó | Resultado |
|---|---|---|
| 1. Checklist A01–A10 verificado y registrado en `docs/` | Este documento. | ✅ |
| 2. Sin secretos ni vulnerabilidades altas o críticas | Ver §3. | ✅ |
| 3. El front no muestra HTML sin escapar | Ver §4. | ✅ |
| 4. Checklist de HU-75 marcado o pendiente de la Alcaldía | Ver §5. | ✅ |

### HU-65 Backup y restauración (Habith)

| Criterio | Cómo se verificó | Resultado |
|---|---|---|
| 1-4. Todos los schemas, restauración probada, documentado, cifrado y con rol de backup | `deploy/scripts/backup.sh` y `restore.sh`, `docs/backup.md`; `db-roles.e2e-spec.ts` "rol nexoedu_backup puede leer el schema de un colegio creado después". | ✅ |

### HU-66 Runbook de la Alcaldía (Daniel)

| Criterio | Cómo se verificó | Resultado |
|---|---|---|
| 1-3. Montar un servidor nuevo, migraciones, backups y hardening | `docs/runbook-alcaldia.md` del PR #272, que no está mergeado: queda en pausa hasta cerrar el proyecto. Cubre firewall, SSH, TLS, secretos con modo 600, parches mensuales, logs y alertas. | ⏳ en pausa (#272) |

### HU-71 Cadena de suministro en CI (Habith)

| Criterio | Cómo se verificó | Resultado |
|---|---|---|
| 1. CodeQL en cada PR | `.github/workflows/codeql.yml` con `security-extended`. | ✅ |
| 2. Dependency review bloquea `high` y `pnpm audit` a nivel `high` | `dependency-review.yml` (`fail-on-severity: high`) y `ci.yml` (`pnpm audit --audit-level high`). | ✅ |
| 3. Secret scanning con push protection | API de GitHub: `secret_scanning` y `secret_scanning_push_protection` en `enabled`. | ✅ |
| 4. `minimumReleaseAge` de 3 días | `pnpm-workspace.yaml`: `minimumReleaseAge: 4320`. | ✅ |
| 5. Imágenes fijas y sin root | `node:24.24.0-alpine3.25` y `nginx:1.30.9-alpine3.24`; `USER node` y `USER nginx`. La etapa `migrator` no declara `USER`, pero en la Alcaldía corre con `user: node` desde el compose. | ✅ |

### HU-72 Modelo de amenazas (Habith)

| Criterio | Cómo se verificó | Resultado |
|---|---|---|
| 1-3 | `docs/security/threat-model.md` cubre aislamiento, menores, carga masiva, autenticación y los dos despliegues, con la historia que cierra cada amenaza y la regla de retención. | ✅ |

### HU-73 Roles de base de datos (Habith)

| Criterio | Cómo se verificó | Resultado |
|---|---|---|
| 1-3. Runtime, migrator y backup; runtime sin DDL ni cambios a la auditoría; permisos automáticos al crear un colegio | `db-roles.e2e-spec.ts` (6 casos). | ✅ |
| 4. Mismo script en Supabase y en un PostgreSQL propio | `roles.sql` solo usa SQL estándar; se corre igual en CI (Postgres 17) y en Supabase. | ✅ |

### HU-74 Alertas de seguridad (Jorge)

| Criterio | Cómo se verificó | Resultado |
|---|---|---|
| 1. Correo al pasar el umbral de logins fallidos, denegaciones o 5xx | Pruebas unitarias de `infrastructure/alerts` ("envía la alerta con tipo y detalle al pasar el umbral"). | ✅ |
| 2. `/health` reinicia el servicio si falla | `healthCheckPath` en `render.yaml` y `healthcheck` en el compose de la Alcaldía; `health.e2e-spec.ts`. | ✅ |
| 3. Umbrales y correo por variables de entorno | `ALERT_*` en `env.ts` y `contratos.md §9`. | ✅ |

### HU-75 Hardening de la Alcaldía (Daniel)

Ver §5.

### Historias extra revisadas

| Historia | Qué se revisó | Resultado |
|---|---|---|
| HU-17 MFA del superadmin | `mfa.e2e-spec.ts`: secreto cifrado, código de un solo uso, 429 tras 5 errores, `mfaToken` no sirve como access token. | ✅ |
| HU-21 Acceso contextual | `contextual-access.e2e-spec.ts` e `isolation.e2e-spec.ts`: 30 min, solo GET, vencida o cerrada no sirve, exportaciones con datos personales fuera, todo auditado. | ✅ |
| HU-67 Logs | `logs.e2e-spec.ts`: sin contraseña, correo, tokens ni búsquedas; token de activación tapado en la URL. | ✅ |

## 3. Escaneos (criterio 2)

| Escaneo | Comando o fuente | Resultado |
|---|---|---|
| Dependencias | `pnpm audit --audit-level high` | Limpio. Queda 1 `moderate` (`minimatch` 11.0.x, por `eslint`, solo de desarrollo; arreglado en 11.0.25). No bloquea y Dependabot lo va a proponer. |
| Dependabot | API de GitHub | 1 alerta abierta, la misma `minimatch` (medium). |
| Análisis estático | CodeQL `security-extended` en `develop` | El job pasa en cada push. Habith revisó *Security → Code scanning* el 30 de diciembre: no hay alertas abiertas. |
| Secretos en el historial | `gitleaks git --log-opts="--all"` (v8.28.0) sobre las 321 confirmaciones de todas las ramas | 0 hallazgos. |
| Secretos al hacer push | Secret scanning + push protection | Activos. |
| Archivos sensibles | `git ls-files` buscando `.env`, `.pem`, `.key` y dumps | Solo los tres `.env.example`. |
| Imágenes Docker | Trivy en CI (`--severity CRITICAL --exit-code 1`) | Sin críticas en `api`, `web` y `migrate`. |

Para repetirlo:

```sh
pnpm audit --audit-level high
gitleaks git . --redact --log-opts="--all"
```

## 4. HTML sin escapar en el front (criterio 3)

- `grep -rn "dangerouslySetInnerHTML\|innerHTML\|outerHTML\|insertAdjacentHTML\|document.write\|eval(\|new Function" apps/web/src` solo encuentra un comentario en `QrCode.tsx` que explica por qué el QR se dibuja con `<path>` en vez de meter el SVG como texto.
- Los textos de usuarios se muestran con JSX, que escapa solo.
- Los enlaces que vienen de datos (el sitio web del colegio) solo se pintan si empiezan por `http://` o `https://` (`isWebUrl` en el front y validación en `UpdateTenantDto`), así que no puede llegar un `javascript:`. Llevan `rel="noreferrer"`.
- `redirectTo` del login solo acepta rutas internas (`redirect.rules.ts`), así que no hay redirección abierta.
- La CSP (`script-src 'self'`) bloquearía un script inyectado aunque se escapara algo.

Resultado: ✅, no se repite el XSS de la v1.

## 5. Checklist de HU-75 (criterio 4)

| # | Punto | Dónde está | Estado |
|---|---|---|---|
| 1 | Solo HTTPS con TLS 1.2+, 80 → 443, HSTS, cabeceras y `/api` a la API | `deploy/alcaldia/nginx/nexoedu.conf` (`ssl_protocols TLSv1.2 TLSv1.3`, `return 301`, HSTS). | ✅ hecho. ⏳ La Alcaldía pone el certificado (runbook §3). |
| 2 | Firewall: solo 443 y 80; SSH por llave desde IP de administración; PostgreSQL y Redis solo en la red interna | Red `backend` con `internal: true` y sin `ports` en `db` y `redis`. | ✅ en el compose. ⏳ Firewall y SSH los configura la Alcaldía (runbook §1). |
| 3 | Imágenes fijas, sin root, sin privilegios extra; Trivy sin críticas | `read_only`, `cap_drop: [ALL]`, `no-new-privileges`, `user` en cada servicio; Trivy en CI. | ✅ |
| 4 | Secretos en un `.env` solo legible por el usuario del servicio, distintos de pruebas | `install -m 600` en el runbook; `rejectExampleValue` en `env.ts`. | ✅ hecho. ⏳ La Alcaldía genera sus secretos (runbook §2). |
| 5 | PostgreSQL con `scram-sha-256`, roles de HU-73 y TLS remoto | `POSTGRES_INITDB_ARGS: --auth=scram-sha-256`; `roles.sql`. | ✅ hecho. ⏳ TLS solo si la base va en otro servidor (runbook, inicio). |
| 6 | Swagger apagado y la API no arranca con secretos de ejemplo | `SWAGGER_ENABLED=false` en `deploy/alcaldia/.env.example`; `env.ts`. | ✅ |
| 7 | Backups cifrados, fuera del servidor y restaurados en prueba | HU-65. | ✅ hecho. ⏳ La Alcaldía define el destino remoto y el custodio de la clave. |
| 8 | Retención de logs y alertas al equipo de la Alcaldía | Rotación de 10 archivos de 20 MB por servicio; `ALERT_EMAIL_TO`. | ⏳ La Alcaldía define el plazo y el buzón (runbook §9). |
| 9 | Parches mensuales y reconstruir imágenes ante una crítica | Runbook §9 "Parches". | ⏳ Lo hace la Alcaldía cada mes. |

Los puntos ⏳ dependen del runbook del PR #272. Ese PR está en pausa hasta cerrar el proyecto; si cambia antes de mergearse, hay que revisar esta tabla.

## 6. Hallazgos

| # | Severidad | Categoría | Hallazgo | Dueño | Qué hacer | Estado |
|---|---|---|---|---|---|---|
| H1 | Baja | A02 / A06 | `GET /imports/:id/errors.xlsx` es una descarga y no tiene `@SensitiveThrottle()`, aunque HU-12 pide límite en las exportaciones. Solo tiene el límite global. | Jorge (HU-37) | NEXOEDU-497: agregar el decorador. | Corregido en el PR #325. |
| H2 | Baja | A09 | Con `MAIL_PROVIDER=console`, el adaptador escribe en el log el `data` de cada plantilla (enlaces de invitación con su token y nombres). En producción solo enmascara el destinatario. Es a propósito para probar en Render sin Brevo, y la Alcaldía usa `brevo`, pero si alguien deja `console` en producción los tokens quedarían en los logs. | Jorge (HU-49) | Habith decidió que en producción `console` solo escriba el nombre de la plantilla. | Corregido en el PR #325. |
| H3 | Baja | A02 | La CSP no tiene `base-uri` ni `form-action`, y `default-src` no los cubre. Sin ellos, una etiqueta `<base>` inyectada podría cambiar a dónde apuntan las rutas relativas. | José (dueño de `apps/web` desde el 14 dic; HU-13 fue de Oscar) | NEXOEDU-498: agregar `base-uri 'self'; form-action 'self'; object-src 'none'` en `vercel.json` y en `nginx/default.conf.template`. | Corregido en el PR #326. |
| H4 | Info | A03 | `minimatch` moderada (solo desarrollo). | — | Ninguna; entra con Dependabot. | Abierto (solo desarrollo). |

Ninguno era alto ni crítico. H1, H2 y H3 ya están corregidos; la tabla describe cómo estaban al revisar.
