#!/usr/bin/env bash
# Respaldo cifrado de la base de NexoEdu (HU-65). Los pasos y la configuración están en docs/backup.md.
#
# Variables:
#   BACKUP_DIR       carpeta de destino. Debe existir y estar en otra máquina (una carpeta de red).
#   AGE_RECIPIENT    clave pública de age (age1...). La privada NO vive en este servidor.
#   PGUSER, PGPASSWORD   usuario de respaldo, miembro de nexoedu_backup.
# Y según dónde esté la base:
#   COMPOSE_FILE_PATH    (Alcaldía) ruta a docker-compose.prod.yml: se usa el pg_dump del contenedor `db`.
#   PGHOST, PGPORT, PGDATABASE  (pruebas o local) conexión normal; usa el pg_dump de esta máquina.
#
# Si algo falla, el script termina con error y no deja ningún archivo en BACKUP_DIR.
set -euo pipefail
# El archivo y los temporales solo los puede leer quien corre el respaldo.
umask 077

fail() {
  echo "ERROR en el respaldo: $*" >&2
  exit 1
}

: "${BACKUP_DIR:?define BACKUP_DIR}"
: "${AGE_RECIPIENT:?define AGE_RECIPIENT (clave pública de age)}"
: "${PGUSER:?define PGUSER (usuario de respaldo)}"
: "${PGPASSWORD:?define PGPASSWORD}"
export PGPASSWORD
PGDATABASE="${PGDATABASE:-nexoedu}"

# No se crea la carpeta a propósito: si la unidad de red no está montada, preferimos
# fallar antes que dejar el respaldo en el disco del mismo servidor.
[ -d "$BACKUP_DIR" ] || fail "no existe la carpeta $BACKUP_DIR"
command -v age >/dev/null || fail "no está instalado age"

# Corre un cliente de Postgres donde toque. La clave viaja por variable de entorno,
# nunca como argumento (los argumentos se ven con `ps`).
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

# El respaldo se hace con el rol de solo lectura, nunca con el de la API ni con uno
# que pueda escribir como ella (un superusuario también cae aquí).
allowed="$(pg psql -X -A -t -v ON_ERROR_STOP=1 -c \
  "SELECT pg_has_role(current_user, 'nexoedu_backup', 'member')
      AND NOT pg_has_role(current_user, 'nexoedu_runtime', 'member')")" ||
  fail "no se pudo conectar a la base"
[ "$allowed" = "t" ] || fail "$PGUSER no es un usuario de respaldo (miembro de nexoedu_backup)"

name="nexoedu-$(date -u +%Y%m%dT%H%M%SZ).dump.age"
partial="$BACKUP_DIR/.$name.partial"
# Pase lo que pase, un respaldo a medias se borra.
trap 'rm -f "$partial"' EXIT

# `public` más todos los schemas de colegios. Se nombran para no arrastrar los schemas
# internos que agregan algunos proveedores (y que este rol no puede leer).
# Con pipefail, si pg_dump falla a mitad de camino falla todo el comando.
pg pg_dump --format=custom --schema=public --schema='tenant_*' |
  age --encrypt --recipient "$AGE_RECIPIENT" --output "$partial" ||
  fail "pg_dump o el cifrado fallaron"

# Solo ahora recibe su nombre definitivo.
mv "$partial" "$BACKUP_DIR/$name"
echo "Respaldo listo: $BACKUP_DIR/$name ($(du -h "$BACKUP_DIR/$name" | cut -f1))"
