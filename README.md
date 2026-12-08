# NexoEdu
Plataforma educativa multi-institución. Monorepo con pnpm y Turborepo:

- `apps/api`: API en NestJS + Prisma (PostgreSQL).
- `apps/web`: frontend en Next.js.

## Correr en local

Requisitos: Node 22, pnpm (vía `corepack enable`) y Docker.

```bash
# Todo con Docker (base, migraciones, API y web)
docker compose up --build
# Web: http://localhost:3000 · API: http://localhost:3001/health
```

O en modo desarrollo, con la base de Docker:

```bash
docker compose up -d db
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
pnpm install
pnpm --filter api db:migrate:deploy
pnpm dev
```

## Despliegue

Ver [docs/deploy.md](docs/deploy.md).
