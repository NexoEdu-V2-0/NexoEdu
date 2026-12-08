# syntax=docker/dockerfile:1
# Imagen de la web de NexoEdu (Next.js standalone). Se construye desde la RAÍZ del repo:
#   docker build -f apps/web/Dockerfile -t nexoedu-web .
# En Vercel no se usa; sirve para correr la web en cualquier servidor (Alcaldía).

FROM node:22-alpine AS base
RUN corepack enable
WORKDIR /repo

# ---------- build ----------
FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile --filter web...
COPY apps/web apps/web
ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm --filter web build

# ---------- runtime ----------
FROM node:22-alpine AS runtime
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
WORKDIR /app
# El modo standalone trae un server.js con solo lo necesario para correr.
COPY --from=build --chown=node:node /repo/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /repo/apps/web/.next/static ./apps/web/.next/static
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000)).then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
CMD ["node", "apps/web/server.js"]
