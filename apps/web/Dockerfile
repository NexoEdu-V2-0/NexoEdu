# syntax=docker/dockerfile:1
# Imagen de la web de NexoEdu (React + Vite servida con nginx). Se construye desde la RAÍZ del repo:
#   docker build -f apps/web/Dockerfile -t nexoedu-web .
# En Vercel no se usa; sirve para correr la web en cualquier servidor (Alcaldía).
#
# Variables al correr el contenedor:
#   API_URL  URL interna de la API, sin barra final (por defecto http://api:3001)
#   STORAGE_PUBLIC_ORIGIN  dominio de Azure de las imágenes de campañas, por ejemplo
#            https://<cuenta>.blob.core.windows.net (vacío con almacenamiento local)

FROM node:24.24.0-alpine3.25 AS build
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
# nginx oficial (estable) corriendo sin root: escucha en el puerto 3000 con el usuario nginx (uid 101).
FROM nginx:1.30.9-alpine3.24 AS runtime
# La imagen oficial arranca como root. Para no serlo: quitamos la directiva "user" (solo
# sirve cuando nginx arranca como root) y movemos el pid a /tmp, que sí puede escribir el
# usuario nginx. Además le damos al usuario nginx la caché y conf.d, donde el script de
# arranque escribe default.conf al procesar la plantilla con envsubst (-R porque ya trae
# un default.conf de root que hay que poder sobrescribir).
RUN sed -i -e '/^user /d' -e 's#/run/nginx.pid#/tmp/nginx.pid#' /etc/nginx/nginx.conf \
    && chown -R nginx:nginx /var/cache/nginx /etc/nginx/conf.d
USER nginx
ENV API_URL=http://api:3001
# Definida aunque esté vacía: envsubst solo reemplaza variables que existen.
ENV STORAGE_PUBLIC_ORIGIN=""
# Las plantillas de /etc/nginx/templates se procesan con envsubst al arrancar.
COPY apps/web/nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD wget -q --spider http://127.0.0.1:3000/ || exit 1
