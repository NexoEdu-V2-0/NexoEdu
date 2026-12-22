# syntax=docker/dockerfile:1
# Imagen de la API de NexoEdu. Se construye desde la RAÍZ del repo:
#   docker build -f apps/api/Dockerfile -t nexoedu-api .
# Etapas:
#   build    -> instala dependencias y compila
#   migrator -> prepara la base: migraciones Core, seed y migraciones de colegios (paso de despliegue aparte)
#   runtime  -> imagen final, liviana y sin root (la que corre Render o la Alcaldía)

FROM node:24.24.0-alpine3.25 AS base
RUN corepack enable
WORKDIR /repo

# ---------- build ----------
FROM base AS build
# Primero solo los manifiestos: Docker reutiliza esta capa si no cambian las dependencias.
# packages/shared entra aquí porque la API lo usa como dependencia de workspace (@nexoedu/shared).
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile --filter api...
COPY apps/api apps/api
COPY packages/shared packages/shared
RUN pnpm --filter api... build

# Copia la app con solo sus dependencias de producción a /out.
RUN pnpm --filter api deploy --prod --legacy /out

# ---------- migrator ----------
# Uso: docker build --target migrator ... y correrla con DIRECT_URL definida.
# Orden: Core -> seed -> colegios (scripts/migrate-all.sh). La API nunca migra al arrancar.
FROM build AS migrator
# Aquí pnpm ya no se usa (migrate-all.sh llama a los binarios directo), así que borramos la
# copia que descargó corepack: traía una dependencia con una vulnerabilidad crítica.
RUN rm -rf /root/.cache/node/corepack
WORKDIR /repo/apps/api
CMD ["sh", "scripts/migrate-all.sh"]

# ---------- runtime (por defecto) ----------
FROM node:24.24.0-alpine3.25 AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /out ./
# Carpeta de imágenes (adaptador local): el volumen hereda este dueño, así `node` puede escribir.
RUN mkdir -p /data/uploads && chown node:node /data/uploads
# Nunca correr como root dentro del contenedor.
USER node
EXPOSE 3001
# Docker marca el contenedor como sano si /health responde.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3001) + '/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
CMD ["node", "dist/main.js"]
