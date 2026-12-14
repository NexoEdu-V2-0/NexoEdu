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
