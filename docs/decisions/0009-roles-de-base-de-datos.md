# 0009 — Roles de base de datos con mínimo privilegio

- **Estado:** Aceptada
- **Fecha:** 2026-12-13
- **Decide:** Habith (Scrum Master y DevOps). Jorge revisa el cambio del provisioning.
- **¿Se aparta del PDF de arquitectura?:** No. El PDF pide que el usuario de la API no pueda hacer DDL; esto lo cumple para todas las consultas de las peticiones (ver Consecuencias).

## Contexto

Hasta S1 la API se conecta con el mismo usuario que corre las migraciones (`postgres` en Supabase, `nexoedu` en local). Ese usuario puede crear y borrar tablas y schemas y editar o borrar la auditoría. Si alguien encuentra un hueco en una consulta de la API, el daño no tiene límite. Además, la auditoría y los consentimientos (Ley 1581) deben ser de solo agregar, y hasta ahora eso dependía solo del código.

Es la decisión abierta n.º 6 de `docs/context/DEBT.md` (HU-73, OWASP A01).

## Opciones

1. **Seguir con un solo usuario:** no cuesta nada, pero cualquier falla de la API tiene permisos de dueño.
2. **Un rol por colegio:** aislamiento a nivel de base, pero obliga a un pool y una credencial por colegio, y choca con el ADR 0006 (un cliente por schema sobre el mismo pooler).
3. **Un rol de ejecución sin DDL y uno de respaldo, separados del rol que migra:** un solo usuario más para la API, en SQL estándar. El aislamiento entre colegios sigue en la aplicación (ADR 0003).

## Decisión

Opción 3, con el script idempotente `apps/api/prisma/sql/roles.sql`, que se corre con `psql`:

| Rol | Lo usa | Puede |
|---|---|---|
| Rol que migra (`postgres` en Supabase, `nexoedu_migrator` en la Alcaldía, `nexoedu` en local y en el CI) | `DIRECT_URL`: migraciones, seed, runner de colegios y provisioning | Todo; es el dueño de los schemas y las tablas |
| `nexoedu_runtime` | `DATABASE_URL`: todas las consultas de la API | `SELECT`, `INSERT`, `UPDATE` y `DELETE` en `public` y en cada `tenant_*`. Sin DDL, sin `TRUNCATE` y sin acceso a `_prisma_migrations`. En `audit_logs` y `consent_records`, solo `SELECT` e `INSERT` |
| `nexoedu_backup` | `pg_dump` | Solo `SELECT`. Nace sin `LOGIN`; quien respalda usa un rol con login que sea miembro de este |

Cómo se mantiene al día:

- **`ALTER DEFAULT PRIVILEGES FOR ROLE <migrador>`, sin `IN SCHEMA`:** las tablas que creen las migraciones futuras, en `public` o en un colegio, le dan permisos a runtime sin hacer nada más.
- **Colegios nuevos:** el provisioning tiene el paso `grantRuntimeAccess`, que va después de migrar. Da `USAGE` en el schema y quita lo que los privilegios por defecto dan de más (`_prisma_migrations` y `consent_records`). Si el rol no existe (local sin `roles.sql`), no hace nada.
- **En cada despliegue**, después de migrar Core y los colegios, se vuelve a correr `roles.sql`. Así, una tabla de solo agregar que traiga una migración nueva queda protegida en ese mismo despliegue (hay que agregarla en la sección 6 del script).

## Consecuencias

- Una inyección SQL en una petición ya no puede borrar tablas ni schemas, ni reescribir la auditoría o los consentimientos.
- **Riesgo aceptado:** el proceso de la API sigue teniendo `DIRECT_URL`, porque el provisioning crea schemas y migra desde la API (HU-22). Esa conexión solo la usan `TenantMigrator` y el provisioning, nunca las consultas de las peticiones. Sacar el provisioning a un proceso aparte queda para después de S4 si la Alcaldía lo pide.
- Supabase: el usuario de `DATABASE_URL` pasa a ser `nexoedu_runtime.<ref del proyecto>` (formato de Supavisor). El script no usa nada propio de Supabase.
- En local y en `docker compose` la API puede seguir con el usuario de siempre; el rol es opcional ahí. La e2e `db-roles.e2e-spec.ts` corre `roles.sql` con `psql` y comprueba los permisos, así que el CI lo verifica en cada PR.
- Quien corra las e2e en local necesita el cliente `psql` instalado.
