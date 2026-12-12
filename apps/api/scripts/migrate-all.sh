#!/bin/sh
# Paso de despliegue de la base, en el orden de contratos.md §4.2:
#   1) migraciones Core  2) seed de catálogos  3) migraciones de cada colegio.
# Lo corre la etapa `migrator` del Dockerfile (docker compose y la Alcaldía).
# Si un paso falla, se detiene ahí (`set -e`) y la API no se despliega.
# Llamamos a los binarios directo para no depender de pnpm dentro del contenedor.
set -e
cd "$(dirname "$0")/.."

echo "1/3 Migraciones Core"
./node_modules/.bin/prisma migrate deploy --config prisma.core.config.ts

echo "2/3 Seed de catálogos"
./node_modules/.bin/tsx prisma/seed/seed.ts

echo "3/3 Migraciones de los colegios"
./node_modules/.bin/tsx scripts/migrate-tenants.ts
