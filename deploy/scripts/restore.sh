#!/usr/bin/env bash
# Restaura un respaldo de backup.sh en una base VACÍA (HU-65). Ver docs/backup.md.
#
# Uso: restore.sh <archivo.dump.age>
# Variables:
#   AGE_IDENTITY     archivo con la clave privada de age.
#   PGUSER, PGPASSWORD   el rol que migra (nexoedu_migrator en la Alcaldía): queda como dueño de todo.
# Y según dónde esté la base:
#   COMPOSE_FILE_PATH    (Alcaldía) ruta a docker-compose.prod.yml.
#   PGHOST, PGPORT, PGDATABASE  (local) conexión normal.
#   RUNTIME_DB_PASSWORD  (opcional, solo sin Docker Compose) para correr roles.sql al final.
set -euo pipefail

fail() {
  echo "ERROR en la restauración: $*" >&2
  exit 1
}

file="${1:-}"
[ -f "$file" ] || fail "uso: $0 <archivo.dump.age>"
: "${AGE_IDENTITY:?define AGE_IDENTITY (archivo con la clave privada)}"
: "${PGUSER:?define PGUSER (rol que migra)}"
: "${PGPASSWORD:?define PGPASSWORD}"
export PGPASSWORD
PGDATABASE="${PGDATABASE:-nexoedu}"
here="$(cd "$(dirname "$0")" && pwd)"

pg() {
  local tool="$1"
  shift
  if [ -n "${COMPOSE_FILE_PATH:-}" ]; then
    docker compose -f "$COMPOSE_FILE_PATH" exec -T -e PGPASSWORD db \
      "$tool" -h 127.0.0.1 -U "$PGUSER" -d "$PGDATABASE" "$@"
  else
    "$tool" -d "$PGDATABASE" "$@"
  fi
}
query() {
  pg psql -X -A -t -q -v ON_ERROR_STOP=1 -c "$1"
}

# Primero se descifra entero sin guardar nada: así un archivo dañado, cortado o con otra
# clave se detecta antes de tocar la base, y los datos nunca quedan en claro en disco.
age --decrypt --identity "$AGE_IDENTITY" "$file" >/dev/null || fail "no se pudo descifrar $file"

# Nunca se escribe encima de datos existentes.
tables="$(query "SELECT count(*) FROM pg_tables
                  WHERE schemaname NOT IN ('pg_catalog', 'information_schema')")" ||
  fail "no se pudo conectar a la base"
[ "$tables" = "0" ] || fail "la base $PGDATABASE no está vacía ($tables tablas); restaura en una nueva"

# El respaldo trae su propio `CREATE SCHEMA public`, así que se quita el vacío que ya existe.
query "DROP SCHEMA IF EXISTS public" || fail "no se pudo preparar la base"

# --no-owner y --no-privileges: todo queda a nombre del rol que restaura y los permisos
# los pone roles.sql. --single-transaction: o entra completo o no entra nada.
age --decrypt --identity "$AGE_IDENTITY" "$file" |
  pg pg_restore --no-owner --no-privileges --single-transaction --exit-on-error ||
  fail "pg_restore falló; la base quedó sin datos"

# Permisos de la API y del respaldo (ADR 0009).
if [ -n "${COMPOSE_FILE_PATH:-}" ]; then
  docker compose -f "$COMPOSE_FILE_PATH" run --rm roles || fail "los datos entraron, pero falló roles.sql"
elif [ -n "${RUNTIME_DB_PASSWORD:-}" ]; then
  export RUNTIME_DB_PASSWORD PGUSER
  # \getenv evita pasar la clave como argumento.
  psql -X -q -v ON_ERROR_STOP=1 -d "$PGDATABASE" -v migrator_role="$PGUSER" <<SQL || fail "los datos entraron, pero falló roles.sql"
\\getenv runtime_password RUNTIME_DB_PASSWORD
\\i $here/../../apps/api/prisma/sql/roles.sql
SQL
else
  echo "Falta correr apps/api/prisma/sql/roles.sql antes de levantar la API."
fi

echo "Restauración lista. Colegios restaurados: $(query "SELECT count(*) FROM public.tenants")"
