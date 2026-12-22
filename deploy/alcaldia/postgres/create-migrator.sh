#!/bin/sh
# Crea nexoedu_migrator, el dueño de la base y de los schemas (ADR 0009). Lo corre la
# imagen de Postgres una sola vez, cuando el volumen está vacío.
#
# No es superusuario. Tiene CREATEROLE porque roles.sql, que corre con este rol, crea
# nexoedu_runtime y nexoedu_backup.
set -e

# \getenv lee la clave del entorno: como argumento de psql se vería con `ps`.
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
\getenv migrator_password MIGRATOR_DB_PASSWORD
CREATE ROLE nexoedu_migrator LOGIN NOSUPERUSER NOCREATEDB CREATEROLE
  PASSWORD :'migrator_password';
SELECT format('ALTER DATABASE %I OWNER TO nexoedu_migrator', current_database())
\gexec
SQL
