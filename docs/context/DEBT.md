# Deuda técnica, riesgos y decisiones abiertas

## Decisiones abiertas (resolver con `/nx-decide`)
1. Estrategia Prisma para schemas dinámicos (spike del Anexo B del PDF).
2. Qué tablas van en Core y cuáles en tenant (catálogos, geografía).
3. Campañas distritales: cómo se distribuyen a varios tenants y cómo se consolidan las respuestas.
4. Identidad global: cómo se detectan y fusionan personas duplicadas (mismo documento o correo).
5. ~~Entorno de pruebas~~ → decidido en ADR 0002 (Vercel + Render + Supabase, portable).
6. Migrar datos de la v1 (Supabase) o arrancar con semillas.
7. ~~Gestor de paquetes y herramienta de monorepo~~ → pnpm + Turborepo.

## Lecciones de la v1 que no deben repetirse
- Credenciales y datos personales versionados en un repo público.
- XSS por `innerHTML` sin escape.
- Refresh token en `localStorage`, sin rotación ni revocación; sin rate limit ni helmet.
- Reglas de negocio aplicadas solo en el frontend (p. ej. no transferir estudiantes de institución).
- Listas sin paginación filtradas en el navegador; métricas pedidas una por tarjeta (N peticiones).
- Sin pruebas versionadas, sin linter, sin CI en GitHub; migraciones a mano.
- Historial académico y auditoría inexistentes (se sobrescribía la misma fila).

## Deuda de la v2
_(vacío: se registra con `archivo:línea` a medida que aparezca)_
