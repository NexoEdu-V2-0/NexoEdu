-- Roles de base de datos con mínimo privilegio (HU-73, ADR 0009).
--
-- Qué hace: crea (si faltan) y deja al día dos roles:
--   * nexoedu_runtime: el que usa la API por DATABASE_URL. Puede leer y escribir
--     datos (SELECT, INSERT, UPDATE, DELETE) en `public` y en cada `tenant_*`,
--     pero no puede hacer DDL (crear, alterar o borrar tablas y schemas) ni tocar
--     `_prisma_migrations`. En las tablas de solo-agregar (audit_logs y
--     consent_records) solo tiene SELECT e INSERT.
--   * nexoedu_backup: solo lectura, para pg_dump. Nace sin LOGIN: quien corra el
--     respaldo crea su propio rol con LOGIN que sea miembro de este
--     (CREATE ROLE respaldo LOGIN PASSWORD '...' IN ROLE nexoedu_backup), o le
--     pone contraseña y LOGIN a mano. Así este script no guarda otra clave.
--
-- Cómo se corre (con psql, con el rol que migra, o sea el de DIRECT_URL):
--   psql "$DIRECT_URL" -v ON_ERROR_STOP=1 \
--     -v runtime_password='<clave del rol runtime>' \
--     -v migrator_role=<rol que migra> \
--     -f apps/api/prisma/sql/roles.sql
--
-- Cuándo: en CADA despliegue, después de migrar Core y los colegios y antes de
-- levantar la API (contratos.md §9). Es idempotente: se puede repetir sin daño.
-- Correrlo siempre importa por dos razones: los colegios y tablas que crearon las
-- migraciones nuevas quedan cubiertos, y una tabla de solo-agregar nueva queda
-- protegida en ese mismo despliegue.
--
-- Rol que migra (migrator_role): `postgres` en Supabase, `nexoedu_migrator`
-- (dueño de los schemas) en la Alcaldía y `nexoedu` en local y en el CI.
-- Es el dueño de las tablas, y por eso los privilegios por defecto se declaran
-- FOR ROLE de él: valen para lo que cree de aquí en adelante.
--
-- Solo SQL estándar de PostgreSQL y metacomandos de psql (\gexec, :'var', :"var").
-- No se usan bloques DO porque psql no reemplaza variables dentro de ellos; en su
-- lugar, SELECT format(...) \gexec ejecuta cada sentencia que genera.

-- 1. Roles ------------------------------------------------------------------

SELECT 'CREATE ROLE nexoedu_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT'
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nexoedu_runtime')
\gexec

-- Siempre se vuelve a poner la clave: así rotarla es correr el script otra vez.
-- Ojo: aquí no se repiten NOSUPERUSER, NOCREATEDB, etc. Un rol que migra y no es
-- superusuario (Supabase) no puede ni nombrar el atributo SUPERUSER en un ALTER ROLE;
-- los atributos ya quedan bien en el CREATE ROLE de arriba.
ALTER ROLE nexoedu_runtime WITH LOGIN PASSWORD :'runtime_password';

SELECT 'CREATE ROLE nexoedu_backup NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT'
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nexoedu_backup')
\gexec

-- 2. Conexión a la base ----------------------------------------------------

SELECT format('GRANT CONNECT ON DATABASE %I TO nexoedu_runtime, nexoedu_backup', current_database())
\gexec

-- 3. Schema public ----------------------------------------------------------

-- Nadie crea objetos en public salvo el rol que migra. Se quita a PUBLIC (que
-- en versiones viejas de PostgreSQL sí traía CREATE) y al runtime explícitamente.
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE CREATE ON SCHEMA public FROM nexoedu_runtime;

GRANT USAGE ON SCHEMA public TO nexoedu_runtime, nexoedu_backup;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO nexoedu_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO nexoedu_runtime;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO nexoedu_backup;

-- 4. Objetos que se creen más adelante --------------------------------------

-- Sin IN SCHEMA a propósito: así aplica también a los schemas tenant_* que se
-- creen después (un colegio nuevo) sin tener que volver a correr este script.
ALTER DEFAULT PRIVILEGES FOR ROLE :"migrator_role"
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO nexoedu_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE :"migrator_role"
  GRANT USAGE, SELECT ON SEQUENCES TO nexoedu_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE :"migrator_role"
  GRANT SELECT ON TABLES TO nexoedu_backup;

-- 5. Colegios que ya existen ------------------------------------------------

-- Solo schemas registrados en public.tenants con el formato válido y que de
-- verdad existan (un colegio en PROVISIONING puede no tener schema todavía).
-- El provisioning de los colegios nuevos hace su propio GRANT USAGE
-- (grantRuntimeAccess); las tablas les llegan por los privilegios por defecto.
SELECT format('GRANT USAGE ON SCHEMA %I TO nexoedu_runtime, nexoedu_backup', schema_name)
FROM public.tenants
WHERE schema_name ~ '^tenant_[0-9a-f]{12}$' AND to_regnamespace(schema_name) IS NOT NULL
\gexec

SELECT format('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA %I TO nexoedu_runtime', schema_name)
FROM public.tenants
WHERE schema_name ~ '^tenant_[0-9a-f]{12}$' AND to_regnamespace(schema_name) IS NOT NULL
\gexec

SELECT format('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA %I TO nexoedu_runtime', schema_name)
FROM public.tenants
WHERE schema_name ~ '^tenant_[0-9a-f]{12}$' AND to_regnamespace(schema_name) IS NOT NULL
\gexec

SELECT format('GRANT SELECT ON ALL TABLES IN SCHEMA %I TO nexoedu_backup', schema_name)
FROM public.tenants
WHERE schema_name ~ '^tenant_[0-9a-f]{12}$' AND to_regnamespace(schema_name) IS NOT NULL
\gexec

-- 6. Tablas de solo-agregar -------------------------------------------------

-- La auditoría y los consentimientos solo se agregan; nunca se editan ni se
-- borran (Ley 1581 de 2012). Como este script corre en cada despliegue, una
-- tabla de este tipo que cree una migración posterior queda protegida en ese
-- mismo despliegue: solo hay que agregarla aquí.
REVOKE UPDATE, DELETE, TRUNCATE ON public.audit_logs FROM nexoedu_runtime;

SELECT format('REVOKE UPDATE, DELETE, TRUNCATE ON %I.consent_records FROM nexoedu_runtime', schema_name)
FROM public.tenants
WHERE schema_name ~ '^tenant_[0-9a-f]{12}$'
  AND to_regclass(format('%I.consent_records', schema_name)) IS NOT NULL
\gexec

-- 7. Historial de migraciones -----------------------------------------------

-- La API no debe leer ni tocar qué migraciones se aplicaron: eso es del rol que
-- migra. Un REVOKE ALL quita lo que dieron los GRANT de arriba.
SELECT 'REVOKE ALL ON TABLE public._prisma_migrations FROM nexoedu_runtime'
WHERE to_regclass('public._prisma_migrations') IS NOT NULL
\gexec

SELECT format('REVOKE ALL ON TABLE %I._prisma_migrations FROM nexoedu_runtime', schema_name)
FROM public.tenants
WHERE schema_name ~ '^tenant_[0-9a-f]{12}$'
  AND to_regclass(format('%I._prisma_migrations', schema_name)) IS NOT NULL
\gexec
