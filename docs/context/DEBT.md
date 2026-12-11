# Deuda técnica, riesgos y decisiones abiertas

## Decisiones abiertas (cada una se cierra con un ADR)
1. Estrategia Prisma para schemas dinámicos: spike HU-70 en el Sprint 0 (Anexo B del PDF).
2. Qué tablas van en Core y cuáles en tenant (catálogos, geografía): ERD de HU-05.
3. Campañas distritales: cómo llegan a varios colegios y cómo se consolidan las respuestas (HU-41).
4. Traslado de un estudiante entre colegios, ahora que el documento es único en todo el sistema (ADR 0004).
5. Carga masiva todo o nada: escribe en `public` (registro de documentos, usuarios) y en el schema del colegio, y dos clientes Prisma no comparten transacción. Definir cómo se garantiza (HU-38).
6. Credenciales de base de datos: el provisioning crea schemas desde la API y el PDF pide que el usuario de la API no tenga `CREATE SCHEMA`. Definir credencial separada para provisioning y migraciones.
7. Migrar datos de la v1 o arrancar con semillas.
8. MFA del superadmin: el PDF lo exige para el acceso contextual y en el backlog es opcional (HU-17).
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
- `apps/api/package.json`: `prisma` (el CLI) es devDependency y no llega a la imagen `runtime`. `TenantMigrator.migrateSchema` lo necesita dentro de la API para el provisioning (HU-22). Antes de provisionar en Render hay que decidir si pasa a `dependencies` o si el provisioning deja la migración al runner (HU-08, Habith decide).
