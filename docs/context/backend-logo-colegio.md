# Logo del colegio para el superadmin: qué falta en el backend

La web ya está lista contra este contrato. No necesita cambios para empezar a funcionar.

## Por qué

El logo debe ponerse al crear o editar un colegio (superadmin). Hoy solo existe `PUT /school/logo`, que es del administrador y toma el colegio de su membresía.

## 1. `logoUrl` en las respuestas de colegios

`GET /tenants`, `GET /tenants/:id` y las demás que devuelven `TenantSummary` o `TenantDetail` deben traer `logoUrl: string | null` (URL firmada).

- **Mandar siempre el campo**, con `null` si no hay logo. La web usa su presencia para saber que ya puede ofrecer la subida.
- `packages/shared/src/tenants.ts`: agregar `logoUrl` a `TenantSummary`.
- `tenants.repository.ts`: `logoKey: true` en `SUMMARY_SELECT` (y en el detalle).
- `tenants.service.ts`: inyectar `StorageService` (`StorageModule` ya está importado) y firmar la clave con `getSignedUrl`. Nunca devolver la clave.
- `tenants.rules.ts`: `toTenantSummary` y `toTenantDetail` reciben la URL.
- `dto/tenant-summary.dto.ts`: publicar el campo en Swagger.

## 2. `PUT /tenants/:id/logo`

| | |
|---|---|
| Rol | `SUPER_ADMIN` (sin `@TenantScoped()`: el id viene de la ruta, como el resto de `/tenants`) |
| Cuerpo | multipart, campo `image` |
| Respuesta | 200 `SchoolLogo { logoUrl }` |
| Errores | 404 si no existe; 400 `VALIDATION_FAILED` sin archivo; 400 `FILE_TYPE_NOT_ALLOWED`; 413 `FILE_TOO_LARGE` |

- Reutilizar lo de `school-logo.service.ts` (procesar, guardar, borrar el anterior, auditar `TENANT_LOGO_UPDATED`) pasando el `tenantId`, sin duplicarlo.
- Usar `imageUpload()` y `@SensitiveThrottle()`, igual que `school-logo.controller.ts`.
- **Debe aceptar colegios en `PROVISIONING`**: la web sube el logo justo después de crear el colegio.

No hace falta migración: `tenants.logo_key` ya existe.

## 3. Cierre

- Fila en `contratos.md §6.2` (la aprueba Habith).
- Pruebas: unitaria del servicio y e2e (superadmin 200; administrador y estudiante 403; colegio inexistente 404). Caso en `isolation.e2e-spec.ts`.
- Decidir si se conserva la pantalla `/admin/school-logo`.
- En la web, después: quitar `apps/web/src/features/tenants/logo.ts` → `WithLogo` y la detección (`TODO(backend-logo)`).
