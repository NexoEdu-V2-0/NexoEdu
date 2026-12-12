# syntax=docker/dockerfile:1
# Imagen de la web de NexoEdu (React + Vite servida con nginx). Se construye desde la RAÍZ del repo:
#   docker build -f apps/web/Dockerfile -t nexoedu-web .
# En Vercel no se usa; sirve para correr la web en cualquier servidor (Alcaldía).
#
# Variables al correr el contenedor:
#   API_URL  URL interna de la API, sin barra final (por defecto http://api:3001)

FROM node:22.24.0-alpine3.25 AS build
RUN corepack enable
WORKDIR /repo
# packages/shared entra aquí porque la web lo usa como dependencia de workspace (@nexoedu/shared).
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile --filter web...
COPY apps/web apps/web
COPY packages/shared packages/shared
RUN pnpm --filter web... build

# ---------- runtime ----------
# nginx sin root: escucha en el puerto 3000 y corre con un usuario sin privilegios.
FROM nginxinc/nginx-unprivileged:1.29.8-alpine3.23 AS runtime
ENV API_URL=http://api:3001
# Las plantillas de /etc/nginx/templates se procesan con envsubst al arrancar.
COPY apps/web/nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD wget -q --spider http://127.0.0.1:3000/ || exit 1
